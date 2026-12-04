#!/usr/bin/env node
// check_sources.mjs - every number that cites a page of the paper exists on that page.
//
// usage: node check_sources.mjs <package directory | tariff.json> <paper.md> [<paper.md> ...] [--json]
//
// The package (its tariff.json and the files it includes) is read. Every JSON object that has an "x-source"
// citing a page ("p. 14", "page 14", "pp. 14-15") answers for the numbers it carries: its own numbers and the
// numbers of what it contains, except what has an "x-source" of its own. A number is a JSON number or a decimal
// string ("120.00"). Each one must exist in the Markdown of one of the cited pages (the pages are marked by
// <!-- page N --> in the paper Markdown, as for check_markdown_numbers.py), after the same normalisation of
// numbers: "1 960,00", "1.960,00" and "1960,00" are the same number, and "120,00" is "120".
// Integers 0 to 9 and the number of the page are not checked, as in check_markdown_numbers.py.
//
// Listed, without failing: the numbers that have no "x-source" above them, and the "x-source" that cite no page.
// Exit code: 0 every sourced number is found, 1 a number is not found, 2 wrong usage or unreadable input.
// No dependency.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const rest = args.filter((a) => a !== '--json');
if (rest.length < 2 || rest.some((a) => a.startsWith('--'))) {
  console.error('usage: node check_sources.mjs <package directory | tariff.json> <paper.md> [<paper.md> ...] [--json]');
  process.exit(2);
}
const [target, ...papers] = rest;
const fail = (msg) => { console.error(`check_sources: ${msg}`); process.exit(2); };
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { return fail(`${p}: ${e.message}`); } };

// ---- numbers: the normal form of check_markdown_numbers.py
const NUMBER = /(?<![\d.,])(\d{1,3}(?:[   .]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)(?!\d)/g;
const PLAIN = /\d+(?:[.,]\d+)?/g;
const MARKER = /<!--\s*page\s+(\d+)\s*-->/gi;
function normalize(token) {
  const t = token.replace(/[  ]/g, ' ');
  const m = /^(\d{1,3}(?:[ .]\d{3})+)([.,]\d+)?$/.exec(t);
  if (m && !m[1].startsWith('0')) return m[1].replace(/[ .]/g, '') + (m[2] ? ',' + m[2].slice(1) : '');
  return t.replace('.', ',');
}
/** The comparison form: no trailing zero in the fraction, no decimal separator left alone. */
const canon = (n) => (n.includes(',') ? n.replace(/0+$/, '').replace(/,$/, '') : n);
const pageNumbers = (text) => {
  const set = new Set();
  for (const m of text.matchAll(NUMBER)) set.add(canon(normalize(m[1])));
  for (const m of text.matchAll(PLAIN)) set.add(canon(normalize(m[0])));
  return set;
};

// ---- the pages of the paper
const pages = new Map(); // page number -> Set of numbers
for (const file of papers) {
  if (!existsSync(file)) fail(`no such file: ${file}`);
  const parts = readFileSync(file, 'utf8').split(MARKER);
  if (parts.length < 3) fail(`${file}: no page marker found (<!-- page N -->)`);
  for (let i = 1; i < parts.length - 1; i += 2) {
    const n = Number(parts[i]);
    const set = pageNumbers(parts[i + 1]);
    pages.set(n, new Set([...(pages.get(n) ?? []), ...set]));
  }
}

// ---- the package
const isDir = existsSync(target) && statSync(target).isDirectory();
const rootFile = isDir ? join(target, 'tariff.json') : target;
if (!existsSync(rootFile)) fail(`no such file: ${rootFile}`);
const baseDir = dirname(rootFile);
const documents = [[rootFile, readJson(rootFile)]];
for (const rel of Array.isArray(documents[0][1].include) ? documents[0][1].include : []) {
  if (typeof rel !== 'string' || rel.startsWith('/') || rel.split('/').includes('..')) fail(`bad include path '${rel}'`);
  documents.push([rel, readJson(join(baseDir, rel))]);
}

// ---- walk
const DECIMAL = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/;
const SKIP = new Set(['oqf', 'id', 'version', 'code', 'ref', 'label', 'description', 'message', 'semantic', 'group', 'unit', 'orderCode', 'rounding', 'include']);
const PAGE = /\b(?:pp?|pages?)\.?\s*(\d+)(?:\s*[-–]\s*(\d+))?/gi;
const pagesOf = (text) => {
  const out = new Set();
  for (const m of text.matchAll(PAGE)) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let p = a; p <= b && p - a < 50; p++) out.add(p);
  }
  return out;
};
const notFound = [];
const unsourced = [];
const noPage = [];
let checked = 0;
const isCheckable = (s) => !(Number.isInteger(s) && s >= 0 && s <= 9);
function visit(value, path, ctx) {
  if (Array.isArray(value)) return value.forEach((v, i) => visit(v, `${path}[${i}]`, ctx));
  if (value && typeof value === 'object') {
    let here = ctx;
    if (typeof value['x-source'] === 'string') {
      const cited = pagesOf(value['x-source']);
      here = { cited, text: value['x-source'], at: path };
      if (cited.size === 0) noPage.push({ path, source: value['x-source'] });
    }
    for (const [k, v] of Object.entries(value)) if (!k.startsWith('x-') && !SKIP.has(k)) visit(v, path ? `${path}.${k}` : k, here);
    return;
  }
  let n = null;
  if (typeof value === 'number' && Number.isFinite(value)) n = String(Math.abs(value));
  else if (typeof value === 'string' && DECIMAL.test(value)) n = value.replace(/^-/, '');
  if (n === null) return;
  const asInt = /^\d+$/.test(n) ? Number(n) : NaN;
  if (Number.isInteger(asInt) && asInt <= 9) return; // as check_markdown_numbers.py: 0 to 9 are not checked
  if (!ctx) return void unsourced.push({ path, value });
  if (ctx.cited.size === 0) return; // reported once as an x-source without a page
  if (ctx.cited.has(asInt)) return; // the number of a page
  checked++;
  const form = canon(n.replace('.', ','));
  const found = [...ctx.cited].some((p) => pages.get(p)?.has(form));
  if (!found) notFound.push({ path, value, pages: [...ctx.cited], source: ctx.text });
}
for (const [name, doc] of documents) visit(doc, '', null);

const ok = notFound.length === 0;
if (asJson) {
  console.log(JSON.stringify({ ok, checked, notFound, unsourced, sourceWithoutPage: noPage }, null, 2));
} else {
  for (const x of notFound) console.log(`NOT FOUND ${x.path} = ${x.value}: not on page ${x.pages.join(' or ')} of the paper (x-source: ${x.source})`);
  for (const x of noPage) console.log(`no page    ${x.path}: x-source cites no page (${x.source})`);
  for (const x of unsourced) console.log(`no source  ${x.path} = ${x.value}`);
  console.log(`check_sources: ${checked} sourced number(s) checked, ${notFound.length} not found, ${unsourced.length} without x-source, ${noPage.length} x-source without a page`);
  console.log(ok ? 'check_sources: OK' : 'check_sources: FAILED');
}
process.exit(ok ? 0 : 1);
