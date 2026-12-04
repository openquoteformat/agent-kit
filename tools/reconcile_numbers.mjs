#!/usr/bin/env node
// reconcile_numbers.mjs - bring a package and the paper tariff together by their numbers. It reads no meaning.
//
// usage: node reconcile_numbers.mjs <package directory | tariff.json> <paper.md> [<paper.md> ...]
//                                   [--ratio <n>] [--report <file.md>] [--questions <workspace | questions.json>] [--json]
//
// The package is what computes (often the output of a converter); the paper is the Markdown of the PDFs, with
// its <!-- page N --> markers. The tool answers four questions, with no AI:
//   1. are the prices of the package in the paper? Every price of the package (cells of the tables, fixed amounts,
//      rates) is looked up in the numbers of the paper;
//   2. is there a constant ratio between the two? A paper of another date gives every price times the same number
//      (a general price change): the ratio is found alone, or given with --ratio;
//   3. where? Each table and each product gets the page where most of its prices are;
//   4. what does the paper have that the package does not? Page by page, the share of the numbers of the paper
//      that the package knows.
// What it cannot decide becomes a question (--questions): a ratio other than 1, tables that are not in the paper,
// prices that are not where the others of their table are, pages that the package does not know. The ids of
// these questions start with `numbers.`; see questions.mjs.
//
// It is a report, not a gate: exit 0 when it ran, 2 for wrong usage or unreadable input.
// Last line: `reconcile_numbers: n of m prices of the package are in the paper (ratio r); q question(s)`.
// No dependency (it uses the reference reader of this repository to read the package).
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { loadTariff } from '../../tools/reader/src/index.js';
import { mergeQuestions, questionsFile, readQuestions, writeQuestions } from './questions.mjs';

const USAGE = 'usage: node reconcile_numbers.mjs <package directory | tariff.json> <paper.md> [<paper.md> ...] [--ratio n] [--report file.md] [--questions workspace|questions.json] [--json]';
const args = process.argv.slice(2);
const fail = (msg) => { console.error(`reconcile_numbers: ${msg}`); process.exit(2); };
const option = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  if (args[i + 1] === undefined) fail(USAGE);
  return args.splice(i, 2)[1];
};
const forcedRatio = option('--ratio');
const reportFile = option('--report');
const questionsTarget = option('--questions');
const asJson = args.includes('--json');
const rest = args.filter((a) => a !== '--json');
if (rest.length < 2 || rest.some((a) => a.startsWith('--')) || (forcedRatio !== undefined && !(Number(forcedRatio) > 0))) fail(USAGE);
const [target, ...papers] = rest;

// ---------------------------------------------------------------- the numbers of the paper, page by page
const SPACES = '   ';
const NUMBER = new RegExp(`(?<![\\d.,])(\\d{1,3}(?:[${SPACES}.]\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)(?!\\d)`, 'g');
const MARKER = /<!--\s*page\s+(\d+)\s*-->/gi;
/** The readings of a number as printed: "1 480,00" is 1480; "100 103" is 100103 or the two numbers 100 and 103. */
function readings(token) {
  const groups = token.split(new RegExp(`[${SPACES}]`));
  const value = (t) => {
    let s = t.replace(new RegExp(`[${SPACES}]`, 'g'), '');
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, ''); // a dot between groups of three digits
    s = s.replace(',', '.');
    return { value: Number(s), decimals: s.includes('.') ? s.length - s.indexOf('.') - 1 : 0 };
  };
  const out = [value(token)];
  // a run of groups that all have three digits may be several numbers side by side, not one large number
  if (groups.length > 1 && groups[0].length === 3) for (const g of groups) out.push(value(g));
  return out;
}
/** @type {{ file: string, page: number, value: number }[]} */
const paper = [];
for (const file of papers) {
  if (!existsSync(file)) fail(`no such file: ${file}`);
  const parts = readFileSync(file, 'utf8').split(MARKER);
  if (parts.length < 3) fail(`${file}: no page marker found (<!-- page N -->)`);
  for (let i = 1; i < parts.length; i += 2) {
    const page = Number(parts[i]);
    for (const m of parts[i + 1].matchAll(NUMBER)) {
      for (const r of readings(m[1])) if (Number.isFinite(r.value) && r.value > 0) paper.push({ file: basename(file), page, value: r.value });
    }
  }
}

// ---------------------------------------------------------------- the numbers of the package
let doc;
try {
  doc = loadTariff(statSync(target).isDirectory() && !existsSync(join(target, 'manifest.json')) ? join(target, 'tariff.json') : target).document;
} catch (e) {
  fail(`cannot read the package ${target}: ${e.message}`);
}
/** Prices: what is looked up in the paper. @type {{ where: string, group: string, value: number, decimals: number }[]} */
const prices = [];
/** Every other number the package holds (axes, limits, constants…): the paper may print them too. */
const others = new Set();
const decimalsOf = (x) => { const s = String(x); return s.includes('.') ? s.length - s.indexOf('.') - 1 : 0; };
const isNumeric = (x) => typeof x === 'number' || (typeof x === 'string' && /^-?\d+(\.\d+)?$/.test(x));
const price = (where, group, x) => { const v = Math.abs(Number(x)); if (v > 0) prices.push({ where, group, value: v, decimals: decimalsOf(x) }); };
const DECIMAL_LITERAL = /(?<![\w.'])\d+\.\d+(?![\w.])/g;
/** A price: a number, a decimal string, an expression (its decimal literals are rates), or a price form. */
function fromPrice(p, where, group) {
  if (p === undefined || p === null) return;
  if (isNumeric(p)) return price(where, group, p);
  if (typeof p === 'string') { for (const m of p.matchAll(DECIMAL_LITERAL)) if (Number(m[0]) >= 1) price(`${where} (in an expression)`, group, m[0]); return; }
  if (typeof p === 'object') for (const k of ['amount', 'rate', 'minAmount']) fromPrice(p[k], `${where}.${k}`, group);
}
for (const [id, t] of Object.entries(doc.tables ?? {})) {
  const group = `table ${id}`;
  if (t.type === 'grid') {
    const walk = (node, path) => (Array.isArray(node) ? node.forEach((c, i) => walk(c, [...path, i])) : node !== null && isNumeric(node) && price(`${id}[${path.join('][')}]`, group, node));
    walk(t.values, []);
  } else if (Array.isArray(t.rows)) {
    t.rows.forEach((row, r) => Array.isArray(row) && row.forEach((c, j) => { if (t.columns?.[j]?.type === 'number' && c !== null && isNumeric(c)) price(`${id} row ${r + 1}, ${t.columns[j].id}`, group, c); }));
  }
}
for (const [kind, set] of [['product', doc.products ?? {}], ['block', doc.blocks ?? {}]]) {
  for (const [id, p] of Object.entries(set)) {
    const group = `${kind} ${id}`;
    for (const pr of p.properties ?? []) {
      fromPrice(pr.price, `${id}, property ${pr.id}`, group);
      for (const v of Array.isArray(pr.values) ? pr.values : []) fromPrice(v.price, `${id}, ${pr.id} = ${v.id}`, group);
    }
    for (const l of p.lines ?? []) fromPrice(l.price, `${id}, line ${l.id}`, group);
    for (const c of p.computed ?? []) fromPrice(typeof c.value === 'string' ? c.value : undefined, `${id}, computed ${c.id}`, group);
  }
}
(function everyNumber(node) {
  if (Array.isArray(node)) node.forEach(everyNumber);
  else if (node && typeof node === 'object') Object.values(node).forEach(everyNumber);
  else if (isNumeric(node)) others.add(Math.abs(Number(node)));
})(doc);
if (prices.length === 0) fail('no price found in the package');

// ---------------------------------------------------------------- the ratio between the two
const paperValues = [...new Set(paper.map((q) => q.value))].sort((a, b) => a - b);
const pagesOf = new Map(); // value -> the pages where it is printed
for (const q of paper) { const k = `${q.file} p. ${q.page}`; (pagesOf.get(q.value) ?? pagesOf.set(q.value, new Set()).get(q.value)).add(k); }
const grain = 0.5 * 10 ** -Math.max(...prices.map((p) => p.decimals)); // half the last digit the package writes
const firstAtLeast = (x) => { let lo = 0, hi = paperValues.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (paperValues[mid] < x) lo = mid + 1; else hi = mid; } return lo; };
/** The numbers of the paper that give this price once multiplied by the ratio and rounded as the package rounds. */
function matches(p, ratio) {
  const eps = ratio === 1 ? 1e-9 : grain / ratio + 1e-9;
  const out = [];
  for (let i = firstAtLeast(p.value / ratio - eps); i < paperValues.length && paperValues[i] <= p.value / ratio + eps; i++) out.push(paperValues[i]);
  return out;
}
const scalable = prices.filter((p) => p.value >= 10); // a small number matches anything: it says nothing of a ratio
const sample = scalable.length > 4000 ? scalable.filter((_, i) => i % Math.ceil(scalable.length / 4000) === 0) : scalable;
const supportOf = (ratio, set = scalable) => set.filter((p) => matches(p, ratio).length).length;
let ratio = 1;
if (forcedRatio !== undefined) ratio = Number(forcedRatio);
else if (sample.length) {
  // candidate ratios: for every price, every number of the paper within 25 %, the ratio at three decimals
  const votes = new Map();
  for (const p of sample) {
    const seen = new Set();
    for (let i = firstAtLeast(p.value / 1.25); i < paperValues.length && paperValues[i] <= p.value / 0.8; i++) {
      const key = (p.value / paperValues[i]).toFixed(3);
      if (!seen.has(key)) { seen.add(key); votes.set(key, (votes.get(key) ?? 0) + 1); }
    }
  }
  const identity = supportOf(1, sample);
  let best = { ratio: 1, support: identity };
  for (const [key] of [...votes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)) {
    // around a candidate, the ratio at four decimals that explains most prices
    for (let r = Number(key) - 0.0005; r <= Number(key) + 0.00051; r += 0.0001) {
      const support = supportOf(Number(r.toFixed(4)), sample);
      if (support > best.support) best = { ratio: Number(r.toFixed(4)), support };
    }
  }
  // the same prices win, unless another ratio explains clearly more of them
  if (best.ratio !== 1 && best.support > identity * 1.2 && best.support >= Math.max(3, 0.3 * sample.length)) ratio = best.ratio;
}
const support = supportOf(ratio);
const confident = scalable.length === 0 || support >= 0.3 * scalable.length;

// ---------------------------------------------------------------- group by group
const groups = new Map();
for (const p of prices) {
  const g = groups.get(p.group) ?? groups.set(p.group, { group: p.group, total: 0, matched: 0, pages: new Map(), missing: [] }).get(p.group);
  g.total++;
  const found = matches(p, ratio);
  if (!found.length) { g.missing.push(p); continue; }
  g.matched++;
  for (const page of new Set(found.flatMap((v) => [...pagesOf.get(v)]))) g.pages.set(page, (g.pages.get(page) ?? 0) + 1);
}
const rows = [...groups.values()].map((g) => {
  const best = [...g.pages.entries()].sort((a, b) => b[1] - a[1])[0];
  return { group: g.group, prices: g.total, found: g.matched, page: best?.[0] ?? null, onThatPage: best?.[1] ?? 0, missing: g.missing.map((p) => ({ where: p.where, value: p.value })) };
}).sort((a, b) => b.prices - a.prices);

// ---------------------------------------------------------------- what the paper has, page by page
const priceValues = prices.map((p) => p.value).sort((a, b) => a - b);
const known = (q) => {
  if (others.has(q.value)) return true;
  const t = q.value * ratio;
  const eps = ratio === 1 ? 1e-9 : grain + 1e-9;
  let lo = 0, hi = priceValues.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (priceValues[mid] < t - eps) lo = mid + 1; else hi = mid; }
  return lo < priceValues.length && priceValues[lo] <= t + eps;
};
const perPage = new Map();
for (const q of paper) {
  if (q.value < 10 || q.value === q.page) continue; // small numbers and the number of the page say nothing
  const e = perPage.get(`${q.file}\n${q.page}`) ?? perPage.set(`${q.file}\n${q.page}`, { file: q.file, page: q.page, numbers: 0, known: 0 }).get(`${q.file}\n${q.page}`);
  e.numbers++;
  if (known(q)) e.known++;
}
const pages = [...perPage.values()];

// ---------------------------------------------------------------- what cannot be decided here: the questions
const pct = (a, b) => `${b ? ((100 * a) / b).toFixed(1) : '0.0'} %`;
const total = prices.length;
const found = rows.reduce((s, r) => s + r.found, 0);
const list = (items, n = 8) => items.slice(0, n).join('; ') + (items.length > n ? `; and ${items.length - n} more` : '');
const questions = [];
if (!confident) {
  questions.push({
    id: 'numbers.no-match', about: 'prices',
    question: 'The prices of the package are not those of the paper, and no constant ratio links them. Are these two documents the same tariff?',
    options: ['Yes: the paper is given for the names and the structure only', 'No: another paper is needed', 'The Markdown of the paper is incomplete: transcribe the missing pages'],
    evidence: `${support} of the ${scalable.length} prices of 10 or more are in the paper, at the best ratio found (${ratio})`,
  });
} else if (ratio !== 1) {
  questions.push({
    id: 'numbers.ratio', about: 'prices',
    question: `The prices of the package are those of the paper times ${ratio} (a general change of ${((ratio - 1) * 100).toFixed(2)} %): the two are not of the same date. Which prices are the right ones for the final package?`,
    options: ['Those of the package (the computer tariff computes; the paper is of another date)', 'Those of the paper: the computer tariff must be updated first'],
    recommended: 1,
    evidence: `${support} of the ${scalable.length} prices of 10 or more are in the paper once divided by ${ratio}; ${supportOf(1)} are there unchanged`,
  });
}
if (confident) {
  const absent = rows.filter((r) => r.prices >= 4 && r.found < 0.5 * r.prices);
  if (absent.length) {
    questions.push({
      id: 'numbers.absent', about: 'coverage',
      question: `${absent.length} part(s) of the package have prices that the paper does not print. Are they products or options that the paper does not list, or pages missing from the Markdown?`,
      options: ['The paper does not list them: keep them, proven by the cases only', 'Pages are missing from the Markdown: transcribe them and run again', 'They should not be in the package: leave them out'],
      evidence: list(absent.map((r) => `${r.group} (${r.found} of ${r.prices} found)`)),
    });
  }
  const partial = rows.filter((r) => r.prices >= 4 && r.found >= 0.5 * r.prices && r.found < r.prices);
  if (partial.length) {
    questions.push({
      id: 'numbers.partial', about: 'prices',
      question: `In ${partial.length} part(s) of the package, some prices are not in the paper where the others of the same part are. A misprint of the paper, a later correction of the computer tariff, or a transcription error?`,
      options: ['Keep the prices of the package and note the differences in the report', 'Check these cells against the page text of the paper first'],
      recommended: 2,
      evidence: list(partial.map((r) => `${r.group}, ${r.page}: ${r.prices - r.found} of ${r.prices} missing (${list(r.missing.map((m) => String(m.value)), 4)})`), 6),
    });
  }
  // runs of pages of the paper that the package does not know
  const unknown = pages.filter((p) => p.numbers >= 20 && p.known < 0.2 * p.numbers).sort((a, b) => a.file.localeCompare(b.file) || a.page - b.page);
  const runs = [];
  for (const p of unknown) {
    const last = runs.at(-1);
    if (last && last.file === p.file && last.to === p.page - 1) last.to = p.page;
    else runs.push({ file: p.file, from: p.page, to: p.page });
  }
  if (runs.length) {
    questions.push({
      id: 'numbers.unknown-pages', about: 'coverage',
      question: `${unknown.length} page(s) of the paper hold numbers that the package does not have. Are they products or options that the computer tariff lacks, or pages that are not about this tariff?`,
      options: ['Not about this tariff: nothing to do', 'Products or options to add to the package: list them', 'The same things under other prices: compare them one by one'],
      evidence: list(runs.map((r) => `${r.file} p. ${r.from}${r.to > r.from ? `-${r.to}` : ''}`)),
    });
  }
}

// ---------------------------------------------------------------- the report
const lines = ['# Reconciliation by numbers', '', `Package: ${basename(target)}. Paper: ${papers.map((f) => basename(f)).join(', ')}.`, ''];
lines.push(ratio === 1 ? '**Ratio package / paper: 1** (the same prices).' : `**Ratio package / paper: ${ratio}**: the package is the paper times ${ratio}, a general change of ${((ratio - 1) * 100).toFixed(2)} %.`);
if (!confident) lines.push('', '**The two do not match by their numbers**: too few prices of the package are in the paper to conclude anything.');
lines.push('', `Prices of the package found in the paper: **${found} of ${total} (${pct(found, total)})**.`, '');
lines.push('| Part of the package | Prices | Found in the paper | Best page | Found on that page |', '|---|---|---|---|---|');
for (const r of rows) lines.push(`| ${r.group} | ${r.prices} | ${r.found} (${pct(r.found, r.prices)}) | ${r.page ?? '-'} | ${r.onThatPage} |`);
const withMissing = rows.filter((r) => r.missing.length);
if (withMissing.length) {
  lines.push('', '## Prices of the package that the paper does not print', '');
  for (const r of withMissing) lines.push(`- **${r.group}** (${r.missing.length}): ${list(r.missing.map((m) => `${m.where} = ${m.value}`), 12)}`);
}
lines.push('', '## What the paper has, page by page', '', 'Numbers of 10 or more printed on the page, and how many of them the package holds (as a price, an axis, a limit…).', '', '| Page | Numbers | Known to the package |', '|---|---|---|');
for (const p of pages) lines.push(`| ${p.file} p. ${p.page} | ${p.numbers} | ${p.known} (${pct(p.known, p.numbers)}) |`);
if (questions.length) {
  lines.push('', '## Questions', '');
  for (const q of questions) lines.push(`- **${q.id}**: ${q.question}  \n  Evidence: ${q.evidence}`);
}
const report = lines.join('\n') + '\n';
if (reportFile) writeFileSync(reportFile, report);
if (questionsTarget) {
  const file = questionsFile(questionsTarget);
  let existing;
  try { existing = readQuestions(file); } catch (e) { fail(e.message); }
  writeQuestions(file, mergeQuestions(existing, 'reconcile_numbers', questions));
}
if (asJson) console.log(JSON.stringify({ ratio, confident, prices: total, found, parts: rows, pages, questions }, null, 2));
else {
  console.log(report);
  console.log(`reconcile_numbers: ${found} of ${total} prices of the package are in the paper (ratio ${ratio}); ${questions.length} question(s)`);
}
