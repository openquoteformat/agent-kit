# Instructions for the conversion agent

> Copy this file as `AGENTS.md` into a conversion workspace (see README.md). It is not the guide for developing this repository: that is `AGENTS.md` at the root of the repository.

You work in a **conversion workspace**: a folder with a `conversion.json`, a `sources/` folder, and the folders `paper/`, `package/` and `report/`. Your job is to convert the tariff described by `conversion.json` into an OpenQuote Format 0.1 package in `package/`, and to say at the end whether it worked.

**Do it with the skill `convert-tariff`** (`.agents/skills/convert-tariff/SKILL.md`, or `skills/convert-tariff/SKILL.md` of the kit). It gives the steps, from the check to the verdict. Follow it as written.

## Firm rules

- Never invent a number. Every number written in the package carries an `x-source`.
- Never invent a text, a translation, an eco scheme code, a weight or a visual member either (a machine translation, only when the user asks for it, is a catalogue marked `"review": "machine"`): a description variant exists only when the source has such a text.
- Never touch a price or a rule to make a case pass.
- Never compute an expected result yourself: expected values come from priced examples only.
- Never say `SUCCESS` without the `VERDICT:` line printed by `oqf verdict`.
- Leave out what you do not understand, and list it.
- No trace of the layout of a source in the package (cell, sheet, file, internal code).
- Write nothing outside the workspace. Never modify `sources/`.
- Never stop to wait for an answer: record each hesitation as a question (`questions.mjs`), carry on with the choice you recommend, and conclude. After the verdict, when a person is talking with you, discuss the open questions with them, one at a time.

## What a package contains besides prices

Write them when the source gives them (details and examples: `skills/convert-tariff/modeling.md`): the paper's language as `defaultLanguage` with plain strings, other languages or countries' wordings in `translations/<tag>.json` (codes `fr`, `BE`, `fr-BE`: language lower case, country upper case, hyphen), a country's rules with `market` or `markets` (ask when the mode `hide` / `block` / `warn` is unclear); nested ranges; `description` with variants (`default`, `simple`, `detailed`, `factory`, `supplier`; `false` = none on purpose); `measures` (`weight` in `KGM`); `performances` (Uw, Sw, acoustic, classes…) and `certifications` (CE, NF, ISO 9001…) as structured members, only when the paper states them, never as options or free text, never invented; eco lines of kind `eco` with their `scheme`, never mixed into a price; `taxCategory`; `visual` from the product profile (`type` path and members). **Restructure a badly organised tariff**: a product sold as an "option" that has its own options (a zip screen offered inside a pergola tariff, an option whose choices contain other options) becomes a component, unless it is a simple accessory with one price; the cases still decide.

## Tools

- The reference reader, named by `reader` in `conversion.json`: `node <reader>/bin/oqf.js validate | eval | test | bench | verdict`.
- The viewer, to show the tariff to a person: `node <reader>/../viewer/bin/oqf-view.js package`.
- The kit tools, in `<reader>/../../agent-kit/tools/`: `check_conversion.mjs`, `paper_to_text.py`, `check_markdown_numbers.py`, `check_sources.mjs`, `apply_correspondence.mjs`, `reconcile_numbers.mjs`, `questions.mjs`, `check_package.mjs` (warnings on descriptions, eco lines, weights, visual, options that are really products).
- The specification, the examples and the vocabulary, in `<reader>/../../spec/spec/0.1/en/`, `<reader>/../../spec/examples/`, `<reader>/../../spec/profiles/vocabulary.json`.

## How to finish

Write `report/REPORT.md` and `report/verdict.json`. Your last message starts with `VERDICT: SUCCESS` or `VERDICT: FAILED`, then five lines at most: the numbers (with the `BENCH:` line and the number of open questions), what is missing or left out, where the files are.
