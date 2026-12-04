#!/usr/bin/env node
// apply_correspondence.mjs - give a package its meaning, and nothing else.
//
// usage: node apply_correspondence.mjs <package directory | tariff.json> <correspondence.json> [--vocabulary file] [--dry-run]
//
// A correspondence file carries the trade wording and the plain wording of labels, the semantic codes of the
// shared vocabulary, and groups. It is applied to the products and blocks of a package. It can change only:
//   label, semantic, group (of properties), groups (of products and blocks), label and semantic (of values and components).
// It never touches a price, a rule, a condition, a table, a limit or a default. The tool proves it: after writing
// in memory, it strips those presentation members from the package before and after and compares what is left; any
// difference stops the tool and nothing is written. A correspondence file that contains any other member is refused.
// When the package has a manifest.json, the hashes of the rewritten files are updated.
//
// Format:
// {
//   "correspondence": "0.1",
//   "language": "fr",                          // optional: language of the labels (default: the tariff's default language)
//   "products": {
//     "<product id>": {
//       "label": { "technical": "...", "simple": "..." },     // either may be missing; a string means technical
//       "groups": [ { "id": "dimensions", "label": { "technical": "Dimensions" } } ],
//       "properties": {
//         "<property id>": { "label": {...}, "semantic": "dimension.width", "group": "dimensions",
//                            "values": { "<value id>": { "label": {...}, "semantic": "operation.motor.radio" } } }
//       },
//       "components": { "<component id>": { "label": {...}, "semantic": "side.left" } }
//     }
//   },
//   "blocks": { "<block id>": { "groups": [...], "properties": {...}, "components": {...} } }
// }
// Exit codes: 0 applied, 1 refused (nothing written), 2 wrong usage or unreadable input.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const ID = /^[a-z][a-z0-9_]{0,63}$/;
const SEMANTIC = /^[a-z][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)*$/; // Part 1, section 2.1
const LANGUAGE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
let vocabularyPath = join(here, '..', '..', 'spec', 'profiles', 'vocabulary.json');
const rest = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dry-run') continue;
  if (args[i] === '--vocabulary') { vocabularyPath = args[++i]; continue; }
  rest.push(args[i]);
}
if (rest.length !== 2 || rest.some((a) => a === undefined || a.startsWith('--'))) {
  console.error('usage: node apply_correspondence.mjs <package directory | tariff.json> <correspondence.json> [--vocabulary file] [--dry-run]');
  process.exit(2);
}

const readJson = (p) => {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { console.error(`apply_correspondence: ${p}: ${e.message}`); process.exit(2); }
};
const [target, corrPath] = rest;
const corr = readJson(corrPath);
const isDir = existsSync(target) && statSync(target).isDirectory();
if (!existsSync(target)) { console.error(`apply_correspondence: no such file or directory: ${target}`); process.exit(2); }
const rootFile = isDir ? join(target, 'tariff.json') : target;
const baseDir = isDir ? target : dirname(target);

// ---- load the root document and its included files (each one is rewritten on its own)
const files = new Map(); // path -> { doc, original }
const load = (p) => { const doc = readJson(p); files.set(p, { doc, original: structuredClone(doc) }); return doc; };
const root = load(rootFile);
for (const rel of Array.isArray(root.include) ? root.include : []) {
  if (typeof rel !== 'string' || rel.startsWith('/') || rel.split('/').includes('..')) { console.error(`apply_correspondence: bad include path '${rel}'`); process.exit(2); }
  load(join(baseDir, rel));
}
const language = corr.language ?? root.tariff?.defaultLanguage;

// ---- vocabulary
let vocabulary = null;
if (existsSync(vocabularyPath)) vocabulary = new Map(readJson(vocabularyPath).codes.map((c) => [c.code, c.kind]));

// ---- strict reading of the correspondence file
const errors = [];
const warnings = [];
const bad = (path, msg) => errors.push(`${path}: ${msg}`);
const only = (obj, allowed, path) => {
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) bad(`${path}.${k}`, `not allowed in a correspondence file (allowed here: ${allowed.join(', ')})`);
};
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

function checkLabel(l, path) {
  if (typeof l === 'string') { if (l.trim() === '') bad(path, 'empty label'); else if (/(?<![A-Za-z0-9])\d/.test(l)) warnings.push(`${path}: the label contains a digit; a label must not carry a price or a limit`); return; }
  if (!isObj(l)) return bad(path, 'a label is a string or { "technical"?, "simple"? }');
  only(l, ['technical', 'simple'], path);
  if (!('technical' in l) && !('simple' in l)) bad(path, 'give "technical", "simple" or both');
  for (const k of ['technical', 'simple']) {
    if (k in l) {
      if (typeof l[k] !== 'string' || l[k].trim() === '') bad(`${path}.${k}`, 'must be a non-empty string');
      else if (/(?<![A-Za-z0-9])\d/.test(l[k])) warnings.push(`${path}.${k}: the label contains a digit; a label must not carry a price or a limit`);
    }
  }
}
function checkSemantic(code, kind, path) {
  if (typeof code !== 'string' || code.length > 128 || !SEMANTIC.test(code)) return bad(path, 'a semantic code looks like dimension.width or up-and-over (lower-case letters, digits and hyphens, no underscore)');
  if (vocabulary) {
    if (!vocabulary.has(code)) bad(path, `'${code}' is not in the vocabulary (leave it out and ask a question instead)`);
    else if (vocabulary.get(code) !== kind) bad(path, `'${code}' is a ${vocabulary.get(code)} code, not a ${kind} code`);
  }
}
function checkSlot(slot, kind, path) {
  if (!isObj(slot)) return bad(path, 'must be an object');
  only(slot, ['label', 'semantic'], path);
  if ('label' in slot) checkLabel(slot.label, `${path}.label`);
  if ('semantic' in slot) checkSemantic(slot.semantic, kind, `${path}.semantic`);
}
function checkGroups(groups, path) {
  if (!Array.isArray(groups)) return bad(path, 'must be an array of { "id", "label" }');
  groups.forEach((g, i) => {
    const p = `${path}[${i}]`;
    if (!isObj(g)) return bad(p, 'must be an object');
    only(g, ['id', 'label'], p);
    if (typeof g.id !== 'string' || !ID.test(g.id)) bad(`${p}.id`, 'an identifier is required');
    if (!('label' in g)) bad(`${p}.label`, 'required'); else checkLabel(g.label, `${p}.label`);
  });
}
function checkItem(item, path, isProduct) {
  if (!isObj(item)) return bad(path, 'must be an object');
  only(item, isProduct ? ['label', 'groups', 'properties', 'components'] : ['groups', 'properties', 'components'], path);
  if ('label' in item) checkLabel(item.label, `${path}.label`);
  if ('groups' in item) checkGroups(item.groups, `${path}.groups`);
  for (const [pid, p] of Object.entries(item.properties ?? {})) {
    const pp = `${path}.properties.${pid}`;
    if (!ID.test(pid)) bad(pp, 'not an identifier');
    if (!isObj(p)) { bad(pp, 'must be an object'); continue; }
    only(p, ['label', 'semantic', 'group', 'values'], pp);
    if ('label' in p) checkLabel(p.label, `${pp}.label`);
    if ('semantic' in p) checkSemantic(p.semantic, 'property', `${pp}.semantic`);
    if ('group' in p && (typeof p.group !== 'string' || !ID.test(p.group))) bad(`${pp}.group`, 'a group identifier is required');
    for (const [vid, v] of Object.entries(p.values ?? {})) checkSlot(v, 'value', `${pp}.values.${vid}`);
  }
  for (const [cid, c] of Object.entries(item.components ?? {})) checkSlot(c, 'component', `${path}.components.${cid}`);
}
if (!isObj(corr)) { console.error('apply_correspondence: the correspondence file must be a JSON object'); process.exit(2); }
only(corr, ['correspondence', 'language', 'products', 'blocks'], '$');
if (corr.correspondence !== undefined && corr.correspondence !== '0.1') bad('$.correspondence', "only '0.1' is known");
if (typeof language !== 'string' || !LANGUAGE.test(language)) bad('$.language', 'a language tag is required (the tariff has no default language)');
for (const [pid, p] of Object.entries(corr.products ?? {})) checkItem(p, `$.products.${pid}`, true);
for (const [bid, b] of Object.entries(corr.blocks ?? {})) checkItem(b, `$.blocks.${bid}`, false);
if (errors.length) fail();

// ---- locate and apply
const findHolder = (kind, id) => {
  for (const { doc } of files.values()) if (isObj(doc[kind]) && isObj(doc[kind][id])) return doc[kind][id];
  return null;
};
function applyLabel(target, key, label) {
  const l = typeof label === 'string' ? { technical: label } : label;
  const current = target[key];
  let perLang;
  if (isObj(current)) perLang = { ...current };
  else perLang = {};
  const existing = perLang[language];
  let entry = isObj(existing) ? { ...existing } : typeof existing === 'string' ? { technical: existing } : {};
  if (typeof current === 'string' && !('technical' in l) && !('technical' in entry)) entry.technical = current;
  Object.assign(entry, l);
  perLang[language] = entry;
  target[key] = perLang;
}
function applyItem(doc, item, path, isProduct) {
  if ('label' in item && isProduct) applyLabel(doc, 'label', item.label);
  for (const g of item.groups ?? []) {
    doc.groups ??= [];
    let found = doc.groups.find((x) => x.id === g.id);
    if (!found) { found = { id: g.id }; doc.groups.push(found); }
    applyLabel(found, 'label', g.label);
  }
  for (const [pid, p] of Object.entries(item.properties ?? {})) {
    const prop = (doc.properties ?? []).find((x) => x.id === pid);
    if (!prop) { bad(`${path}.properties.${pid}`, 'no such property in the package'); continue; }
    if ('label' in p) applyLabel(prop, 'label', p.label);
    if ('semantic' in p) prop.semantic = p.semantic;
    if ('group' in p) prop.group = p.group;
    if (p.values) {
      if (prop.type !== 'choice' || !Array.isArray(prop.values)) { bad(`${path}.properties.${pid}.values`, 'values are listed here only for a choice property written with "values" (labels of values read from a table belong to the table)'); continue; }
      for (const [vid, v] of Object.entries(p.values)) {
        const val = prop.values.find((x) => x.id === vid);
        if (!val) { bad(`${path}.properties.${pid}.values.${vid}`, 'no such value'); continue; }
        if ('label' in v) applyLabel(val, 'label', v.label);
        if ('semantic' in v) val.semantic = v.semantic;
      }
    }
  }
  for (const [cid, c] of Object.entries(item.components ?? {})) {
    const comp = (doc.components ?? []).find((x) => x.id === cid);
    if (!comp) { bad(`${path}.components.${cid}`, 'no such component in the package'); continue; }
    if ('label' in c) applyLabel(comp, 'label', c.label);
    if ('semantic' in c) comp.semantic = c.semantic;
  }
}
for (const [pid, p] of Object.entries(corr.products ?? {})) {
  const holder = findHolder('products', pid);
  if (!holder) bad(`$.products.${pid}`, 'no such product in the package'); else applyItem(holder, p, `$.products.${pid}`, true);
}
for (const [bid, b] of Object.entries(corr.blocks ?? {})) {
  const holder = findHolder('blocks', bid);
  if (!holder) bad(`$.blocks.${bid}`, 'no such block in the package'); else applyItem(holder, b, `$.blocks.${bid}`, false);
}
if (errors.length) fail();

// ---- proof: what is left after removing the presentation members must be identical
function stripPresentation(doc) {
  const d = structuredClone(doc);
  const slot = (o) => { delete o.label; delete o.semantic; };
  const item = (it, isProduct) => {
    if (isProduct) delete it.label;
    delete it.groups;
    for (const p of it.properties ?? []) {
      slot(p); delete p.group;
      for (const v of p.values ?? []) slot(v);
    }
    for (const c of it.components ?? []) slot(c);
  };
  for (const p of Object.values(d.products ?? {})) item(p, true);
  for (const b of Object.values(d.blocks ?? {})) item(b, false);
  return d;
}
for (const [p, { doc, original }] of files) {
  if (!isDeepStrictEqual(stripPresentation(doc), stripPresentation(original))) {
    console.error(`apply_correspondence: INTERNAL CHECK FAILED: ${p} changed beyond presentation members; nothing written`);
    process.exit(1);
  }
}
// an expression that reads a label (`p.label`) could change with a label: the verdict must be replayed (it always is)
const readsLabel = [];
const scan = (x, path) => {
  if (typeof x === 'string') { if (/\.label\b/.test(x)) readsLabel.push(path); }
  else if (Array.isArray(x)) x.forEach((v, i) => scan(v, `${path}[${i}]`));
  else if (isObj(x)) for (const [k, v] of Object.entries(x)) scan(v, `${path}.${k}`);
};
for (const [p, { doc }] of files) for (const k of ['products', 'blocks']) for (const [id, it] of Object.entries(doc[k] ?? {})) {
  for (const m of ['computed', 'rules', 'lines', 'components']) scan(it[m], `${p}:${k}.${id}.${m}`);
  scan(it.orderCode, `${p}:${k}.${id}.orderCode`);
}
for (const w of readsLabel) warnings.push(`${w}: an expression reads a label; replay oqf verdict and read it carefully`);

// ---- write
const changed = [];
if (!dryRun) {
  for (const [p, { doc, original }] of files) {
    if (isDeepStrictEqual(doc, original)) continue;
    writeFileSync(p, JSON.stringify(doc, null, 2) + '\n');
    changed.push(p);
  }
  const manifestPath = join(baseDir, 'manifest.json');
  if (isDir && changed.length && existsSync(manifestPath)) {
    const manifest = readJson(manifestPath);
    for (const f of manifest.files ?? []) {
      f.sha256 = createHash('sha256').update(readFileSync(join(baseDir, f.path))).digest('hex');
    }
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    changed.push(manifestPath);
  }
}
for (const w of warnings) console.log(`warning: ${w}`);
const nProducts = Object.keys(corr.products ?? {}).length;
const nBlocks = Object.keys(corr.blocks ?? {}).length;
console.log(`${dryRun ? 'checked (dry run)' : 'applied'}: ${nProducts} product(s), ${nBlocks} block(s); prices, rules, conditions and tables untouched (checked)`);
for (const c of changed) console.log(`  written: ${c}`);
process.exit(0);

function fail() {
  for (const e of errors) console.error(`refused: ${e}`);
  console.error(`apply_correspondence: ${errors.length} problem(s); nothing written`);
  process.exit(1);
}
