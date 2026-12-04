# Example conversion workspace

> Not normative.

A complete, fictitious workspace of the [conversion kit](../README.md), **already played**: the skill `convert-tariff` was run on it from step 0 to step 6, and [JOURNAL.md](JOURNAL.md) lists every command and its useful output. Supplier, prices and quotes are invented.

**There is no real PDF.** The "paper tariff" is the four page texts in [paper/ostrel-gates/](paper/ostrel-gates/) (written as `pdftotext -layout` would write them), and [conversion.json](conversion.json) names a PDF, `sources/ostrel-gates.pdf`, that does not exist. The run goes on as if step 1 had produced these texts: the skill keeps page texts that already exist and does not need the PDF then.

| Path | What it is |
|---|---|
| [conversion.json](conversion.json) | What was given to the agent: no converter, one paper tariff (pages 2 to 4), six priced quotes |
| [sources/quotes.md](sources/quotes.md) | The six quotes: the only source of the conformance cases |
| [paper/ostrel-gates/](paper/ostrel-gates/) | Text per page of the paper tariff (4 pages) |
| [paper/ostrel-gates.md](paper/ostrel-gates.md) | The controlled Markdown transcription (`check_markdown_numbers.py`: 0 unknown number, 100 % coverage) |
| [package/](package/) | **The result**: an OpenQuote Format package with three products (a sliding gate that **contains** a motor kit, a swing gate, and the motor kit, also sold alone), two grids, a rule, and six conformance cases |
| [report/](report/) | `REPORT.md`, `questions.json` (six open questions), `bench.csv` (the price bench: five printed prices), `RECONCILIATION.md` (the package and the paper, by their numbers), `correspondence.json`, `verdict.json`, and the inputs of the option checks |
| [JOURNAL.md](JOURNAL.md) | The run, command by command |

Replay the proof:

```bash
node ../../tools/reader/bin/oqf.js verdict package
# VERDICT: SUCCESS (valid, 6 case(s) pass, 0 warning(s))
node ../../tools/reader/bin/oqf.js bench package report/bench.csv
# BENCH: PASS (5 of 5)
node ../tools/questions.mjs . list
# questions: 6 open, 0 answered
```
