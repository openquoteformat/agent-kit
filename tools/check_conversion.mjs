#!/usr/bin/env node
// check_conversion.mjs - step 0 of the conversion: is conversion.json valid, and is everything it needs present?
//
// usage: node check_conversion.mjs <workspace directory> [--json]
//
// Checks, without any dependency:
//   1. conversion.json has the structure of conversion.schema.json (hand-written copy of its rules; check.mjs
//      proves that both refuse the same wrong files);
//   2. the tools are there: node 22 or later, the reference reader (bin/oqf.js), python3 and pdftotext when a PDF has
//      to be read, the converter command when there is one;
//   3. the sources exist: the PDFs (or, when the PDF is absent, the page texts already written under paper/<name>/),
//      the sheets, the examples, the computer tariff.
// Last line: `check_conversion: OK` or `check_conversion: FAILED, n problem(s)`. Exit 0 or 1; 2 for wrong usage.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { delimiter, basename, extname, isAbsolute, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ID = /^[a-z][a-z0-9_]{0,63}$/;
const LANGUAGE = /^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$/; // a locale tag of the specification (section 2.7)
const PAGES = /^[0-9]+(-[0-9]+)?(,[0-9]+(-[0-9]+)?)*$/;
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const nonEmpty = (x) => typeof x === 'string' && x.length > 0;

/** Structure problems of a conversion.json document (same rules as conversion.schema.json). */
export function structureProblems(d) {
  const out = [];
  const bad = (path, msg) => out.push(`${path}: ${msg}`);
  const members = (o, allowed, path) => {
    for (const k of Object.keys(o)) if (!allowed.includes(k) && !k.startsWith('x-')) bad(`${path}.${k}`, 'unknown member');
  };
  if (!isObj(d)) return ['conversion.json: must be a JSON object'];
  members(d, ['oqfConversion', 'id', 'label', 'supplier', 'language', 'sources', 'reader', 'tolerance', 'goals', 'limits'], '$');
  for (const k of ['oqfConversion', 'id', 'label', 'supplier', 'language', 'sources', 'reader']) if (!(k in d)) bad(`$.${k}`, 'required');
  if ('oqfConversion' in d && d.oqfConversion !== '0.1') bad('$.oqfConversion', "must be '0.1'");
  if ('id' in d && !(typeof d.id === 'string' && ID.test(d.id))) bad('$.id', 'a lower-case identifier (letters, digits, underscore, starts with a letter)');
  for (const k of ['label', 'supplier', 'reader']) if (k in d && !nonEmpty(d[k])) bad(`$.${k}`, 'a non-empty string');
  if ('language' in d && !(typeof d.language === 'string' && LANGUAGE.test(d.language))) bad('$.language', 'a language tag as in section 2.7 of the specification (lower-case language, upper-case country, a hyphen): fr, nl-BE, en-GB');
  if ('sources' in d) {
    const s = d.sources;
    if (!isObj(s)) bad('$.sources', 'must be an object');
    else {
      members(s, ['computer', 'paper', 'sheets', 'examples'], '$.sources');
      if ('computer' in s) {
        const c = s.computer;
        if (!isObj(c)) bad('$.sources.computer', 'must be an object');
        else {
          members(c, ['description', 'input', 'command'], '$.sources.computer');
          if (!nonEmpty(c.description)) bad('$.sources.computer.description', 'required, a non-empty string');
          if ('input' in c && !nonEmpty(c.input)) bad('$.sources.computer.input', 'a non-empty string');
          if ('command' in c) {
            if (!Array.isArray(c.command) || c.command.length < 1 || !c.command.every((x) => typeof x === 'string')) bad('$.sources.computer.command', 'a non-empty array of strings (an argument list, not one string)');
            if (!('input' in c)) bad('$.sources.computer.input', 'required when there is a command');
          }
        }
      }
      for (const k of ['paper', 'sheets', 'examples']) {
        if (!(k in s)) continue;
        if (!Array.isArray(s[k])) { bad(`$.sources.${k}`, 'must be an array'); continue; }
        s[k].forEach((e, i) => {
          const p = `$.sources.${k}[${i}]`;
          if (!isObj(e)) return bad(p, 'must be an object');
          members(e, k === 'paper' ? ['file', 'pages', 'subject'] : ['file', 'subject'], p);
          if (!nonEmpty(e.file)) bad(`${p}.file`, 'required, a non-empty string');
          if (!nonEmpty(e.subject)) bad(`${p}.subject`, 'required, a non-empty string');
          if (k === 'paper' && 'pages' in e && !(typeof e.pages === 'string' && PAGES.test(e.pages))) bad(`${p}.pages`, 'a page list such as 2-4,7');
        });
      }
    }
  }
  if ('tolerance' in d && !(typeof d.tolerance === 'number' && d.tolerance >= 0)) bad('$.tolerance', 'a number, 0 or more');
  if ('goals' in d) {
    if (!isObj(d.goals)) bad('$.goals', 'must be an object');
    else {
      members(d.goals, ['components', 'semantics', 'simpleLabels'], '$.goals');
      for (const [k, v] of Object.entries(d.goals)) if (!k.startsWith('x-') && typeof v !== 'boolean') bad(`$.goals.${k}`, 'must be true or false');
    }
  }
  if ('limits' in d) {
    if (!isObj(d.limits)) bad('$.limits', 'must be an object');
    else {
      members(d.limits, ['rounds'], '$.limits');
      if ('rounds' in d.limits && !(Number.isInteger(d.limits.rounds) && d.limits.rounds >= 1 && d.limits.rounds <= 20)) bad('$.limits.rounds', 'an integer from 1 to 20');
    }
  }
  return out;
}

const which = (cmd) => {
  if (cmd.includes('/')) return existsSync(cmd);
  return (process.env.PATH ?? '').split(delimiter).some((d) => d && existsSync(join(d, cmd)));
};

/** Pages of a "2-4,7" list, or null for every page. */
const pageList = (spec) => spec === undefined ? null : spec.split(',').flatMap((part) => {
  const [a, b = a] = part.split('-').map(Number);
  return Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
});

function main(argv) {
  const as_json = argv.includes('--json');
  const rest = argv.filter((a) => a !== '--json');
  if (rest.length !== 1 || rest[0].startsWith('--')) { console.error('usage: node check_conversion.mjs <workspace directory> [--json]'); return 2; }
  const ws = resolve(rest[0]);
  const problems = [];
  const notes = [];
  const file = join(ws, 'conversion.json');
  let conv;
  if (!existsSync(file)) problems.push(`${file}: missing`);
  else {
    try { conv = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { problems.push(`conversion.json: not valid JSON (${e.message})`); }
  }
  if (conv) {
    problems.push(...structureProblems(conv).map((p) => `conversion.json ${p}`));
    if (!problems.length) {
      const at = (p) => (isAbsolute(p) ? p : join(ws, p));
      // tools
      if (Number(process.versions.node.split('.')[0]) < 22) problems.push(`node 22 or later is needed (this is ${process.versions.node})`);
      const reader = at(conv.reader);
      if (!existsSync(join(reader, 'bin', 'oqf.js'))) problems.push(`reader: ${join(reader, 'bin', 'oqf.js')} not found (conversion.json "reader" is the reader folder)`);
      else {
        const t = spawnSync(process.execPath, [join(reader, 'bin', 'oqf.js'), 'verdict'], { encoding: 'utf8' });
        if (t.status !== 2 || !/oqf verdict/.test(t.stderr)) problems.push('reader: this reader has no `oqf verdict` command (use a reader of this repository)');
        else notes.push(`reader: ${conv.reader}`);
      }
      // sources
      let needsPdf = false;
      for (const [i, p] of (conv.sources.paper ?? []).entries()) {
        const stem = basename(p.file, extname(p.file));
        const dir = join(ws, 'paper', stem);
        const pages = pageList(p.pages);
        const have = (n) => existsSync(join(dir, `page-${String(n).padStart(3, '0')}.txt`));
        const textsOk = pages ? pages.every(have) : existsSync(dir) && readdirSync(dir).some((f) => /^page-\d+\.txt$/.test(f));
        if (existsSync(at(p.file))) { needsPdf = needsPdf || !textsOk; notes.push(`paper[${i}]: ${p.file}${textsOk ? ' (page texts already written)' : ''}`); }
        else if (textsOk) notes.push(`paper[${i}]: ${p.file} absent, but its page texts are already in paper/${stem}/`);
        else problems.push(`sources.paper[${i}]: ${p.file} not found and no page text in paper/${stem}/`);
      }
      if (needsPdf) {
        if (!which('pdftotext')) problems.push('pdftotext is missing (install poppler); needed to read the PDF');
        if (!which('python3')) problems.push('python3 is missing; needed by paper_to_text.py and check_markdown_numbers.py');
      } else if ((conv.sources.paper ?? []).length && !which('python3')) problems.push('python3 is missing; needed by check_markdown_numbers.py');
      for (const k of ['sheets', 'examples']) for (const [i, e] of (conv.sources[k] ?? []).entries()) if (!existsSync(at(e.file))) problems.push(`sources.${k}[${i}]: ${e.file} not found`);
      const c = conv.sources.computer;
      if (c) {
        if (c.input && !existsSync(at(c.input))) problems.push(`sources.computer.input: ${c.input} not found`);
        if (c.command) {
          const exe = c.command[0];
          if (!which(exe.includes('/') && !isAbsolute(exe) ? at(exe) : exe)) problems.push(`sources.computer.command: '${exe}' not found (the converter is supplied by the user)`);
        }
      }
      if (!conv.sources.computer && !(conv.sources.examples ?? []).length) problems.push('no converter and no priced example: no conformance case can be written, nothing could prove the prices');
      if (!(conv.sources.paper ?? []).length && !(conv.sources.sheets ?? []).length && !conv.sources.computer) problems.push('no source to convert: give paper, sheets or computer');
    }
  }
  if (as_json) console.log(JSON.stringify({ ok: problems.length === 0, problems, notes }, null, 2));
  else {
    for (const n of notes) console.log(`ok: ${n}`);
    for (const p of problems) console.log(`problem: ${p}`);
    console.log(problems.length ? `check_conversion: FAILED, ${problems.length} problem(s)` : 'check_conversion: OK');
  }
  return problems.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
