# AGENTS.md: developing the `agent-kit` repository

Read this first if you are an AI coding agent working in this repository. (The instructions given to the agent that *runs* a conversion are a different file: [CONVERSION-AGENTS.md](CONVERSION-AGENTS.md), copied into a conversion workspace as `AGENTS.md`.)

## Purpose

A kit that lets an autonomous agent convert a supplier's tariff (paper PDFs, spreadsheets, priced examples) into an OpenQuote Format (OQF) 0.1 package, then prove the result with `oqf verdict` and report `VERDICT: SUCCESS` or `VERDICT: FAILED`. The agent proposes; the proof decides.

## Repository map

- `skills/convert-tariff/SKILL.md`: the skill, the whole run (steps 0 to 7); `modeling.md` beside it: what to write besides prices (descriptions, ranges, measures, performances and certifications, eco, visual, restructuring).
- `CONVERSION-AGENTS.md`: instructions for the conversion agent.
- `tools/`: `check_conversion.mjs`, `check_package.mjs`, `new_workspace.mjs`, `paper_to_text.py`, `check_markdown_numbers.py`, `check_sources.mjs`, `apply_correspondence.mjs`, `reconcile_numbers.mjs`, `questions.mjs`.
- `conversion.schema.json`, `conversion.example.json`: the per-tariff `conversion.json`.
- `check.mjs`: checks the schema (needs ajv v8). `selftest.mjs`: checks every tool, no dependency.
- `example-workspace/`: a complete, already played, fictitious workspace (supplier "Ostrel Gates"): `paper/`, `package/`, `report/`, `JOURNAL.md`.

## Commands

```bash
node selftest.mjs     # must end with "all checks pass"
node check.mjs        # needs ajv v8: npm install ajv (not saved), or OQF_AJV=<folder of ajv>
(cd example-workspace && node ../../tools/reader/bin/oqf.js verdict package)   # VERDICT: SUCCESS
(cd example-workspace && node ../../tools/reader/bin/oqf.js bench package report/bench.csv)   # BENCH: PASS (5 of 5)
```

## Sibling layout

```
openquote-format/
  spec/        schemas, vocabulary (profiles/vocabulary.json), guides
  tools/       reader/ (oqf CLI and API), viewer/
  agent-kit/   this repository
```

The kit imports `../tools/reader/src/index.js` (`reconcile_numbers.mjs`), runs `../tools/reader/bin/oqf.js` (selftest, workspaces name it in `conversion.json` field `reader`), and reads `../spec/profiles/vocabulary.json` (`apply_correspondence.mjs`). Keep the sibling layout working.

## Conventions

- Tools use the standard library only (Node 22 or later; Python 3 for the two PDF/Markdown tools). No dependency, except `ajv` for `check.mjs` only.
- Numbers on the paper keep the paper's formatting (the example uses `1 480,00`); the tools compare numbers in a normal form.
- The example workspace is a test fixture: if you change a package, paper, or report there, regenerate the manifest hashes (`node ../../tools/reader/scripts/make-manifest.js package <id> <version>`), re-run `oqf verdict`, and make `report/verdict.json` agree with a fresh verdict (selftest checks it).
- Comment non-obvious code.

## Rules

- English only; no real supplier or brand names, no names of existing commercial quoting software; the example is fictitious; no personal paths.
- Every change keeps `selftest.mjs` and `check.mjs` green, and the reader suites of `tools` if you touch a contract with the reader.
- The firm rules of the conversion agent (never invent a number, never touch a price to make a case pass, never say SUCCESS without the `VERDICT:` line) must not be weakened.
- Licence: AGPL-3.0-only plus commercial (see README). Sign off commits, see CONTRIBUTING.md.
