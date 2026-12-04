# Conversion kit for an agent

> Not normative.

## Where this repository fits

The OpenQuote Format (OQF) is an open format that describes configurable products and their prices. It lives in three repositories:

| Repository | Content |
|---|---|
| [spec](https://github.com/openquoteformat/spec) | The specification, JSON Schemas, examples, conformance suite, profiles, guides |
| [tools](https://github.com/openquoteformat/tools) | The reference reader and CLI `oqf`, and the viewer `oqf-view` |
| **agent-kit** (this one) | The conversion kit below: skill, tools, schema of `conversion.json`, a played example |

The kit expects the three repositories side by side (`../spec`, `../tools`, `../agent-kit`): it calls the reader of `tools` and reads the vocabulary of `spec`.

## Quick start and tests

```bash
git clone https://github.com/openquoteformat/spec
git clone https://github.com/openquoteformat/tools
git clone https://github.com/openquoteformat/agent-kit
cd agent-kit
node selftest.mjs          # checks every tool of the kit on the example workspace: "all checks pass"
node check.mjs             # checks conversion.schema.json (needs ajv v8: npm install ajv, or set OQF_AJV)
cd example-workspace
node ../../tools/reader/bin/oqf.js verdict package    # VERDICT: SUCCESS
```

Python 3 and `pdftotext` (poppler) are needed only to convert PDFs; the example workspace needs neither.

## Licence

Dual licence: **AGPL-3.0-only** ([LICENSE](LICENSE)) and a **commercial licence** for organisations that want to use the code in closed-source products or services without the AGPL obligations ([COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md)). Personal use and small open-source projects stay free under the AGPL. Contributions require a `Signed-off-by` line, see [CONTRIBUTING.md](CONTRIBUTING.md). The specification itself is separate and free to implement.

For AI coding agents that develop this repository: [AGENTS.md](AGENTS.md).

---

**The idea.** You give a tariff and its PDFs. An agent tries to convert it to an OpenQuote Format package, with tools, on its own, and tells you at the end whether it worked: **`VERDICT: SUCCESS`** or **`VERDICT: FAILED`**, with the reason and the numbers behind it. It brings the computer tariff and the paper together, and what it hesitates on becomes a question: it never waits for you, but once it has concluded **you can talk with it**, and it goes through its questions with you, one at a time.

The kit is for a supplier (or anyone who has the supplier's agreement) who wants a first conversion without writing the package by hand. It is **independent of any agent tool**: it relies on two open conventions that many tools read, an `AGENTS.md` file and the *Agent Skills* format (a folder with a `SKILL.md`, kept in `.agents/skills/<name>/` of a project).

The principle is the one of [the guide on AI-assisted authoring](https://github.com/openquoteformat/spec/blob/main/guides/ai-assisted-authoring.md): the agent proposes, **the proof decides**. The proof is `oqf verdict`, which says in one line whether the tariff is valid and whether its conformance cases pass.

## What is in the kit

| Path | Role |
|---|---|
| [CONVERSION-AGENTS.md](CONVERSION-AGENTS.md) | Project instructions for an agent working in a conversion workspace (copied there as `AGENTS.md`): role, firm rules, tools, how to finish |
| [AGENTS.md](AGENTS.md) | Guide for coding agents that develop this repository |
| [skills/convert-tariff/SKILL.md](skills/convert-tariff/SKILL.md) | The skill: the whole autonomous run, step 0 to step 6, then the discussion with a person, step 7 |
| [skills/convert-tariff/modeling.md](skills/convert-tariff/modeling.md) | Reference for step 2: descriptions with variants, nested ranges, weights, performances and certifications, eco-contribution per scheme, tax category, visual descriptor from the profile, and how to restructure a badly organised tariff |
| [conversion.schema.json](conversion.schema.json), [conversion.example.json](conversion.example.json) | The per-tariff configuration `conversion.json` (JSON Schema, draft 2020-12) and a fictitious example |
| [tools/](tools/) | The small tools the skill calls (below), and one to start a workspace |
| [example-workspace/](example-workspace/) | A complete fictitious workspace, already played: the proof that the skill works |
| [check.mjs](check.mjs) | Checks the schema against the example and wrong configurations (needs `ajv`, see `OQF_AJV` in `schemas/0.1/check.mjs` of the `spec` repository) |
| [selftest.mjs](selftest.mjs) | Checks the tools (no dependency) |

Tools (all standard library, no installation; Python 3 and Node 22 or later; `pdftotext` from poppler for PDFs):

| Tool | Does |
|---|---|
| `tools/check_conversion.mjs` | Step 0: `conversion.json` valid, tools and sources present |
| `tools/paper_to_text.py` | PDF to one text file per page (`pdftotext -layout`); says clearly what is missing |
| `tools/check_markdown_numbers.py` | Guard: every number of a Markdown transcription must exist in the text of the same page; reports the coverage of each page; exit 1 when a number is unknown |
| `tools/check_sources.mjs` | Guard: every number carried by an object whose `x-source` cites a page (`p. 14`) must exist on that page of the paper Markdown; lists the numbers that have no `x-source`. Exit 1 when a number is not found |
| `tools/apply_correspondence.mjs` | Applies labels, semantic codes and groups to a package without touching a price, a rule, a condition or a table; refuses anything else |
| `tools/reconcile_numbers.mjs` | Brings the package and the paper together by their numbers, with no AI: are the prices of the package in the paper, is there a constant ratio between the two (a paper of another date), on which page is each table, which pages of the paper does the package not know. What it cannot decide becomes a question |
| `tools/check_package.mjs` | Warnings on what the validator accepts but a conversion often gets wrong: a product of a known profile without `visual.type`, an eco line without `scheme` or a priced option that looks like one, a description variant that repeats `default`, a weight not in `KGM`, an option that has the id or label of a product (probably a component). Never changes a file |
| `tools/questions.mjs` | The hesitations of a conversion and their answers (`report/questions.json`): `add`, `list`, `answer`. An answer is kept from one run to the next, so a person is asked once |
| `tools/new_workspace.mjs` | Creates an empty workspace and its `conversion.json` |

Three programs of the repository complete them. They work alone, from a command line, and the agent drives them too:

| Program | Does |
|---|---|
| `oqf verdict` (`reader/` of the [tools](https://github.com/openquoteformat/tools) repository) | One answer: is the package valid, and do its cases pass |
| `oqf bench` (`reader/` of the [tools](https://github.com/openquoteformat/tools) repository) | The price bench: values in, the price the supplier expects out. One row per price in a table (`bench.csv`), one command, one `BENCH:` line; it recognises a general price change |
| `oqf-view` (`viewer/` of the [tools](https://github.com/openquoteformat/tools) repository) | The viewer: a local page to choose a product, enter values, add products inside the product, watch the price, and add expected prices to the bench |

## A conversion workspace

One folder per tariff:

```
<workspace>/
  conversion.json     what you give the agent
  sources/            the original files (or paths given in conversion.json)
  paper/              the PDFs converted: text per page, then checked Markdown
  package/            THE RESULT: the OpenQuote Format package
  report/             REPORT.md, questions.json, bench.csv, RECONCILIATION.md, correspondence.json, verdict.json (and crosscheck/)
```

`conversion.json` says: the identity of the tariff (`id`, `label`, `supplier`, `language`); the sources (`computer`: the computer description and, if you have one, **the command of your converter** written as an argument list with the markers `{input}`, `{package}`, `{reader}`; `paper`: PDFs with useful pages and subject; `sheets`; `examples`: priced quotes or examples, the source of the conformance cases when there is no converter); the `reader` (path to `reader/` in the sibling `tools` repository); the `tolerance` of the paper cross-check; the `goals` (`components`, `semantics`, `simpleLabels`); the `limits` (`rounds`, 5 by default). The kit assumes no particular converter: the command is yours, and it must write a package with its conformance cases.

## Using it with an agent tool

Any tool that reads `AGENTS.md` and Agent Skills will do. In generic terms:

1. Create a workspace: `node agent-kit/tools/new_workspace.mjs <folder> --id <id> --label <name> --supplier <name> --language <tag>`, then complete `conversion.json` and put the files in `sources/`.
2. Make the tool see the kit: copy (or link) `agent-kit/CONVERSION-AGENTS.md` into the workspace as `AGENTS.md` and `agent-kit/skills/convert-tariff/` into `<workspace>/.agents/skills/convert-tariff/`. The skill finds the other tools from `conversion.json`: `reader` points to `tools/reader` of the sibling `tools` repository, and the kit is `<reader>/../../agent-kit`.
3. Start the tool in the workspace, with a model that can call a shell and read and write files, and ask: *Convert the tariff of this workspace with the skill convert-tariff.*
4. Read the last message (it begins with the verdict line) and `report/`.

The agent never waits for an answer on the way. What it hesitates on goes to `report/questions.json`, with the choice it took. Then you can go on talking with it: *go through your questions with me*, *show me the tariff*, *check this price*. Your answers are recorded and applied, and the proof is replayed.

## What the agent does

0. **Check** `conversion.json`, the tools and the sources. If something is missing it stops at once with `VERDICT: FAILED` and what is missing.
1. **Paper**: text per page, then a faithful Markdown of the useful pages, controlled by `check_markdown_numbers.py` until no number is unknown.
2. **Package**: with a converter, it runs it; without one, it writes the package from the paper and the sheets (no invented number, an `x-source` on every number) and the conformance cases from the priced examples only.
3. **Proof**: `oqf verdict package`. On failure it says, for each difference, whether the tariff, the case or the sources are at fault, corrects what it wrote (never what a converter wrote), and tries again, at most `rounds` times.
4. **Meaning**, once proven: trade and plain labels, semantic codes of the shared vocabulary, groups, applied with `apply_correspondence.mjs`, then the verdict is replayed and must not change.
5. **Reconciliation** of the paper and the package: by the numbers (`reconcile_numbers.mjs`), by a bench of printed prices (`oqf bench`), and option by option; the gaps are listed, a constant ratio is recognised, nothing is corrected.
6. **Conclusion**: `report/REPORT.md`, `report/verdict.json`, and a last message that begins with the verdict line.
7. **Discussion**, when a person is there: it shows the tariff in the viewer, asks its open questions one at a time with the choice it recommends, records each answer, applies it, and replays the proof.

## What it never does

- invent a number;
- touch a price or a rule to make a case pass;
- compute an expected result itself (expected results come from priced examples);
- say `SUCCESS` without the `VERDICT:` line printed by `oqf verdict`;
- convert what it does not understand (it leaves it out and lists it);
- leave a trace of the layout of a source in the package;
- write outside the workspace, or modify `sources/`.

## What `SUCCESS` means, and what it does not

`SUCCESS`: the package is valid, at least one conformance case proves it, no case fails. It does **not** mean that every price is right: only what the cases cross is proven. The report says what was left out and lists the questions for the supplier. Read it. Rights: converting a document needs the right to use it.
