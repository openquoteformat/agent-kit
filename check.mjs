// Checks conversion.schema.json: strict compilation, the valid example, the workspace of the example, and wrong configurations.
// The hand-written checker used by the agent (tools/check_conversion.mjs) must give the same answer as the schema.
// Run: node check.mjs      (needs ajv v8: see OQF_AJV in schemas/0.1/check.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { structureProblems } from './tools/check_conversion.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let Ajv2020;
try {
  Ajv2020 = process.env.OQF_AJV
    ? require(path.join(process.env.OQF_AJV, 'dist', '2020.js'))
    : require('ajv/dist/2020.js');
} catch {
  console.error('ajv v8 not found: run `npm install ajv` here, or set OQF_AJV to the folder of an installed ajv package');
  process.exit(2);
}
const ajv = new Ajv2020({ strict: true, allowUnionTypes: true });
const schema = JSON.parse(fs.readFileSync(path.join(here, 'conversion.schema.json'), 'utf8'));
const validate = ajv.compile(schema);
const read = (p) => JSON.parse(fs.readFileSync(path.join(here, p), 'utf8'));

let failures = 0;
// the schema and the hand-written checker of tools/check_conversion.mjs must agree on every document
const check = (label, data, expectValid) => {
  const ok = validate(data);
  const hand = structureProblems(data).length === 0;
  if (hand !== ok) { failures++; console.log(`  FAIL ${label}: the schema says ${ok ? 'valid' : 'invalid'}, tools/check_conversion.mjs says ${hand ? 'valid' : 'invalid'}`); return; }
  if (ok === expectValid) console.log(`  ok   ${label}`);
  else { failures++; console.log(`  FAIL ${label}: expected ${expectValid ? 'valid' : 'invalid'}` + (ok ? '' : ` -> ${JSON.stringify(validate.errors[0])}`)); }
};
const copy = (x) => JSON.parse(JSON.stringify(x));
const good = read('conversion.example.json');

console.log('valid');
check('conversion.example.json', good, true);
check('example-workspace/conversion.json', read('example-workspace/conversion.json'), true);
{ const d = copy(good); delete d.sources.computer; delete d.limits; delete d.goals; delete d.tolerance; check('minimal: no converter, no goals, no limits', d, true); }

console.log('wrong');
const wrong = (label, mutate) => { const d = copy(good); mutate(d); check(label, d, false); };
wrong('missing id', (d) => { delete d.id; });
wrong('id with a capital letter', (d) => { d.id = 'Ostrel'; });
wrong('missing reader', (d) => { delete d.reader; });
wrong('missing sources', (d) => { delete d.sources; });
wrong('unknown member', (d) => { d.colour = 'blue'; });
wrong('unknown member in sources', (d) => { d.sources.web = []; });
wrong('bad language tag', (d) => { d.language = 'french please'; });
wrong('converter command is a string, not an argument list', (d) => { d.sources.computer.command = 'my-converter {input}'; });
wrong('converter command is empty', (d) => { d.sources.computer.command = []; });
wrong('converter command without an input', (d) => { delete d.sources.computer.input; });
wrong('converter without description', (d) => { delete d.sources.computer.description; });
wrong('paper without subject', (d) => { delete d.sources.paper[0].subject; });
wrong('bad page list', (d) => { d.sources.paper[0].pages = 'two to four'; });
wrong('negative tolerance', (d) => { d.tolerance = -1; });
wrong('rounds is zero', (d) => { d.limits.rounds = 0; });
wrong('rounds is a text', (d) => { d.limits.rounds = 'five'; });
wrong('goal is not a boolean', (d) => { d.goals.semantics = 'yes'; });
wrong('wrong version', (d) => { d.oqfConversion = '0.2'; });

console.log(failures ? `${failures} failure(s)` : 'all checks pass');
process.exit(failures ? 1 : 0);
