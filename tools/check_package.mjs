#!/usr/bin/env node
// check_package.mjs - warnings about the parts of a package that the validator accepts but that a conversion usually gets wrong.
//
// usage: node check_package.mjs <package directory | tariff.json> [--strict] [--json]
//
// The reference validator says whether the package is VALID. This tool says what looks INCOMPLETE or SUSPECT, for the
// features beyond the price (specification sections 2.6, 4.4, 4.5, 4.6, 9.7, 9.8, 12.1). It never changes a file. Warnings:
//   - a product of a known profile has no `visual.type`, or a `visual.type` that does not start with the type path of
//     its profile (window, roller-shutter, pergola, door/entrance, ...);
//   - a line of kind `eco` has no `scheme` (the validator refuses it as well; here the message says what to write);
//   - a line, a property or a value looks like an eco-contribution (its id or label says "eco", "DEEE", "recycling")
//     but is not a line of kind `eco`: the amount is probably mixed into a price;
//   - a description variant repeats `default` word for word: a variant is written only when the source has such a text;
//   - the measure `weight` has a unit other than KGM;
//   - a performance whose id says it has a unit (uw, ug, ud, acoustic, thermal_delta_r, wind_resistance, snow_load) has neither
//     `unit` nor `unitText`;
//   - a property, a value or a line says "Uw", "thermal transmittance", "acoustic insulation", "burglar", "RC2"... but the product
//     states no performance at all (the paper's characteristics are probably written as an option or a text), or says "CE marking",
//     "NF", "Acotherm", "Qualicoat", "ISO 9001" but the product, the range and the supplier state no certification;
//   - an option (property or value) has the same id or label as a product of the tariff: a product sold as an option is
//     probably a component (see skills/convert-tariff/modeling.md);
//   - translations (specification sections 2.7, 2.8): a catalogue marked `"review": "machine"` (a person must check it), and a
//     language that has a catalogue but misses texts the default language has (the keys that fall back; a regional catalogue such
//     as fr-BE over a default fr is meant to be partial and is not reported).
// Last line: `check_package: OK, n warning(s)`. Exit 0 (1 with --strict when there is a warning; 2 for wrong usage).

import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadTariff } from '../../tools/reader/src/index.js';
import { effectiveDefinition } from '../../tools/reader/src/definition.js';
import { coverage, truncateTag } from '../../tools/reader/src/index.js';

// profile name -> type path prefix of the `visual` (spec/profiles/*.md, section "Visual descriptor")
export const PROFILE_TYPES = {
  window: 'window', 'roller-shutter': 'roller-shutter', pergola: 'pergola', 'entrance-door': 'door',
  awning: 'awning', screen: 'screen', 'venetian-blind': 'venetian-blind', 'swing-shutter': 'swing-shutter',
  'garage-door': 'garage-door', gate: 'gate', 'insect-screen': 'insect-screen',
};

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
// every text of a label or description value (a string, or an object keyed by language, possibly with simple/technical)
const textsOf = (x) => {
  if (typeof x === 'string') return [x];
  if (!isObj(x)) return [];
  return Object.values(x).flatMap((v) => (typeof v === 'string' ? [v] : isObj(v) ? Object.values(v).filter((s) => typeof s === 'string') : []));
};
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// words that say "a characteristic of the product" or "a mark" in a label or an id (after `norm`: lower case, no accent, words)
const PERF_WORDS = /\b(uw|ug|ud|tlw|u value|thermal transmittance|solar factor|light transmission|rw ctr|rw ctr db|acoustic insulation|sound insulation|burglar|burglary|rc [1-6]|rc[1-6]|wind class|wind resistance|snow load)\b/;
const CERT_WORDS = /\b(ce marking|marquage ce|acotherm|qualicoat|qualimarine|cekal|iso 9001|iso 14001|nf marque|nf mark|certifi(?:ed|cat|cation))\b/;
// performance ids that are numbers with a unit: a missing unit is probably an oversight
const PERF_WITH_UNIT = new Set(['uw', 'ug', 'ud', 'acoustic', 'thermal_delta_r', 'wind_resistance', 'snow_load']);
// words that say "eco-contribution" in a label or an id
const ECO_WORDS = /\b(eco|ecotax|ecotaxe|ecoparticipation|eco participation|eco contribution|ecocontribution|deee|weee|recycling|recyclage|take back|takeback)\b/;

/** The warnings for a loaded tariff document: [{ path, message }]. */
export function packageWarnings(tariff) {
  const doc = tariff.document;
  const out = [];
  const warn = (path, message) => out.push({ path, message });
  const products = doc.products ?? {};

  for (const [id, p] of Object.entries(products)) {
    // 1. visual of a known profile (the effective definition includes the visual of the blocks)
    const profile = typeof p.profile === 'string' ? p.profile : null;
    if (profile && Object.hasOwn(PROFILE_TYPES, profile)) {
      let def = null;
      try { def = effectiveDefinition(tariff, id); } catch { /* an invalid package: the validator reports it */ }
      const type = def?.visual?.type;
      const prefix = PROFILE_TYPES[profile];
      if (def && typeof type !== 'string') warn(`products.${id}`, `profile '${profile}' but no visual.type: write a visual with "type": "${prefix}/..." and the members of profiles/${profile}.md`);
      else if (typeof type === 'string' && type !== prefix && !type.startsWith(`${prefix}/`)) warn(`products.${id}.visual.type`, `'${type}' does not start with '${prefix}', the type path of profile '${profile}'`);
    }
    // 2. eco lines, and things that look like one
    for (const [i, l] of (p.lines ?? []).entries()) {
      if (l?.kind === 'eco' && typeof l.scheme !== 'string') warn(`products.${id}.lines[${i}]`, 'an eco line needs a "scheme" (capital letters, digits, hyphens: FR-REP-PMCB, FR-DEEE; see profiles/vocabulary.json)');
      if (l?.kind !== 'eco' && ECO_WORDS.test(norm([l?.id ?? '', ...textsOf(l?.label)].join(' ')))) warn(`products.${id}.lines[${i}]`, `looks like an eco-contribution but its kind is '${l?.kind ?? 'option'}': write kind "eco" with its "scheme" (it then stays out of the total)`);
    }
    for (const [i, q] of (p.properties ?? []).entries()) {
      const says = (o) => ECO_WORDS.test(norm([o?.id ?? '', ...textsOf(o?.label)].join(' ')));
      if (says(q) && q.price !== undefined) warn(`products.${id}.properties[${i}]`, 'a priced property that looks like an eco-contribution: it should be a line of kind "eco" with its "scheme", not part of the price');
      // 3. an option that is also a product of the tariff
      for (const [what, o, path] of [['property', q, `products.${id}.properties[${i}]`], ...(q.values ?? []).map((v, j) => ['value', v, `products.${id}.properties[${i}].values[${j}]`])]) {
        for (const [pid, other] of Object.entries(products)) {
          if (pid === id) continue;
          const same = norm(o?.id ?? '') === norm(pid) || textsOf(o?.label).some((t) => textsOf(other.label).some((u) => norm(t) === norm(u)));
          if (same && norm(o?.id ?? '') !== '') warn(path, `this ${what} has the id or label of the product '${pid}': a product sold as an option is probably a component of '${id}' (skills/convert-tariff/modeling.md)`);
        }
      }
    }
  }
  // 3b. performances and certifications (sections 4.5, 4.6): a unit where the id says there is one, and characteristics that are
  // written as an option or a text while the tariff states none
  const anyCert = (doc.supplier?.certifications?.length ?? 0) > 0 || JSON.stringify(doc.ranges ?? []).includes('"certifications"');
  for (const [scope, holder] of [...Object.entries(products).map(([k, v]) => [`products.${k}`, v]), ...Object.entries(doc.blocks ?? {}).map(([k, v]) => [`blocks.${k}`, v])]) {
    for (const [pid, x] of Object.entries(isObj(holder?.performances) ? holder.performances : {})) {
      if (isObj(x) && PERF_WITH_UNIT.has(pid) && x.unit === undefined && x.unitText === undefined) warn(`${scope}.performances.${pid}`, `performance '${pid}' has no unit: write 'unit' (a UN/ECE code you are sure of) or 'unitText' as printed (W/(m²·K), dB)`);
    }
  }
  for (const [id, p] of Object.entries(products)) {
    let def = null;
    try { def = effectiveDefinition(tariff, id); } catch { /* an invalid package: the validator reports it */ }
    if (!def) continue;
    const hasPerf = def.performances.size > 0;
    const hasCert = def.certifications.size > 0 || anyCert;
    const saying = (re) => {
      for (const [i, q] of def.properties.entries()) {
        for (const [o, path] of [[q, `properties[${i}]`], ...(Array.isArray(q?.values) ? q.values : []).map((v, j) => [v, `properties[${i}].values[${j}]`])]) {
          if (re.test(norm([o?.id ?? '', ...textsOf(o?.label)].join(' ')))) return `products.${id}.${path}`;
        }
      }
      for (const [i, l] of def.lines.entries()) if (re.test(norm([l?.id ?? '', ...textsOf(l?.label)].join(' ')))) return `products.${id}.lines[${i}]`;
      return null;
    };
    const perfAt = hasPerf ? null : saying(PERF_WORDS);
    if (perfAt) warn(perfAt, `this looks like a characteristic of the product (a thermal, acoustic or burglar value, a class) but the product states no 'performances': if the paper states the value, write it as a performance (specification section 4.5), keeping the option only for the price`);
    const certAt = hasCert ? null : saying(CERT_WORDS);
    if (certAt) warn(certAt, `this names a mark or a certificate but no 'certifications' is written on the product, its range or the supplier: if the paper states it, write it as a certification (specification section 4.6)`);
  }
  // 4. measures: weight is in kilograms (the block measures too)
  for (const [scope, holder] of [...Object.entries(products).map(([k, v]) => [`products.${k}`, v]), ...Object.entries(doc.blocks ?? {}).map(([k, v]) => [`blocks.${k}`, v])]) {
    const w = holder?.measures?.weight;
    if (isObj(w) && w.unit !== 'KGM') warn(`${scope}.measures.weight.unit`, `the weight is in kilograms: unit "KGM", not "${w.unit}"`);
  }
  // 6. translations: machine catalogues, and a language that lacks texts (its keys fall back to the default language)
  const head = doc.tariff ?? {};
  for (const f of tariff.translationFiles ?? []) {
    if (f.doc?.review === 'machine') warn(`tariff.translations.${f.tag}`, `the catalogue '${f.path}' is a machine translation ("review": "machine"): a person must check it before it is used; list it in the report`);
    // a catalogue is meant to be partial when a parent of its tag (fr for fr-BE) is the default language or has a catalogue itself
    const parents = [];
    for (let t = truncateTag(f.tag); t; t = truncateTag(t)) parents.push(t);
    const partial = parents.some((t) => t === head.defaultLanguage || (tariff.translationFiles ?? []).some((g) => g.tag === t));
    if (!partial && f.tag !== head.defaultLanguage && f.doc?.messages) {
      const cov = coverage(tariff, f.tag);
      if (cov.missing.length) warn(`tariff.translations.${f.tag}`, `${cov.missing.length} of ${cov.total} texts have no text in '${f.tag}' and fall back to '${head.defaultLanguage}' (first: ${cov.missing.slice(0, 3).map((m) => m.key).join(', ')}): translate them, or say in the report that they are left out (oqf i18n missing <package> --locale ${f.tag})`);
    }
  }
  // 5. a variant that repeats the default
  const walk = (x, path) => {
    if (Array.isArray(x)) return x.forEach((e, i) => walk(e, `${path}[${i}]`));
    if (!isObj(x)) return;
    if (isObj(x.description) && typeof x.description.default === 'string') {
      for (const [v, t] of Object.entries(x.description)) if (v !== 'default' && typeof t === 'string' && t === x.description.default) warn(`${path}.description.${v}`, `the variant '${v}' repeats 'default' word for word: remove it (a variant exists only when the source has such a text)`);
    }
    for (const [k, v] of Object.entries(x)) if (k !== 'x-source') walk(v, path ? `${path}.${k}` : k);
  };
  walk(doc, '');
  return out;
}

function main(argv) {
  const strict = argv.includes('--strict');
  const asJson = argv.includes('--json');
  const rest = argv.filter((a) => !a.startsWith('--'));
  if (rest.length !== 1) { console.error('usage: node check_package.mjs <package directory | tariff.json> [--strict] [--json]'); return 2; }
  const target = rest[0];
  if (!existsSync(target)) { console.error(`check_package: ${target} not found`); return 2; }
  let tariff;
  try { tariff = loadTariff(statSync(target).isDirectory() ? join(target, 'tariff.json') : target); } catch (e) { console.error(`check_package: cannot read the package: ${e.message}`); return 2; }
  const warnings = packageWarnings(tariff);
  if (asJson) console.log(JSON.stringify({ warnings }, null, 2));
  else {
    for (const w of warnings) console.log(`warning: ${w.path}: ${w.message}`);
    console.log(`check_package: OK, ${warnings.length} warning(s)`);
  }
  return strict && warnings.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
