// Checks the tools of the kit on the example workspace and on wrong inputs. No dependency.
// Run: node selftest.mjs
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const tools = join(here, 'tools');
const example = join(here, 'example-workspace');
const oqf = join(here, '..', 'tools', 'reader', 'bin', 'oqf.js');

let failures = 0;
const ok = (label, cond, extra = '') => {
  if (cond) console.log(`  ok   ${label}`);
  else { failures++; console.log(`  FAIL ${label}${extra ? `: ${extra}` : ''}`); }
};
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', ...opts });
const node = (...a) => run(process.execPath, a);
const py = (...a) => run('python3', ['-I', ...a]);
const tmp = () => mkdtempSync(join(tmpdir(), 'oqf-kit-'));
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const verdictOf = (pkg) => JSON.parse(node(oqf, 'verdict', pkg, '--json').stdout);

console.log('check_conversion.mjs');
{
  const r = node(join(tools, 'check_conversion.mjs'), example);
  ok('the example workspace is accepted', r.status === 0 && /check_conversion: OK/.test(r.stdout), r.stdout);
  const ws = tmp();
  const conv = readJson(join(example, 'conversion.json'));
  conv.id = 'Not An Id';
  writeFileSync(join(ws, 'conversion.json'), JSON.stringify(conv));
  const bad = node(join(tools, 'check_conversion.mjs'), ws);
  ok('a wrong conversion.json is refused (exit 1, FAILED line)', bad.status === 1 && /check_conversion: FAILED/.test(bad.stdout));
  const none = node(join(tools, 'check_conversion.mjs'), tmp());
  ok('a folder without conversion.json is refused', none.status === 1);
  ok('wrong usage is exit 2', node(join(tools, 'check_conversion.mjs')).status === 2);
  const miss = tmp();
  const c2 = readJson(join(example, 'conversion.json'));
  c2.sources.examples = [{ file: 'sources/nothing.md', subject: 'missing' }];
  c2.sources.paper = [{ file: 'sources/nothing.pdf', subject: 'missing' }];
  writeFileSync(join(miss, 'conversion.json'), JSON.stringify(c2));
  const m = node(join(tools, 'check_conversion.mjs'), miss);
  ok('missing sources are named', m.status === 1 && /nothing\.pdf/.test(m.stdout) && /nothing\.md/.test(m.stdout), m.stdout);
}

console.log('new_workspace.mjs');
{
  const dir = join(tmp(), 'w');
  const r = node(join(tools, 'new_workspace.mjs'), dir, '--id', 'demo_tariff', '--label', 'Demo', '--supplier', 'Demo (fictitious)', '--language', 'en');
  ok('creates the workspace', r.status === 0 && existsSync(join(dir, 'package')) && existsSync(join(dir, 'report')) && existsSync(join(dir, 'paper')) && existsSync(join(dir, 'sources')), r.stderr);
  const conv = readJson(join(dir, 'conversion.json'));
  ok('conversion.json has the given identity and a reader path', conv.id === 'demo_tariff' && conv.language === 'en' && typeof conv.reader === 'string');
  ok('refuses to overwrite', node(join(tools, 'new_workspace.mjs'), dir, '--id', 'x', '--label', 'x', '--supplier', 'x', '--language', 'en').status === 2);
  ok('refuses a bad id', node(join(tools, 'new_workspace.mjs'), join(tmp(), 'w2'), '--id', 'Bad Id', '--label', 'x', '--supplier', 'x', '--language', 'en').status === 2);
}

console.log('check_markdown_numbers.py');
{
  const md = join(example, 'paper', 'ostrel-gates.md');
  const pages = join(example, 'paper', 'ostrel-gates');
  const r = py(join(tools, 'check_markdown_numbers.py'), md, pages, '--min-coverage', '100');
  ok('the example transcription: 0 unknown, full coverage', r.status === 0 && /OK, no unknown number/.test(r.stdout), r.stdout + r.stderr);
  const dir = tmp();
  const wrong = readFileSync(md, 'utf8').replace('1 960,00', '1 690,00');
  writeFileSync(join(dir, 'wrong.md'), wrong);
  const w = py(join(tools, 'check_markdown_numbers.py'), join(dir, 'wrong.md'), pages);
  ok('a mistyped number is unknown (exit 1)', w.status === 1 && /unknown: 1690,00/.test(w.stdout), w.stdout);
  writeFileSync(join(dir, 'forms.md'), '<!-- page 2 -->\n| 1480,00 | 1.790,00 | 2140 |\n');
  const f = py(join(tools, 'check_markdown_numbers.py'), join(dir, 'forms.md'), pages);
  ok('1 480,00 / 1.790,00 / 2140,00 spellings are the same number', f.status === 1 && /unknown: 2140\b/.test(f.stdout) && !/unknown:.*1480/.test(f.stdout) && !/unknown:.*1790/.test(f.stdout), f.stdout);
  const cov = py(join(tools, 'check_markdown_numbers.py'), join(dir, 'forms.md'), pages, '--min-coverage', '100');
  ok('low coverage fails with --min-coverage', cov.status === 1 && /coverage below 100%/.test(cov.stdout));
  writeFileSync(join(dir, 'nomarker.md'), 'no marker');
  ok('a Markdown without page marker is a usage error (2)', py(join(tools, 'check_markdown_numbers.py'), join(dir, 'nomarker.md'), pages).status === 2);
}

console.log('paper_to_text.py');
{
  const hasTool = run('pdftotext', ['-v']).error === undefined;
  if (!hasTool) {
    const r = py(join(tools, 'paper_to_text.py'), join(tools, 'paper_to_text.py'), tmp());
    ok('without pdftotext the tool says what is missing (exit 2)', r.status === 2 && /pdftotext/.test(r.stderr));
    console.log('  skip real PDF extraction (pdftotext not installed)');
  } else {
    // a two-page PDF written by hand
    const pages = [['Table 1 234,50   2 000'], ['Page two 900']];
    const objs = [];
    const add = (b) => objs.push(b);
    add(''); add(''); add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');
    const kids = [];
    for (const lines of pages) {
      const stream = 'BT /F1 10 Tf ' + lines.map((t, i) => `1 0 0 1 50 ${700 - 20 * i} Tm (${t}) Tj`).join(' ') + ' ET';
      add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${objs.length} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
      kids.push(objs.length);
    }
    objs[0] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
    let out = '%PDF-1.4\n';
    const offsets = [];
    objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const dir = tmp();
    writeFileSync(join(dir, 't.pdf'), out, 'latin1');
    const r = py(join(tools, 'paper_to_text.py'), join(dir, 't.pdf'), join(dir, 'out'));
    ok('writes one text file per page', r.status === 0 && existsSync(join(dir, 'out', 'page-001.txt')) && existsSync(join(dir, 'out', 'page-002.txt')), r.stdout + r.stderr);
    ok('the text is there, layout kept', /Table 1 234,50\s+2 000/.test(readFileSync(join(dir, 'out', 'page-001.txt'), 'utf8')));
    const one = py(join(tools, 'paper_to_text.py'), join(dir, 't.pdf'), join(dir, 'out2'), '--pages', '2');
    ok('--pages 2 writes page 2 only', one.status === 0 && existsSync(join(dir, 'out2', 'page-002.txt')) && !existsSync(join(dir, 'out2', 'page-001.txt')));
    ok('a page beyond the end is reported (exit 1)', py(join(tools, 'paper_to_text.py'), join(dir, 't.pdf'), join(dir, 'out3'), '--pages', '5').status === 1);
  }
  ok('a missing PDF is exit 2', py(join(tools, 'paper_to_text.py'), join(tmp(), 'none.pdf'), tmp()).status === 2);
}

console.log('apply_correspondence.mjs');
{
  const fresh = () => { const d = join(tmp(), 'package'); cpSync(join(example, 'package'), d, { recursive: true }); return d; };
  const apply = (pkg, corr, ...more) => {
    const f = join(tmp(), 'corr.json');
    writeFileSync(f, JSON.stringify(corr));
    return node(join(tools, 'apply_correspondence.mjs'), pkg, f, ...more);
  };
  const base = verdictOf(join(example, 'package'));
  ok('the example package is a success', base.verdict === 'success' && base.cases.passed === 6);

  let pkg = fresh();
  let r = apply(pkg, { products: { gate_swing: { label: { technical: 'Swing gate BT2', simple: 'Gate that pivots' }, properties: { width: { semantic: 'dimension.width' } } } } });
  const v = verdictOf(pkg);
  ok('a valid correspondence is applied, the manifest is updated, the verdict is unchanged', r.status === 0 && v.verdict === 'success' && v.cases.passed === 6, r.stdout + r.stderr);
  ok('the new label is written in the default language', readJson(join(pkg, 'tariff.json')).products.gate_swing.label.en.simple === 'Gate that pivots');

  const refuse = (label, corr, pattern) => {
    const p = fresh();
    const before = readFileSync(join(p, 'tariff.json'), 'utf8');
    const res = apply(p, corr);
    ok(label, res.status === 1 && pattern.test(res.stderr) && readFileSync(join(p, 'tariff.json'), 'utf8') === before, res.stderr);
  };
  refuse('a price in the correspondence is refused', { products: { gate_swing: { properties: { color: { price: '1.00' } } } } }, /price.*not allowed/);
  refuse('a rule in the correspondence is refused', { products: { motor_kit: { rules: [] } } }, /rules.*not allowed/);
  refuse('a table in the correspondence is refused', { tables: {} }, /tables.*not allowed/);
  refuse('a value price in the correspondence is refused', { products: { motor_kit: { properties: { model: { values: { m1: { price: '1' } } } } } } }, /price.*not allowed/);
  refuse('a semantic code outside the vocabulary is refused', { products: { gate_swing: { properties: { width: { semantic: 'dimension.nonsense' } } } } }, /not in the vocabulary/);
  refuse('a value code used for a property is refused', { products: { gate_swing: { properties: { width: { semantic: 'operation.motor.radio' } } } } }, /value code, not a property code/);
  refuse('an unknown product is refused', { products: { nothing: { label: 'x' } } }, /no such product/);
  refuse('an unknown property is refused', { products: { gate_swing: { properties: { nothing: { label: 'x' } } } } }, /no such property/);
  refuse('an empty label is refused', { products: { gate_swing: { label: { technical: '' } } } }, /non-empty/);
  const dry = fresh();
  const before = readFileSync(join(dry, 'tariff.json'), 'utf8');
  const d = apply(dry, { products: { gate_swing: { label: 'Autre' } } }, '--dry-run');
  ok('--dry-run writes nothing', d.status === 0 && readFileSync(join(dry, 'tariff.json'), 'utf8') === before);
  ok('wrong usage is exit 2', node(join(tools, 'apply_correspondence.mjs')).status === 2);
}

console.log('check_sources.mjs');
{
  const pkg = join(example, 'package');
  const md = join(example, 'paper', 'ostrel-gates.md');
  const r = node(join(tools, 'check_sources.mjs'), pkg, md);
  ok('every sourced number of the example package is on its page (exit 0)', r.status === 0 && /check_sources: OK/.test(r.stdout) && /[1-9]\d* sourced number/.test(r.stdout), r.stdout);
  const j = JSON.parse(node(join(tools, 'check_sources.mjs'), pkg, md, '--json').stdout);
  ok('--json gives the counts', j.ok === true && j.checked >= 40 && Array.isArray(j.unsourced) && Array.isArray(j.notFound));
  // a price that the paper does not have: exit 1, the number and its place are named
  const dir = tmp();
  const doc = readJson(join(pkg, 'tariff.json'));
  const text = JSON.stringify(doc);
  writeFileSync(join(dir, 'tariff.json'), text.replace('"180.00"', '"181.00"').replace(/: 180\b/, ': 181'));
  const bad = node(join(tools, 'check_sources.mjs'), join(dir, 'tariff.json'), md);
  ok('a number that is not on the cited page is refused (exit 1)', bad.status === 1 && /NOT FOUND .*181/.test(bad.stdout) && /check_sources: FAILED/.test(bad.stdout), bad.stdout);
  // a number is looked for on the cited pages only
  writeFileSync(join(dir, 'paper.md'), '<!-- page 1 -->\n1 960,00\n<!-- page 2 -->\n180,00 210,00\n');
  const small = { a: { 'x-source': 'catalogue, p. 1: price', price: '1960.00', other: { 'x-source': 'catalogue, page 2', price: 180, wrong: '220.00' } }, free: '75.50', tiny: 3, nested: [{ 'x-source': 'pp. 1-2', rate: '1960.00' }] };
  writeFileSync(join(dir, 'small.json'), JSON.stringify(small));
  const s = JSON.parse(node(join(tools, 'check_sources.mjs'), join(dir, 'small.json'), join(dir, 'paper.md'), '--json').stdout);
  ok('the page cited is the page searched; 1960.00 matches 1960,00; 3 is not checked', s.notFound.map((x) => x.path).join() === 'a.other.wrong' && s.checked === 4, JSON.stringify(s));
  ok('a number with no x-source above it is listed, not refused', s.unsourced.some((x) => x.path === 'free' && x.value === '75.50') && !s.unsourced.some((x) => x.path === 'tiny'));
  writeFileSync(join(dir, 'nopage.json'), JSON.stringify({ 'x-source': 'the catalogue', price: '1960.00' }));
  const np = node(join(tools, 'check_sources.mjs'), join(dir, 'nopage.json'), join(dir, 'paper.md'));
  ok('an x-source that cites no page is listed, not refused', np.status === 0 && /no page .*x-source cites no page/.test(np.stdout), np.stdout);
  ok('a paper without page markers is a usage error (2)', (writeFileSync(join(dir, 'nomarker.md'), 'text'), node(join(tools, 'check_sources.mjs'), pkg, join(dir, 'nomarker.md')).status === 2));
  ok('wrong usage is exit 2', node(join(tools, 'check_sources.mjs'), pkg).status === 2);
}

console.log('questions.mjs');
{
  const q = join(tools, 'questions.mjs');
  const ws = tmp();
  const last = (r) => r.stdout.trim().split('\n').at(-1);
  ok('a workspace without questions has none', last(node(q, ws, 'list')) === 'questions: 0 open, 0 answered');
  const a = node(q, ws, 'add', 'default-colour', 'Which colour is the default?', '--about', 'colour', '--option', 'Black', '--option', 'Grey', '--recommended', '1', '--evidence', 'p. 2');
  ok('add records an open question in report/questions.json', a.status === 0 && /^open: default-colour/m.test(a.stdout) && readJson(join(ws, 'report', 'questions.json')).questions[0].status === 'open', a.stdout + a.stderr);
  node(q, ws, 'add', 'default-colour', 'Which colour is the default one?', '--option', 'Black', '--option', 'Grey');
  ok('add on the same id updates the wording, it does not add a second question', readJson(join(ws, 'report', 'questions.json')).questions.length === 1);
  const l = node(q, ws, 'list');
  ok('list prints the question, its options and the count', /default-colour/.test(l.stdout) && /1\) Black/.test(l.stdout) && last(l) === 'questions: 1 open, 0 answered', l.stdout);
  const w = node(q, ws, 'answer', 'default-colour', '2');
  ok('the number of an option answers with that option', w.status === 0 && /answered: default-colour: Grey/.test(w.stdout) && last(w) === 'questions: 0 open, 1 answered', w.stdout);
  const again = node(q, ws, 'add', 'default-colour', 'Which colour is the default?', '--option', 'Black', '--option', 'Grey');
  ok('a question already answered is not asked again: add prints the answer', /^already answered \(\d{4}-\d\d-\d\d\): Grey/m.test(again.stdout) && last(again) === 'questions: 0 open, 1 answered', again.stdout);
  node(q, ws, 'add', 'free', 'Anything else?');
  node(q, ws, 'answer', 'free', 'No,', 'nothing');
  ok('a free answer is kept as given', readJson(join(ws, 'report', 'questions.json')).questions[1].answer === 'No, nothing');
  ok('list --open --json gives the open questions only', JSON.parse(node(q, ws, 'list', '--open', '--json').stdout).questions.length === 0);
  ok('an unknown id is exit 1', node(q, ws, 'answer', 'nothing', 'x').status === 1);
  ok('a bad id is refused (exit 2)', node(q, ws, 'add', 'Bad Id', 'x').status === 2);
  ok('a recommended option that does not exist is refused (exit 2)', node(q, ws, 'add', 'x', 'y', '--option', 'a', '--recommended', '3').status === 2);
  ok('wrong usage is exit 2', node(q).status === 2 && node(q, ws, 'answer', 'free').status === 2);
  const broken = tmp();
  writeFileSync(join(broken, 'questions.json'), '{"questions":[{"id":"a","question":"b","status":"maybe"}]}');
  ok('a wrong questions file is refused (exit 2)', node(q, join(broken, 'questions.json'), 'list').status === 2);
  ok('the example workspace has six open questions', last(node(q, example, 'list')) === 'questions: 6 open, 0 answered');
}

console.log('reconcile_numbers.mjs');
{
  const rec = join(tools, 'reconcile_numbers.mjs');
  const pkg = join(example, 'package');
  const md = join(example, 'paper', 'ostrel-gates.md');
  const last = (r) => r.stdout.trim().split('\n').at(-1);
  const r = node(rec, pkg, md);
  ok('the example package and its paper have the same prices, and nothing to ask', r.status === 0 && last(r) === 'reconcile_numbers: 25 of 25 prices of the package are in the paper (ratio 1); 0 question(s)', last(r));
  ok('each table is found on its page', /table slide_base \| 9 \| 9 \(100\.0 %\) \| ostrel-gates\.md p\. 2 \|/.test(r.stdout) && /table swing_base \| 9 \| 9 \(100\.0 %\) \| ostrel-gates\.md p\. 3 \|/.test(r.stdout));
  ok('the report kept in the example is the one the tool writes', readFileSync(join(example, 'report', 'RECONCILIATION.md'), 'utf8') === r.stdout.split('\nreconcile_numbers:')[0]);

  // a computer tariff of a later date: every price times 1.04; one table the paper does not have; one cell changed
  const ws = tmp();
  const doc = readJson(join(pkg, 'tariff.json'));
  const up = (x) => (typeof x === 'number' ? Math.round(x * 104) / 100 : (Math.round(Number(x) * 104) / 100).toFixed(2));
  for (const t of Object.values(doc.tables)) t.values = t.values.map((row) => row.map(up));
  doc.tables.slide_base.values[1][1] = typeof doc.tables.slide_base.values[1][1] === 'number' ? 2040 : '2040.00';
  doc.tables.extra = { ...doc.tables.slide_base, values: [[111.11, 222.22, 333.33], [444.44, 555.55, 666.66], [777.77, 888.88, 999.99]] };
  writeFileSync(join(ws, 'later.json'), JSON.stringify(doc));
  const s = node(rec, join(ws, 'later.json'), md, '--questions', ws, '--report', join(ws, 'r.md'));
  const j = JSON.parse(node(rec, join(ws, 'later.json'), md, '--json').stdout);
  ok('a general price change is found alone: ratio 1.04', s.status === 0 && j.ratio === 1.04 && j.confident === true, last(s));
  const part = (name) => j.parts.find((p) => p.group === name);
  ok('the tables are still found on their pages through the ratio', part('table swing_base').found === 9 && part('table swing_base').page === 'ostrel-gates.md p. 3' && part('table slide_base').found === 8);
  ok('the cell that does not follow the ratio is named', part('table slide_base').missing.length === 1 && part('table slide_base').missing[0].value === 2040);
  const asked = readJson(join(ws, 'report', 'questions.json')).questions;
  ok('what cannot be decided becomes questions: the ratio, the absent table, the cell', ['numbers.ratio', 'numbers.absent', 'numbers.partial'].every((id) => asked.some((x) => x.id === id && x.status === 'open' && x.from === 'reconcile_numbers')), asked.map((x) => x.id).join());
  ok('--report writes the report', /Ratio package \/ paper: 1\.04/.test(readFileSync(join(ws, 'r.md'), 'utf8')));
  node(join(tools, 'questions.mjs'), ws, 'answer', 'numbers.ratio', '1');
  node(rec, join(ws, 'later.json'), md, '--questions', ws);
  const after = readJson(join(ws, 'report', 'questions.json')).questions.find((x) => x.id === 'numbers.ratio');
  ok('an answer survives the next run', after.status === 'answered' && /^Those of the package/.test(after.answer));
  // run again on the package that agrees: the open questions of the tool go away, the answered one stays
  node(rec, pkg, md, '--questions', ws);
  const left = readJson(join(ws, 'report', 'questions.json')).questions.map((x) => x.id);
  ok('questions that are no longer raised are removed, except the answered ones', left.join() === 'numbers.ratio', left.join());
  ok('--ratio forces the ratio', JSON.parse(node(rec, join(ws, 'later.json'), md, '--ratio', '1', '--json').stdout).ratio === 1);

  // prices that have nothing to do with the paper
  const other = readJson(join(pkg, 'tariff.json'));
  let n = 0;
  for (const t of Object.values(other.tables)) t.values = t.values.map((row) => row.map(() => 12345.67 + 311.13 * n++));
  writeFileSync(join(ws, 'other.json'), JSON.stringify(other));
  const o = JSON.parse(node(rec, join(ws, 'other.json'), md, '--json').stdout);
  ok('a package that is not the tariff of the paper is said so', o.confident === false && o.questions.length === 1 && o.questions[0].id === 'numbers.no-match', JSON.stringify(o.questions.map((x) => x.id)));

  writeFileSync(join(ws, 'nomarker.md'), 'no marker');
  ok('a paper without page marker is a usage error (2)', node(rec, pkg, join(ws, 'nomarker.md')).status === 2);
  ok('wrong usage is exit 2', node(rec, pkg).status === 2 && node(rec, pkg, md, '--ratio', 'big').status === 2);
}

console.log('check_package.mjs');
{
  const cp = join(tools, 'check_package.mjs');
  const clean = node(cp, join(example, 'package'));
  ok('the example package has no warning', clean.status === 0 && /check_package: OK, 0 warning/.test(clean.stdout), clean.stdout);
  // a wrong package, built from a copy of the example: every kind of warning once
  const ws = tmp();
  cpSync(join(example, 'package'), join(ws, 'package'), { recursive: true });
  const doc = readJson(join(ws, 'package', 'tariff.json'));
  const slide = doc.products.gate_slide;
  delete slide.visual; // a product of a known profile without visual
  doc.products.gate_swing.visual.type = 'window/casement'; // the type of another profile
  slide.lines.push({ id: 'ecotax', kind: 'fee', label: 'Eco-contribution', price: '1.00' }); // looks like an eco line
  slide.lines.push({ id: 'eco_nos', kind: 'eco', label: 'Eco, no scheme', price: '1.00' }); // eco line without scheme
  slide.description = { default: 'Same text.', simple: 'Same text.', factory: false }; // a variant that repeats default
  slide.measures = { weight: { unit: 'LBR', value: '10' } }; // weight not in kilograms
  slide.properties.push({ id: 'motor_kit', type: 'boolean', label: 'Motor kit', price: '10.00' }); // an option that is a product
  slide.properties.push({ id: 'burglar_pack', type: 'boolean', label: 'Burglar resistance RC2', price: '90.00' }); // a characteristic written as an option only
  slide.properties.push({ id: 'label_ce', type: 'boolean', label: 'CE marking' }); // a mark written as an option only
  doc.products.gate_swing.performances = { uw: { value: '1.4' }, note: { value: "'x'" } }; // a performance with a unit by its id, written without one
  writeFileSync(join(ws, 'package', 'tariff.json'), JSON.stringify(doc));
  const w = node(cp, join(ws, 'package'), '--json');
  const msgs = JSON.parse(w.stdout).warnings.map((x) => `${x.path}: ${x.message}`).join('\n');
  ok('a profile without visual.type is reported', /products\.gate_slide: profile 'gate' but no visual\.type/.test(msgs), msgs);
  ok('a visual.type of another profile is reported', /gate_swing\.visual\.type: 'window\/casement' does not start with 'gate'/.test(msgs), msgs);
  ok('an eco-looking fee is reported', /lines\[\d+\]: looks like an eco-contribution/.test(msgs), msgs);
  ok('an eco line without scheme is reported', /an eco line needs a "scheme"/.test(msgs), msgs);
  ok('a variant that repeats default is reported', /description\.simple: the variant 'simple' repeats/.test(msgs) && !/description\.factory/.test(msgs), msgs);
  ok('a weight not in KGM is reported', /measures\.weight\.unit: the weight is in kilograms/.test(msgs), msgs);
  ok('an option with the id of a product is reported', /properties\[\d+\]: this property has the id or label of the product 'motor_kit'/.test(msgs), msgs);
  ok('a characteristic written only as an option is reported', /properties\[\d+\]: this looks like a characteristic of the product .* no 'performances'/.test(msgs), msgs);
  ok('a mark written only as an option is reported', /properties\[\d+\]: this names a mark or a certificate but no 'certifications'/.test(msgs), msgs);
  ok('a performance without unit is reported, a free id is not', /gate_swing\.performances\.uw: performance 'uw' has no unit/.test(msgs) && !/performances\.note/.test(msgs), msgs);
  // translations: a machine catalogue and a language that lacks texts are reported; a partial regional catalogue is not
  const ws2 = tmp();
  cpSync(join(example, 'package'), join(ws2, 'package'), { recursive: true });
  const d2 = readJson(join(ws2, 'package', 'tariff.json'));
  d2.tariff.languages = [d2.tariff.defaultLanguage, 'nl-BE', 'fr', 'fr-BE'];
  d2.tariff.translations = { 'nl-BE': 'translations/nl-BE.json', fr: 'translations/fr.json', 'fr-BE': 'translations/fr-BE.json' };
  const firstProduct = Object.keys(d2.products)[0];
  mkdirSync(join(ws2, 'package', 'translations'), { recursive: true });
  writeFileSync(join(ws2, 'package', 'tariff.json'), JSON.stringify(d2));
  writeFileSync(join(ws2, 'package', 'translations', 'nl-BE.json'), JSON.stringify({ oqf: '0.1', language: 'nl-BE', review: 'machine', messages: { [`products.${firstProduct}.label`]: 'Poort' } }));
  writeFileSync(join(ws2, 'package', 'translations', 'fr.json'), JSON.stringify({ oqf: '0.1', language: 'fr', messages: { [`products.${firstProduct}.label`]: 'Porte' } }));
  writeFileSync(join(ws2, 'package', 'translations', 'fr-BE.json'), JSON.stringify({ oqf: '0.1', language: 'fr-BE', messages: { [`products.${firstProduct}.label`]: 'Portail' } }));
  node(join(tools, '..', '..', 'tools', 'reader', 'scripts', 'make-manifest.js'), join(ws2, 'package'), d2.tariff.id, d2.tariff.version);
  const w2 = node(cp, join(ws2, 'package'), '--json');
  const m2 = JSON.parse(w2.stdout).warnings.map((x) => `${x.path}: ${x.message}`).join('\n');
  ok('a machine catalogue is reported', /translations\.nl-BE: the catalogue .* machine translation/.test(m2), m2);
  ok('a language that lacks texts is reported', /translations\.nl-BE: \d+ of \d+ texts have no text in 'nl-BE'/.test(m2), m2);
  ok('a partial regional catalogue (fr-BE over fr) is not reported, fr itself is', !/translations\.fr-BE: \d+ of/.test(m2) && /translations\.fr: \d+ of/.test(m2), m2);
  ok('--strict makes a warning an exit 1', node(cp, join(ws, 'package'), '--strict').status === 1 && node(cp, join(example, 'package'), '--strict').status === 0);
  ok('wrong usage is exit 2', node(cp).status === 2 && node(cp, join(ws, 'nothing')).status === 2);
}

console.log('oqf bench on the example workspace');
{
  const r = node(oqf, 'bench', join(example, 'package'), join(example, 'report', 'bench.csv'), '--tolerance', '0');
  ok('the bench of printed prices passes: BENCH: PASS (5 of 5)', r.status === 0 && r.stdout.trim().split('\n').at(-1) === 'BENCH: PASS (5 of 5)', r.stdout);
}

console.log('oqf verdict on the example workspace');
{
  const r = node(oqf, 'verdict', join(example, 'package'));
  const last = r.stdout.trim().split('\n').at(-1);
  ok('ends with VERDICT: SUCCESS', r.status === 0 && /^VERDICT: SUCCESS/.test(last), last);
  const saved = readJson(join(example, 'report', 'verdict.json'));
  ok('report/verdict.json agrees with a fresh verdict', saved.verdict === 'success' && saved.cases.passed === 6 && Array.isArray(saved.leftOut) && Array.isArray(saved.questions) && saved.rounds === 0);
}

console.log(failures ? `${failures} failure(s)` : 'all checks pass');
process.exit(failures ? 1 : 0);
