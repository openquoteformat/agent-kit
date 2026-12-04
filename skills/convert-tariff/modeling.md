# Beyond the price: what to write besides lines and grids

> Reference for step 2 of the skill `convert-tariff`. Specification sections: §2.6 descriptions, §3 ranges, §4.4 measures, §4.5 performances, §4.6 certifications, §6 components, §9.7 eco-contribution, §9.8 tax category, §12.1 visual descriptor. The firm rules of the skill apply to everything below: **never invent a text, a number or a code.**

## 1. Descriptions with variants (§2.6)

A `description` explains an item to a person. It is a string, or a set of variants with the member `default`.

- The paper has **one** text for the item: write a plain string. Do not make variants.
- The paper has a **short** text (catalogue line) and a **long or technical** one: `default` = the short one, `detailed` = the long one.
- The paper has a text for the end customer in everyday words: `simple`. A note only for the workshop: `factory`. The supplier's own commercial wording kept apart: `supplier`.
- A text that must **not** reach a kind of reader: that variant is `false` ("none, on purpose"). Do it only when the paper says so; an absent variant already falls back on `default`.
- A variant that would repeat `default` is not written (`check_package.mjs` warns).
- Put the texts where the paper puts them: on the range, the product, the property, the value of a choice, the component. Keep the language of the paper: `{ "default": { "fr": "…" } }` is allowed.

```json
"description": { "default": "Renovation roller shutter, 37 mm slats.",
                 "detailed": "Aluminium slats 37 x 9 mm, foam-filled, guides 40 x 22 mm, tested to class 2 wind resistance.",
                 "factory": false }
```

## 2. Ranges are a tree (§3)

Families and sub-families of the paper become nested ranges, as deep as the paper goes. A range holds **products or ranges, never both**. If a paper family has products and sub-families side by side, give the loose products a sub-range of their own (`"Other models"`). Use `display` (`list`, `images`, `grid`) only when the paper shows the range as a picture grid or a list.

## 3. Measures: weights (§4.4)

When the paper gives weights, write `measures`: `"weight": { "unit": "KGM", "value": "<expression>" }` with the **weight of the item itself**; the format adds the components. Typical sources: glass in kg/m² (a table by glass type, times area), profiles in kg/m (times the perimeter or a length), a weight per model (a table or a constant). Use `x-source` as for any number. Do not write a measure the paper does not give; do not guess a weight from the size.
Other measures (`area` in `MTK`, `volume` in `MTQ`) only when a line needs them (a price per square metre is already written with `rate` and does not need a measure).

## 4. Eco-contribution per scheme (§9.7)

An eco-contribution is **not a price**. Whenever the paper shows one, write a line of kind `eco` with its `scheme` and **take it out of the prices**:

- the scheme code is the one the paper names, in capitals (`FR-REP-PMCB`, `FR-DEEE`, `FR-DEA`; `profiles/vocabulary.json`, section `ecoSchemes`, lists some, informatively). If the paper names an organisation but no code you are sure of, ask; do not guess a code;
- one line per scheme and per rule; the amount is a fixed price, a table by value, or a rate on a weight measure (`{ "rate": "0.02", "quantity": "measure.weight", "unit": "KGM" }`);
- when the paper prints "price incl. eco-contribution" and the contribution separately, the price in the package is the one **without** it; check with the priced examples;
- the line is outside `unitTotal`, `total` and the dealer's discounts and coefficient (it is passed on at the same amount): do not put its discount code to work; give it any code of the tariff;
- if the paper's totals include the contribution, the case compares `unitTotal` without it and the `eco` entries apart (`expect.eco`): ask which the supplier means.

## 5. Tax category (§9.8)

If the paper prints a VAT category or rate beside an amount ("TVA 5,5 %"), write `taxCategory` on the line: `standard`, `reduced`, `exempt`. The rate itself is not written.

## 6. Performances and certifications (§4.5, §4.6)

When the paper states a **characteristic of the product** (a thermal transmittance Uw or Ug, a solar factor Sw, a light transmission, an acoustic insulation Rw+Ctr in dB, an air/water/wind class such as `A*4 E*7B V*A2`, a burglar resistance class `RC2`, a wind or snow load) or a **mark** (CE with its standard, NF, Acotherm, ISO 9001, Qualicoat…), write it as a **structured member**, never as an option, a priced line or a free text in a description:

- **Performances**: `"performances": { "<id>": { "value": "<expression>", "unit"?, "unitText"?, "standard"? } }` on the product or the block. Use the ids that the profile recommends (`profiles/window.md`: `uw`, `ug`, `sw`, `tlw`, `acoustic`, `aev`, `burglar`; `roller-shutter`: `wind_class`, `thermal_delta_r`; `pergola`: `wind_resistance`, `snow_load`), else a clear lower-case id of your own. The value is a number (`1.3`), or a text between quotes (`"'RC2'"`, `"'A*4 E*7B V*A2'"`), or an expression when it depends on a choice (`match glazing { 'double' => 1.4; 'triple' => 0.9 }`) or on the size (a table read with `grid` or `lookup`). A value the paper gives only for some configurations is a table or a `match`; the others are left out of it and come out `null`. **Never invent or interpolate a value**, never copy the value of another glazing or size, never convert a unit silently.
- **Units**: `unit` is a UN/ECE Recommendation 20 code **only when you are sure it exists** (`2N` for the decibel, `KMH` for km/h, `KPA` for kPa). Otherwise write the unit as printed in `unitText` (`W/(m²·K)`, `m²·K/W`): do not invent a code. A class text and a dimensionless ratio have no unit. The same id has the same unit everywhere in the tariff. `standard` is the standard or test method the paper names beside the value.
- **Certifications**: `"certifications": [ { "id", "scheme", "label"?, "reference"?, "level"?, "validTo"?, "media"?, "url"?, "when"? } ]`. `scheme` is the code in capitals (`CE`, `NF`, `ACOTHERM`, `ISO-9001`, `QUALICOAT`); `reference` is the standard or the certificate number printed; `level` the class printed (`Th11 AC1`); `validTo` a validity day only if printed. Where it goes: on the **product or block** when the mark describes the configured item (add a `when` when the paper restricts it to a size or an option: "NF up to 2000 mm", "Acotherm with triple glazing"); on the **`supplier`** when it describes the company (ISO 9001, ISO 14001); on the **range** when it describes all its products (a coating label). A logo, when the package has the image, is a `media` entry with the role `icon`.
- **Write one only when the paper states it.** Never infer a value or a mark from the product family, the glazing, the supplier's reputation, or a catalogue you remember. A mark without a printed reference is still a mark (`scheme` only); do not write a reference or a level that is not printed. If a number or a mark is unclear, ask, or leave it out and report it.
- A performance can be a value that **also** exists as a priced option (the burglar pack gives `RC2`): keep the option for the price and add the performance beside it (`"value": "if security_pack then 'RC2' else null"`). Performances and certifications **change no price**: they are not cases of the price proof, but a case MAY check them (`expect.performances`, `expect.certifications`) when the paper's sheet for the example shows them.

```json
"performances": {
  "uw": { "unitText": "W/(m²·K)", "standard": "EN ISO 10077-1",
          "value": "match glazing { 'double' => 1.4; 'triple' => 0.9 }", "x-source": "p. 14, table of Uw" },
  "burglar": { "standard": "EN 1627", "value": "if security_pack then 'RC2' else null", "x-source": "p. 15" }
},
"certifications": [
  { "id": "ce", "scheme": "CE", "reference": "EN 14351-1", "x-source": "p. 2" },
  { "id": "nf", "scheme": "NF", "when": "width <= 2000", "x-source": "p. 3: NF up to 2000 mm" }
]
```

## 7. Visual descriptor (§12.1)

For a product that has a profile in `ROOT/spec/profiles/`:

1. Set `"profile": "<name>"` and read `profiles/<name>.md`, section "Visual descriptor": the `type` paths and the members.
2. Write `visual` with `"type"` (a literal text, `window/casement`, `roller-shutter/external`, `pergola/bioclimatic`, `door/entrance`…) and the members of the profile, **mapped to the tariff's own properties**: `"width": "width"`, `"posts": "if width > 6000 then 6 else 4"`. A string is an expression; a text value is quoted (`"'matt'"`).
3. Colours: `{ "ral": "7016" }` or `{ "hex": "#383e42" }`, with an optional `finish`. A colour list of the tariff is mapped with `match`: `{ "ral": "match colour { 'ral9005' => '9005'; 'ral7016' => '7016'; else => null }" }`.
4. A member that the tariff cannot supply (a handle height the paper never gives) is **left out**; never guess it. The profile members of `window`, `roller-shutter`, `pergola` and `entrance-door` are fixed; the others are provisional: use them as the profile says and say in the report that they are provisional.
5. A product used as a component of another carries its own `visual`, with `mount` (`top`, `front`, `left`, `right`, `back`) when the profile says where it sits.
6. A `visual` never changes a price. Do not add one to a product without a profile.

## 8. Restructuring a badly organised tariff

A paper tariff often does not mirror how the product is built. The commonest case: something sold as an **"option" is really a product** with its own options.

**Restructure it into a component when** (any of):
- it has its own dimensions, colours, motor or limits (a zip screen offered inside a pergola tariff, with its own fabric, box colour and motor);
- the paper gives it its own price table, or sells it alone elsewhere in the same tariff;
- it can be present several times (one per side);
- an option's choices **contain other options** ("front closure: glass wall / screen — screen: fabric, colour, motor…"): the choice is a component slot and the inner options belong to the product placed in it.

**Do not restructure when**: it is a simple accessory with one price (a remote control, a colour surcharge, a sensor); it has no choices of its own; or restructuring would change a printed price. The test is the same as always: the priced examples of the paper must still come out to the cent.

**How.** Make the thing a product of its own (the same product the tariff already has if it is sold alone: use it; do not duplicate it). Give the parent a component that `accepts` it, with `bind` for what follows the parent (`{ "expr": …, "locked": true }` when the child cannot change it), `max` for how many, and `presentWhen` when an option of the parent brings it (the user then places nothing). See `spec/examples/pergola/tariff.json`. Keep a parent-side line only for what is truly the parent's (a fitting charge per screen: `count_of`/`sum_of`).

Flat layout, as the paper prints it (do not copy):

```json
{ "id": "front_closure", "type": "choice", "label": "Front closure",
  "values": [ { "id": "none", "label": "None" },
              { "id": "screen_s1", "label": "Zip screen, fabric S1", "price": "980.00" },
              { "id": "screen_s5", "label": "Zip screen, fabric S5", "price": "1040.00" } ] }
```
with the screen's colour, motor and fabric listed on the next page as "options of the screen", repeated for the left and right sides.

Restructured:

```json
"components": [
  { "id": "front_screen", "label": "Front screen", "accepts": ["screen_zip"],
    "presentWhen": "front_closure == 'screen'",
    "bind": { "width": { "expr": "width - 240", "locked": true },
              "height": { "expr": "passage_height - 150", "locked": true },
              "box_color": { "expr": "structure_color" } } },
  { "id": "left_screen", "label": "Left screen", "accepts": ["screen_zip"], "max": 1,
    "bind": { "height": { "expr": "passage_height - 150", "locked": true } } }
]
```
where the product `screen_zip` carries the fabric, box colour and motor properties and the price grid once. The prices of "Zip screen, fabric S1" in the paper are now the lines of `screen_zip` for the fabric `s1`. Write the question for anything you could not place (`questions.mjs`), keep `x-source` on every number you moved, and run the cases: they decide.

If the cases cannot prove the restructured layout (no priced example crosses it), keep the paper's flat layout, and record a question that proposes the restructuring.

## 9. Languages, countries, translations (§2.7, §2.8, §2.9, §3.1)

**Codes, one way only.** A language is lower case ISO 639-1 (`fr`, `nl`), a country is upper case ISO 3166-1 alpha-2 (`BE`, `FR`, `CH`, `GB`), a language as used in a country joins them with a hyphen (`fr-BE`, `nl-BE`, `de-CH`). Never `fr_BE`, `FR-be`, `BEL`, `EU`, `UK`, `419`. Lower case is a language, upper case is a country; a text is keyed by a language or a locale tag, never by a country alone; a market is a country alone.

**The paper's own language is the default language.** `tariff.defaultLanguage` is the language the paper is written in (`fr`, or `fr-BE` for a Belgian paper), and every text is a plain string, with no `languages`, no object keys and no catalogue. A paper in one language ends there.

**Other languages and other countries go in catalogues**, not inline: one `translations/<tag>.json` per locale, declared in `tariff.translations`, with keys made of ids (`products.window.label`, `blocks.common.properties.opening.values.tilt.label`, `products.window.rules.wide.message`). When the paper prints the same product with different words for two countries (a window is a `fenêtre` in France and a `châssis` in Belgium), keep the paper's wording of the main country as the default and the other one as a `fr-BE` catalogue holding only the words that differ. List the languages in `tariff.languages` (the default one included) and make sure each has at least one text.

**Never invent a translation.** Write a text in a language only when the paper (or a person who gave it) has it. When the user asks you to translate, write the catalogue with `"review": "machine"` at its top level: it says that a machine produced the texts and that a person must check them; leave the decision to remove the flag to that person, and list the machine catalogues in the report.

**A country's rules.** An eco-contribution, a mark or an option that the paper reserves to one country is not a different tariff: `market` is readable in any expression (`"when": "market == 'FR'"` on the eco line), and a restriction without expression is `markets` on the range, product, component, value or line: `{ "only": ["FR", "BE"] }` or `{ "except": ["BE"] }`, with `tariff.markets` listing the countries of the tariff. A paper that says « non disponible en Belgique » or « France only » is `{ "except": ["BE"] }` or `{ "only": ["FR"] }`; the **mode** says what a program does with it: `hide` (the option is not shown at all), `block` (shown, cannot be ordered: the default) or `warn` (orderable, with a warning, and a `message`). When the paper does not say which, **ask**: record a question and carry on with `block`, which is the safe one.

```json
{ "tariff": { "defaultLanguage": "fr", "languages": ["fr", "fr-BE"], "translations": { "fr-BE": "translations/fr-BE.json" },
              "markets": ["FR", "BE"], "defaultMarket": "FR" } }
```

```json
{ "oqf": "0.1", "language": "fr-BE", "messages": { "products.window.label": "Châssis PVC" } }
```

Messages with a number to agree may use ICU (`{n, plural, one {# vantail} other {# vantaux}}`); keep to plain `{width}` otherwise.

## 10. Check

`node KIT/tools/check_package.mjs package` prints warnings for what the validator accepts but a conversion often gets wrong (a profile without `visual.type`, an eco line without scheme, a priced property that looks like an eco-contribution, a variant that repeats `default`, a weight not in `KGM`, a performance without a unit, a performance or a mark written only as an option, an option that has the id or label of a product, and, for a translated tariff, the texts a language lacks and the catalogues made by a machine). Read each one: fix it, or say in the report why it stays.
