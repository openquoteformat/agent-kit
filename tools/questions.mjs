#!/usr/bin/env node
// questions.mjs - the hesitations of a conversion: what could not be decided alone, and what a person answered.
//
// usage: node questions.mjs <workspace | questions.json> list [--open] [--json]
//        node questions.mjs <workspace | questions.json> add <id> <question> [--about <text>] [--option <text>]...
//                                                        [--recommended <n>] [--evidence <text>]
//        node questions.mjs <workspace | questions.json> answer <id> <answer | number of an option>
//
// The file is <workspace>/report/questions.json:
//   { "questions": [ { "id", "question", "about"?, "options"?, "recommended"?, "evidence"?, "from"?,
//                      "status": "open" | "answered", "answer"?, "answered"? } ] }
// `id` names the hesitation and stays the same from one run to the next, so that an answer is asked once:
// `add` on an id that exists updates the wording and the evidence, keeps the answer, and prints it.
// `recommended` is the number (from 1) of the option the agent would take; `from` is the tool that raised the
// question, when a tool did; `answered` is the date of the answer.
// Last line: `questions: n open, m answered`. Exit 0; 1 an id that does not exist; 2 wrong usage or unreadable file.
// No dependency.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ID = /^[a-z0-9][a-z0-9._-]{0,79}$/;
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = (x) => typeof x === 'string' && x.trim() !== '';

/** The questions file of a workspace, or the file itself when a .json path is given. */
export function questionsFile(target) {
  return target.endsWith('.json') ? target : join(target, 'report', 'questions.json');
}

/** What is wrong in a questions document (empty when it is right). */
export function problemsOf(doc) {
  if (!isObj(doc) || !Array.isArray(doc.questions)) return ['must be an object with a "questions" array'];
  const out = [];
  const seen = new Set();
  doc.questions.forEach((q, i) => {
    const at = `questions[${i}]`;
    if (!isObj(q)) return out.push(`${at}: must be an object`);
    if (typeof q.id !== 'string' || !ID.test(q.id)) out.push(`${at}.id: lower-case letters, digits, dot, dash, underscore`);
    else if (seen.has(q.id)) out.push(`${at}.id: '${q.id}' is used twice`);
    else seen.add(q.id);
    if (!text(q.question)) out.push(`${at}.question: a non-empty text`);
    if (q.status !== 'open' && q.status !== 'answered') out.push(`${at}.status: "open" or "answered"`);
    if (q.status === 'answered' && !text(q.answer)) out.push(`${at}.answer: required when the question is answered`);
    if ('options' in q && !(Array.isArray(q.options) && q.options.every(text))) out.push(`${at}.options: an array of texts`);
    if ('recommended' in q && !(Number.isInteger(q.recommended) && q.recommended >= 1 && q.recommended <= (q.options?.length ?? 0))) out.push(`${at}.recommended: the number of an option, from 1`);
  });
  return out;
}

/** Read the questions of a file; a file that does not exist yet has none. Throws on a wrong file. */
export function readQuestions(file) {
  if (!existsSync(file)) return { questions: [] };
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const problems = problemsOf(doc);
  if (problems.length) throw new Error(`${file}: ${problems.join('; ')}`);
  return doc;
}

export function writeQuestions(file, doc) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
}

/**
 * Add a question, or update the wording of the one that has this id (its answer is kept).
 * @returns {object} the question as it now is
 */
export function upsertQuestion(doc, q) {
  const old = doc.questions.find((x) => x.id === q.id);
  const next = { ...q, status: old?.status ?? 'open', ...(old?.status === 'answered' ? { answer: old.answer, answered: old.answered } : {}) };
  if (old) doc.questions[doc.questions.indexOf(old)] = next;
  else doc.questions.push(next);
  return next;
}

/**
 * Replace the questions raised by one tool: those it raises now are added or updated, those it no longer raises
 * are removed when they are still open (an answered question is kept: it is part of the history of the tariff).
 */
export function mergeQuestions(doc, from, raised) {
  const ids = new Set(raised.map((q) => q.id));
  doc.questions = doc.questions.filter((q) => q.from !== from || ids.has(q.id) || q.status === 'answered');
  for (const q of raised) upsertQuestion(doc, { ...q, from });
  return doc;
}

const counts = (doc) => `questions: ${doc.questions.filter((q) => q.status === 'open').length} open, ${doc.questions.filter((q) => q.status === 'answered').length} answered`;

function main(argv) {
  const usage = () => { console.error('usage: node questions.mjs <workspace | questions.json> list [--open] [--json] | add <id> <question> [--about t] [--option t]... [--recommended n] [--evidence t] | answer <id> <answer>'); return 2; };
  const [target, cmd, ...rest] = argv;
  if (!target || !cmd) return usage();
  if (!target.endsWith('.json') && !(existsSync(target) && statSync(target).isDirectory())) { console.error(`questions: no such workspace: ${target}`); return 2; }
  const file = questionsFile(target);
  let doc;
  try { doc = readQuestions(file); } catch (e) { console.error(`questions: ${e.message}`); return 2; }

  if (cmd === 'list') {
    const open = doc.questions.filter((q) => q.status === 'open');
    const answered = doc.questions.filter((q) => q.status === 'answered');
    if (rest.includes('--json')) { console.log(JSON.stringify(rest.includes('--open') ? { questions: open } : doc, null, 2)); return 0; }
    if (open.length) console.log('OPEN');
    open.forEach((q, i) => {
      console.log(`  ${i + 1}. ${q.id}${q.about ? ` [${q.about}]` : ''}`);
      console.log(`     ${q.question}`);
      (q.options ?? []).forEach((o, j) => console.log(`       ${j + 1}) ${o}${q.recommended === j + 1 ? '   (recommended)' : ''}`));
      if (q.evidence) console.log(`     evidence: ${q.evidence}`);
    });
    if (answered.length && !rest.includes('--open')) {
      console.log('ANSWERED');
      for (const q of answered) console.log(`  - ${q.id}: ${q.question}\n     answer${q.answered ? ` (${q.answered})` : ''}: ${q.answer}`);
    }
    console.log(counts(doc));
    return 0;
  }

  if (cmd === 'add') {
    const q = { id: rest[0], question: rest[1] };
    const options = [];
    for (let i = 2; i < rest.length; i += 2) {
      const [flag, value] = [rest[i], rest[i + 1]];
      if (value === undefined) return usage();
      if (flag === '--about') q.about = value;
      else if (flag === '--evidence') q.evidence = value;
      else if (flag === '--option') options.push(value);
      else if (flag === '--recommended') q.recommended = Number(value);
      else return usage();
    }
    if (options.length) q.options = options;
    const problems = problemsOf({ questions: [{ ...q, status: 'open' }] });
    if (problems.length) { console.error(`questions: ${problems.join('; ')}`); return 2; }
    const now = upsertQuestion(doc, q);
    writeQuestions(file, doc);
    console.log(now.status === 'answered' ? `already answered${now.answered ? ` (${now.answered})` : ''}: ${now.answer}` : `open: ${now.id}`);
    console.log(counts(doc));
    return 0;
  }

  if (cmd === 'answer') {
    const [id, ...words] = rest;
    const answer = words.join(' ').trim();
    if (!id || answer === '') return usage();
    const q = doc.questions.find((x) => x.id === id);
    if (!q) { console.error(`questions: no question '${id}'`); return 1; }
    // a number alone picks an option
    const n = /^\d+$/.test(answer) ? Number(answer) : 0;
    q.answer = n >= 1 && n <= (q.options?.length ?? 0) ? q.options[n - 1] : answer;
    q.status = 'answered';
    q.answered = new Date().toISOString().slice(0, 10);
    writeQuestions(file, doc);
    console.log(`answered: ${q.id}: ${q.answer}`);
    console.log(counts(doc));
    return 0;
  }
  return usage();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
