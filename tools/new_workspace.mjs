#!/usr/bin/env node
// new_workspace.mjs - create an empty conversion workspace and its conversion.json.
//
// usage: node new_workspace.mjs <directory> --id <tariff id> --label <text> --supplier <name> --language <tag> [--reader <path>]
//
// Creates <directory>/{sources,paper,package,report}/ and <directory>/conversion.json (to be completed: sources, goals).
// Refuses to touch a directory that already has a conversion.json.
// --reader: the reference reader directory (the one that holds bin/oqf.js). Default: the one of this repository,
// written relative to the workspace.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opts = {};
let dir;
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) opts[argv[i].slice(2)] = argv[++i];
  else if (dir === undefined) dir = argv[i];
  else dir = null;
}
const usage = () => {
  console.error('usage: node new_workspace.mjs <directory> --id <tariff id> --label <text> --supplier <name> --language <tag> [--reader <path>]');
  process.exit(2);
};
if (!dir) usage();
for (const k of ['id', 'label', 'supplier', 'language']) if (typeof opts[k] !== 'string' || opts[k] === '') { console.error(`new_workspace: --${k} is required`); usage(); }
if (!/^[a-z][a-z0-9_]{0,63}$/.test(opts.id)) { console.error('new_workspace: --id is a lower-case identifier (letters, digits, underscore; starts with a letter)'); process.exit(2); }
if (!/^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$/.test(opts.language)) { console.error('new_workspace: --language is a language tag in the form of the specification (section 2.7): lower-case language, upper-case country, a hyphen: fr, nl-BE, en-GB'); process.exit(2); }
const target = resolve(dir);
if (existsSync(join(target, 'conversion.json'))) { console.error(`new_workspace: ${target} already has a conversion.json`); process.exit(2); }
for (const d of ['sources', 'paper', 'package', 'report']) mkdirSync(join(target, d), { recursive: true });
const reader = opts.reader ?? relative(target, resolve(here, '..', '..', 'tools', 'reader'));
const conversion = {
  oqfConversion: '0.1',
  id: opts.id,
  label: opts.label,
  supplier: opts.supplier,
  language: opts.language,
  sources: { paper: [], sheets: [], examples: [] },
  reader,
  tolerance: 0,
  goals: { components: true, semantics: true, simpleLabels: true },
  limits: { rounds: 5 },
};
writeFileSync(join(target, 'conversion.json'), JSON.stringify(conversion, null, 2) + '\n');
console.log(`workspace created: ${target}`);
console.log('  conversion.json  (add the sources: paper, sheets, examples, and sources.computer when a converter exists)');
console.log('  sources/ paper/ package/ report/');
