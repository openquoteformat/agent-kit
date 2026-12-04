# Conversion report: Ostrel Gates 2026 (fictitious)

Result: **VERDICT: SUCCESS** (valid, 6 cases pass, 0 failed, 0 warning). Details in `verdict.json`.
The proof covers what the six cases cover (see "Limits of the proof").

## Converted

| Product | What | Source |
|---|---|---|
| `gate_slide` (sliding gate CS1) | price grid height x width, colour (surcharge for another RAL), infill (surcharge for solid sheet), **component `motor`**: a motor kit placed by the user (0 or 1), its gate width bound to the width of the gate | paper pp. 2 and 4 |
| `gate_swing` (swing gate BT2) | price grid height x width, colour (surcharge for another RAL) | paper p. 3 |
| `motor_kit` | kit M1 or M2 (price per model), photocells, extra remote controls (45.00 each, 0 to 4), rule: M1 refused above 4 000 mm. Sold alone **and** inside `gate_slide` | paper p. 4 |

Two discount codes (`portals` = family P, `motors` = family M), taken from the paper. Intermediate sizes are charged at the size above (`lookup: ceil`), as the paper says on pp. 2 and 3. Every number of the package carries an `x-source`.
Meaning (step 4): trade and plain labels, groups, and the semantic codes `dimension.width`, `dimension.height`, `color.frame`. Replaying the verdict after it gave the same result.

## Left out

| What | Why |
|---|---|
| Motorisation of the swing gate | "on quote": no price, no rule (question 1) |
| Semantic codes for infill, motor kit, kit model, accessories, RAL colours | not in the vocabulary (question 4) |
| Page 1 (cover, validity, discount families) | used only for validity, currency and discount codes |

## Assumptions

- Default colour: the first standard colour listed, RAL 9005 (question 2).
- Width and height of the gates, kit model and kit gate width are required and have no default: the paper gives none.
- Validity 2026-01-01 to 2026-12-31 and the currency come from page 1.
- The kit M2 is allowed on a gate narrower than 4 000 mm (question 5).

## Rounds

Round 0: the first `oqf verdict` gave `SUCCESS` (6 cases of 6). No correction round was needed, so no difference had to be classified.

## Reconciliation, paper and package (step 5)

Tolerance 0.00.

**By the numbers** (`RECONCILIATION.md`): `reconcile_numbers: 25 of 25 prices of the package are in the paper (ratio 1); 0 question(s)`. The table of the sliding gate is on page 2, that of the swing gate on page 3, the prices of the motor kit on page 4.

**By the bench of printed prices** (`bench.csv`, five base prices): `BENCH: PASS (5 of 5)`.

| Bench row | Configuration | Printed | Computed | Gap |
|---|---|---|---|---|
| cs1-3000x1200 | CS1 3 000 x 1 200 | 1 480,00 (p. 2) | 1480.00 | 0 |
| cs1-5000x1800 | CS1 5 000 x 1 800 | 2 590,00 (p. 2) | 2590.00 | 0 |
| bt2-2000x1200 | BT2 2 000 x 1 200 | 1 190,00 (p. 3) | 1190.00 | 0 |
| bt2-4000x1800 | BT2 4 000 x 1 800 | 2 050,00 (p. 3) | 2050.00 | 0 |
| cs1-3500x1200 | CS1 3 500 x 1 200 (between two printed sizes, charged at 4 000) | 1 790,00 (p. 2, column 4 000) | 1790.00 | 0 |

**Options and accessories** (inputs in `crosscheck/`):

| # | Configuration | Printed | Computed | Gap |
|---|---|---|---|---|
| 1 | CS1 3 000 x 1 200, other RAL, solid sheet: surcharges | 180,00 and 210,00 (p. 2) | 180.00 and 210.00 | 0 |
| 2 | Kit M2, photocells, 1 extra remote control | 890,00, 120,00, 45,00 (p. 4) | 890.00, 120.00, 45.00 | 0 |

No difference between the paper and the package.

## Limits of the proof

- The six cases come from six issued quotes; they cross every table at one or two cells only (CS1 4 000 x 1 500 and 3 400 x 1 800, BT2 3 000 x 1 200 and 3 500 x 1 600). The other cells were checked against the paper by the cross-check, not by a case.
- The cross-check compares the package with the paper, which the package was written from: it finds a transcription slip, not a mistake of the paper.
- The kit M1 limit is proven by one refused quote.

## Questions

Six open questions, in `questions.json` (`node ../tools/questions.mjs . list`). None of them stopped the conversion: for each, the report above says which choice was taken.
