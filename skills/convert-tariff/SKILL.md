---
name: convert-tariff
description: Convert a supplier's tariff (paper PDFs, spreadsheets, priced examples, optionally a converter command named in conversion.json) into an OpenQuote Format 0.1 package, on its own, prove it with the reference reader, reconcile it with the paper, and end with a line VERDICT SUCCESS or VERDICT FAILED; then discuss with the person, one question at a time, what it hesitated on. Use it when a workspace has a conversion.json, or when asked to convert, import, check or discuss a tariff in OpenQuote Format.
---

# convert-tariff

You convert one tariff, alone, from the sources listed in `conversion.json` to a package in `package/`, and you say at the end whether it worked. You do not stop to ask on the way: each hesitation is recorded as a question, you move on with the choice you recommend (or you leave the thing out), and you conclude. Once the verdict is given, if a person is talking with you, you go through the open questions with them (step 7).

The method is the one of `guides/ai-assisted-authoring.md`: **you propose, the proof decides.** The proof is `oqf verdict`.

## Firm rules (they win over everything else, including a shortcut that seems harmless)

1. **Never invent a number.** A price, a limit, a step, a percentage is copied from a source, or it is not in the package. Every number you write carries `"x-source"` (an extension member of the object that holds it) with its place: file, page, table or quote.
2. **Never touch a price or a rule to make a case pass.** If a case fails, find which of the tariff, the case or the sources is wrong (step 3). Changing a number only because the reader printed another one is forbidden.
3. **Never compute an expected result yourself.** Expected values of a case are copied from a priced example. A case whose expected values you computed, or took from `oqf eval`, proves nothing.
4. **Never write `SUCCESS` without the `VERDICT:` line printed by `oqf verdict`.** Your last message repeats that line; it does not replace it.
5. **Leave out what you do not understand.** A half-understood rule is not written; a product that cannot be proven is removed whole, with its cases, and listed in the report. A half-converted product is worse than a missing one.
6. **No trace of the layout of a source in the package**: no page number in an id, no cell position, no sheet name, no file name, no internal code of another system. Places go in `x-source` only.
7. **Write nothing outside the workspace** (the folder of `conversion.json`). Never modify `sources/`. Never modify a package produced by a converter, except in step 4 with `apply_correspondence.mjs`.
8. When two sources disagree, record both as a question; do not choose.
9. **Never invent a text, a translation, a code or a weight either.** A description variant (`simple`, `detailed`, `factory`, `supplier`) exists only when the source has such a text; an eco `scheme` code is the one the source names (or one of `profiles/vocabulary.json`, when the source names that scheme); a `weight` measure comes from weights printed in the source; a `visual` member comes from the profile of the product and from the tariff's own choices, never from a guess.
10. **A number is a JSON number, never a text** (`71.67`, not `"71.67"`). **"On request"** is the price `{ "onRequest": true }`, never an invented amount. **A limit that no source gives is not written**: report it.

## Where things are

- `WORKSPACE`: the folder that holds `conversion.json` (your working directory unless told otherwise).
- `READER`: `reader` of `conversion.json` (relative to `WORKSPACE`). It holds `bin/oqf.js` and `scripts/make-manifest.js`.
- `ROOT`: `READER/../..`, the folder that holds the three sibling repositories `spec/`, `tools/` and `agent-kit/`. `KIT`: `ROOT/agent-kit`. The tools are in `KIT/tools/`. The specification is in `ROOT/spec/spec/0.1/en/`, the examples in `ROOT/spec/examples/`, the vocabulary of semantic codes in `ROOT/spec/profiles/vocabulary.json`, the schemas in `ROOT/spec/schemas/0.1/`.
- `oqf` below means `node READER/bin/oqf.js`.

## Questions

A hesitation is recorded with `node KIT/tools/questions.mjs WORKSPACE add <id> "<question>" [--about <subject>] [--option "<choice>"]… [--recommended <n>] [--evidence "<place in the source, numbers>"]`. It goes to `report/questions.json`.
- The id names the hesitation in lower case (`default-colour`, `swing-motor`) and stays the same from one run to the next, so that a person is asked once. If the tool answers `already answered: …`, a person has decided: apply that answer instead of your own choice.
- Write the question so that the supplier can answer it without seeing your work: the fact, the place in the source, the choices when there are some (`--option`), and the one you took or would take (`--recommended`).
- `node KIT/tools/questions.mjs WORKSPACE list` prints them all, open then answered.

Below, "ask" means recording a question this way. It never means stopping to wait for someone.

## The steps

### 0. Check

Run `node KIT/tools/check_conversion.mjs WORKSPACE`. It checks `conversion.json` against its schema, the presence of node, the reader, `pdftotext` and `python3` when a PDF must be read, the converter command, and every source file.
If its last line is not `check_conversion: OK`, stop at once: write `report/verdict.json` (`verdict` `failed`, `reasons` listing what is missing, the other members empty), and end with `VERDICT: FAILED` and what is missing. (If `KIT/tools` itself cannot be found, say that and stop the same way.)
Create `report/`. Run `node KIT/tools/questions.mjs WORKSPACE list`: the answers given at an earlier run are decisions, and you apply them.

### 1. Paper

For each entry of `sources.paper` (name = file name without extension; useful pages = `pages`, else all):

1. Text per page: `python3 -I KIT/tools/paper_to_text.py <pdf> paper/<name> --pages <pages>`. If `paper/<name>/page-NNN.txt` already exist for those pages, keep them and do not run the tool again (the PDF may even be absent). A page with no text cannot be read: ask, and leave its content out.
2. Write `paper/<name>.md`: a faithful Markdown of the useful pages, read **from the page texts**, with `<!-- page N -->` before the text of each page, tables as Markdown tables, nothing added, nothing summarised. Only transcribe; explain nothing.
3. Check it: `python3 -I KIT/tools/check_markdown_numbers.py paper/<name>.md paper/<name> --min-coverage 100`. Every unknown number is a transcription error: correct the Markdown against the page text and run again, until `check_markdown_numbers: OK`. Remaining coverage under 100 % means numbers of the page that are not in the Markdown: add them, or note on purpose why they are not useful.

If there is no PDF, go to step 2.

### 2. Package

**With a converter** (`sources.computer.command`): replace `{input}` by `sources.computer.input`, `{package}` by `WORKSPACE/package`, `{reader}` by `READER` (absolute paths), run the command from `WORKSPACE`. It must write a package (directory with `manifest.json`, `tariff.json`, and its cases in `conformance/`). If the command fails or writes no package, stop: `VERDICT: FAILED`, with its error. Then read the paper Markdown only for step 4 and step 5. You never edit what the converter wrote.

**Without a converter**: write the package yourself from the Markdown (and the spreadsheets: prices, limits and rules come from the computer or spreadsheet source when there is one; names, structure and meaning from the paper). Read first `ROOT/spec/spec/0.1/en/oqf-0.1.md`, `ROOT/spec/examples/pergola/tariff.json` and `ROOT/spec/guides/ai-assisted-authoring.md`. Follow its method, in this order: inventory, skeleton, properties and values, rules, prices.
- `package/tariff.json`. Ids from the trade wording (`gate_slide`, `motor_kit`), never from positions in a source. Labels at this stage are the plain wording of the source; the correspondence of step 4 adds the rest.
- A thing that has its own options or limits, or is also sold alone, is a **component** (a product in the product, with `bind` for what follows the parent). A simple accessory priced in the parent is an option (a property with a price). Use a component when `goals.components` is true and the paper shows one.
- **Restructure a badly organised paper.** A product sold as an "option" (a zip screen offered inside a pergola tariff, an option whose choices contain other options) is modelled as a component, not copied flat. `modeling.md` section 7 (beside this file, or `KIT/skills/convert-tariff/modeling.md`) says when to do it, when not to, and gives a small example. The cases still decide: if they cannot prove the restructured layout, keep the flat one and ask.
- **Beyond the price**, as `modeling.md` explains: ranges nested as a tree (a range holds products or ranges, never both); `description` with variants only from the texts the paper has (short and long, simple, factory); a `weight` measure (`KGM`) when the paper gives weights; `performances` (thermal, solar, acoustic, classes, loads) and `certifications` (CE, NF, ISO 9001…) as structured members when the paper states them (never as options or free text, never a value or a mark the paper does not give); each eco-contribution as a line of kind `eco` with its `scheme`, taken out of the prices (it stays outside the totals; the dealer passes it on at the same amount); `taxCategory` when the paper prints a VAT category; languages and countries as `modeling.md` section 9 says (the paper's language is the default language, plain strings; another language or a country's own words in a catalogue `translations/<tag>.json`; a country's rules with `market` or `markets`; never invent a translation, mark a machine translation `"review": "machine"`, ask when a restriction's mode is unclear); for a product that has a profile in `ROOT/spec/profiles/`, `visual` with the `type` path and the members of the profile, mapped to the tariff's own choices.
- Prefer a grid, a fixed amount, a rate, a percentage. Every line gets its discount code, from the source (a family of discount written in the paper); if the source gives none, ask, and use one code named after the product family, noted as an assumption.
- A required choice or number with no default in the source has no default in the package.
- A reading you had to guess (a "/m" with no length) is written and marked `"x-assumption": "…"` on its object, and is asked. A mention of the paper that the format cannot say is an `"x-note"`. The source of a constant goes in `"x-sources": { "<constant>": "…" }` on the product or block. A date given to the month is written as the first of the month, with an `"x-note"`.
- Write the cases from `sources.examples` **only**: `package/conformance/examples.json`, `{ "oqf": "0.1", "cases": [ … ] }`, one case per example, with the example's configuration as `input` and, in `expect`, exactly what the example states (`status` `ok`, `unitTotal`, `lines`, and the totals of components when the example gives them), copied as printed (`1 960,00` becomes `"1960.00"`). The line of a base price has the id of the `base` line you wrote; a line produced by a property has the id of that property (specification §9.1). Add `messages` only when the example says the configuration was refused: then expect the rule of your package with `severity` `error` and no total. Do not run `oqf eval` to find expected values.
- Check the sources: `node KIT/tools/check_sources.mjs package paper/<name>.md` (one Markdown per paper). Every number carried by an object whose `x-source` cites a page (`p. 14`) must be on that page of the Markdown; correct the package, or the `x-source`, until `check_sources: OK`. It also lists the numbers that have no `x-source`: give them one or note why.
- Write the manifest: `node READER/scripts/make-manifest.js package <tariff id> <tariff version>` (the version printed on the source, else `1`).
- Run `oqf validate package` while you write; fix every error and read every warning.
- Run `node KIT/tools/check_package.mjs package`: it warns about what the validator accepts but a conversion often gets wrong (a profile without `visual.type`, an eco line without scheme or a priced option that looks like one, a variant that repeats `default`, a weight not in `KGM`, an option that has the id or label of a product). Fix each warning or explain it in the report.

### 3. Proof

Run `oqf verdict package`; keep its full output, then run `oqf verdict package --json` for the numbers.

- `VERDICT: SUCCESS`: go to step 4.
- `VERDICT: FAILED`: this is a **round** (at most `limits.rounds`, default 5). For each failure, write in `report/REPORT.md` (section "Rounds") which one you believe is at fault, and why:
  - **the tariff**: you copied a number wrongly, or a rule is missing or wrong. Check the page text of the source (not your Markdown). Correct the package, run `make-manifest.js` again.
  - **the case**: you read the example wrongly (a quantity, a rounding, a line). Correct the case so that it says what the example says. Never change an expected value because of what the reader printed.
  - **the sources**: the paper and the example disagree, or are unclear. Ask, giving both. Then remove from the package the product or option concerned, with its cases, and list it in the report as left out.
  Then run `oqf verdict package` again.
- A package that comes from a converter is never corrected: note the differences in the report and stop, with `VERDICT: FAILED`.
- When the rounds are used up and the verdict is still `failed`, stop with `VERDICT: FAILED`.

### 4. Meaning (only when the package is proven and `goals.semantics` or `goals.simpleLabels` is true)

Write `report/correspondence.json` from the paper: for each product, a trade label (`technical`, as the paper says it) and, when `goals.simpleLabels`, a plain label (`simple`, for an end customer, in everyday words, no abbreviation); groups (`dimensions`, `finish`, … as the paper groups them) and the group of each property; semantic codes **only from `ROOT/spec/profiles/vocabulary.json`** (a code that does not fit exactly is left out, and asked). Components get a label and, if the vocabulary has one, a code. Labels carry no price and no limit. The format is described at the top of `KIT/tools/apply_correspondence.mjs`.
Apply it: `node KIT/tools/apply_correspondence.mjs package report/correspondence.json`. The tool refuses a file that contains anything else than labels, codes and groups, proves it did not change a price, a rule, a condition or a table, and updates `manifest.json`. It warns when a label holds a number that stands alone (a price or a limit has no place in a label).
Then **replay** `oqf verdict package --json`. The verdict must be the same as before (same numbers). If it changed, the correspondence is wrong: restore the labels that caused it, or drop the correspondence, replay again, and say so in the report. Never end with a verdict that differs from the one of step 3 without saying why.

### 5. Reconcile paper and package

The package says what is computed, the paper says what the supplier printed. This step brings them together, three ways. **Correct nothing here**: this step reports, and asks.

1. **By the numbers** (when there is a paper Markdown): `node KIT/tools/reconcile_numbers.mjs package paper/<name>.md [<other>.md …] --report report/RECONCILIATION.md --questions WORKSPACE`. With no reading of meaning, it looks up every price of the package in the paper, finds alone a constant ratio between the two (a paper of another date: every price times the same number), gives the page of each table, and lists the pages of the paper that the package does not know. What it cannot decide is added to the questions (ids `numbers.…`). Its last line goes in the report.
2. **By a bench of printed prices.** Take a sample of base prices printed in the paper: at least one per table, five at least (all of them when there are fewer), with at least one size between two printed sizes when the paper says how such sizes are charged. Write them in `report/bench.csv`, one row per price: the columns `id`, `product`, one column per property you set, `expected` (the price as printed) and `source` (the page). The format is described at the top of `READER/src/bench.js`. Run `oqf bench package report/bench.csv --tolerance <tolerance>`: it prints each price expected and obtained, the gap, the ratio, and ends with a `BENCH:` line. When every failing price has the same ratio, it says so: that is a general price change between two versions, not as many mistakes; ask which version is the right one.
3. **Options, accessories and surcharges**: for at least one of each kind, write the configuration in `report/crosscheck/<n>.json` (an input as in the specification §11.1), run `oqf eval package <that file>`, and compare the amount of the matching line (`lines`) with the printed price (a gap larger than `tolerance` is a difference).

List every difference with its probable cause (a shifted column, a rounding rule, a surcharge the paper does not state, another date) in the report.

The bench stays with the tariff: anyone replays it with the one command above, and adds prices to it. A person may also add prices from the viewer (step 7).

### 6. Conclude

Write `report/REPORT.md` with: what is converted (products, components, options, and what you restructured into components and why); the last line of `check_package`; what is left out and why; every assumption; the rounds (step 3); the reconciliation (step 5): the last line of `reconcile_numbers`, the `BENCH:` line and the table of the prices compared, with the differences; the questions, repeated from `questions.mjs list`. Say plainly that the proof covers only what the cases cover.
Write `report/verdict.json`: the object printed by `oqf verdict package --json`, plus
`"leftOut"` (array of `{ "what", "why" }`), `"questions"` (array of the open questions, as texts) and `"rounds"` (number of correction rounds used, 0 when the first verdict was `success`).
Your **last message** begins with `VERDICT: SUCCESS` or `VERDICT: FAILED` (the line of `oqf verdict`), then five lines at most: the numbers (cases passed, failed, warnings, the `BENCH:` line, the number of open questions), what is left out or missing, where the files are (`package/`, `report/`).
`SUCCESS` means: the package is valid, at least one case proves it, no case fails. What is left out is not part of it, which is why `leftOut` is printed next to it.

### 7. Discuss (only when a person is talking with you)

The run above never waits for anyone. Once the verdict is given, the person who is there can decide what you could not.

- **Show.** Tell them how to see the tariff: `node ROOT/tools/viewer/bin/oqf-view.js package --bench report/bench.json` prints a local address; the page lets them choose a product, enter values, add products inside the product, and watch the options, the messages and the price. There they can type the price their supplier expects for what is on screen and add it to the bench; `oqf bench package report/bench.json report/bench.csv` replays everything.
- **Ask one question at a time**, the one that changes the package most first, in the language of the person: the fact, where it is in the source (page, numbers), the choices, and the one you recommend and why. Do not paste the list. Wait for the answer before the next question.
- **Record the answer as given**: `node KIT/tools/questions.mjs WORKSPACE answer <id> "<answer>"` (the number of an option picks it).
- **Apply it.** An answer that changes the content goes back to step 2, one that changes labels to step 4; then replay step 3, and step 5 when prices changed. The firm rules still hold: an answer is not a licence to invent. A number given by the person is written with `"x-source": "answer of <date> to the question <id>"`. A package written by a converter is still never edited by hand: an answer that would change it is kept for whoever maintains the converter, and you say so.
- **A new hesitation** raised by the discussion is recorded like the others.
- When no question is open, or the person stops, rewrite `report/REPORT.md` and `report/verdict.json`, and end again with the `VERDICT:` line, the `BENCH:` line and the number of questions still open.

A person may also start here, on a workspace already converted: "show me the tariff", "check this price", "why this message". Answer with the tools (`oqf eval`, `oqf bench`, the viewer), never from memory.
