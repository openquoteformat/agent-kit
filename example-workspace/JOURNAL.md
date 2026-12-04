# Journal of the dry run

> Not normative.

The skill `convert-tariff` was played on this workspace by its author, step by step as written, then **replayed** from step 0 after the corrections listed at the end. There is no real PDF here: the page texts of `paper/ostrel-gates/` are what step 1 would have written, and the skill accepts them in place of the PDF (step 0 says so). The commands are run from this folder; `oqf` is `node ../../tools/reader/bin/oqf.js`, `tools/` is `../tools/`.

## Step 0, check

```
$ node tools/check_conversion.mjs .
ok: reader: ../../tools/reader
ok: paper[0]: sources/ostrel-gates.pdf absent, but its page texts are already in paper/ostrel-gates/
check_conversion: OK                                                              [exit 0]
```

## Step 1, paper

The page texts exist, so `paper_to_text.py` is not run (the skill says to keep existing texts). `paper/ostrel-gates.md` written from the pages 2 to 4 (page 1 is the cover: validity, currency and discount families were read from it directly).

```
$ python3 -I tools/check_markdown_numbers.py paper/ostrel-gates.md paper/ostrel-gates --min-coverage 100
page 2: 0 unknown number(s), coverage 100.0% (18 number(s) of two digits or more in the source)
page 3: 0 unknown number(s), coverage 100.0% (18 number(s) of two digits or more in the source)
page 4: 0 unknown number(s), coverage 100.0% (7 number(s) of two digits or more in the source)
check_markdown_numbers: OK, no unknown number                                     [exit 0]
```

## Step 2, package (no converter)

Written: `package/tariff.json` (3 products, one component, 2 grids, every number with an `x-source`), `package/conformance/examples.json` (6 cases, from the six quotes of `sources/quotes.md`, expected values copied from the quotes; the sixth is the refused quote, expressed as a message), then the manifest.

```
$ node ../../tools/reader/scripts/make-manifest.js package ostrel_gates 2026.1
$ oqf validate package
valid (0 warning(s))                                                              [exit 0]
```

## Step 3, proof

```
$ oqf verdict package
valid: yes; errors: 0; warnings: 0
cases: 1 file(s), 6 passed, 0 failed
VERDICT: SUCCESS (valid, 6 case(s) pass, 0 warning(s))                            [exit 0]
```

Round 0 was enough (`rounds`: 0). So that the failure path is also known to work, it was tried on a scratch copy (outside the workspace): one price of a grid changed from 1960.00 to 1690.00, the manifest regenerated:

```
FAIL q_2026_0101 (…/conformance/examples.json)
  unitTotal
    expected: "1960.00"
    obtained: "1690.00"
  lines[0](base).amount
    expected: "1960.00"
    obtained: "1690.00"
valid: yes; errors: 0; warnings: 0
cases: 1 file(s), 5 passed, 1 failed
VERDICT: FAILED - case q_2026_0101 fails (unitTotal differs)                      [exit 1]
```

The diagnosis the skill asks for would be: the case agrees with the quote (1 960,00), the package disagrees with the page text of the source (1 960,00 on page 2): the tariff is at fault, a transposed number. The fix is the number, from the page text.

## Step 4, meaning

`report/correspondence.json` written from the paper (labels, groups, three semantic codes of the vocabulary; no code for what the vocabulary lacks, asked as the question `semantic-codes-missing`).

```
$ node tools/apply_correspondence.mjs package report/correspondence.json
applied: 3 product(s), 0 block(s); prices, rules, conditions and tables untouched (checked)
  written: package/tariff.json
  written: package/manifest.json                                                  [exit 0]
$ oqf verdict package
valid: yes; errors: 0; warnings: 0
cases: 1 file(s), 6 passed, 0 failed
VERDICT: SUCCESS (valid, 6 case(s) pass, 0 warning(s))                            [exit 0]
```

Same numbers as in step 3: the verdict did not change.

## Step 5, reconciliation

By the numbers:

```
$ node tools/reconcile_numbers.mjs package paper/ostrel-gates.md --report report/RECONCILIATION.md --questions .
| table slide_base | 9 | 9 (100.0 %) | ostrel-gates.md p. 2 | 9 |
| table swing_base | 9 | 9 (100.0 %) | ostrel-gates.md p. 3 | 9 |
| product motor_kit | 4 | 4 (100.0 %) | ostrel-gates.md p. 4 | 4 |
| product gate_slide | 2 | 2 (100.0 %) | ostrel-gates.md p. 2 | 2 |
| product gate_swing | 1 | 1 (100.0 %) | ostrel-gates.md p. 2 | 1 |
reconcile_numbers: 25 of 25 prices of the package are in the paper (ratio 1); 0 question(s)   [exit 0]
```

By the bench: five base prices printed in the paper, written in `report/bench.csv` with their page:

```
$ oqf bench package report/bench.csv --tolerance 0
  PASS  cs1-3000x1200  expected  1480.00  obtained  1480.00
  PASS  cs1-5000x1800  expected  2590.00  obtained  2590.00
  PASS  bt2-2000x1200  expected  1190.00  obtained  1190.00
  PASS  bt2-4000x1800  expected  2050.00  obtained  2050.00
  PASS  cs1-3500x1200  expected  1790.00  obtained  1790.00
5 passed, 0 failed, 0 unreadable (5 price(s) in 2 ms)
BENCH: PASS (5 of 5)                                                              [exit 0]
```

Options and accessories: two inputs in `report/crosscheck/`, each run with `oqf eval package report/crosscheck/N.json`:

```
1  unitTotal 1870.00   lines base=1480.00 color=180.00 infill=210.00
2  unitTotal 1055.00   lines model=890.00 photocells=120.00 extra_remotes=45.00
```

All equal to the printed prices (tables in `report/REPORT.md`). No difference.

## Step 6, conclusion

`report/REPORT.md` and `report/verdict.json` written; the six questions are in `report/questions.json`, recorded on the way with `questions.mjs add`. Last message of the agent:

```
VERDICT: SUCCESS (valid, 6 case(s) pass, 0 warning(s))
Cases: 6 passed, 0 failed, 0 warning(s); BENCH: PASS (5 of 5); 6 questions open.
Left out: motorisation of the swing gate (no price on the paper), semantic codes the vocabulary lacks.
Proof covers six issued quotes; the paper and the package agree (25 of 25 prices, ratio 1).
Files: package/ (the package), report/ (REPORT.md, questions.json, bench.csv, correspondence.json, verdict.json).
```

## What the dry run made me change in the skill

1. Step 0 now relies on one tool (`check_conversion.mjs`) instead of a list to check by hand: the skill asked to validate `conversion.json` but gave the agent no validator without dependencies.
2. Step 0 and step 1 accept page texts already written when the PDF is absent (resuming work, and this example).
3. Step 2 says which `id` the lines have in the cases (the `base` line you wrote, the property id for a property line), and that a refused example is expressed as a message of your own rule with `severity` `error`, without `status` (the vocabulary of `status` for a refusal is not in the specification, so the agent must not guess it).
4. Step 5 compares the matching **line** for an option or a surcharge, not only the total, and asks for one size between two printed sizes.
5. Step 4: `apply_correspondence.mjs` updates the manifest itself (the first draft of the skill forgot it), and its warning about digits in labels no longer fires on model codes such as CS1.
6. Beyond the price (second pass): `modeling.md` and `check_package.mjs`. The two gates of this workspace now carry `profile: gate` and a `visual` (type path and members mapped to the tariff's own choices; the colour list is mapped with `match`, "other RAL" gives no value). The paper has no description variant, weight or eco-contribution, so none was written.
