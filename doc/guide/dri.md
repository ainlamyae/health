# DRI: Dietary Reference Intakes

[Docs](../README.md) › Guide

The [DRI page](https://ainlamyae.github.io/health/setting/dri/) works out how much of each nutrient one person needs a day, and the most they should have. Every figure recalculates as you type. **Save** writes them to your sheet, where the micronutrient tables, Micronutrient Gaps and Insight read them.

## What it reads

| Variable | Meaning | Yours to change |
|---|---|---|
| σ, h, a | Sex, height, age (1–120 years) | Yes, saved |
| m̄ | Average body mass, from your log | Yes, for this page only; not logged |
| LBM | Lean body mass, by the method chosen in Plan | Yes, saved; clear the box for the calculated one |
| TEI | Desired daily intake, from the plan on [Plan](plan.md) | Yes, saved for this page's bands; the plan itself doesn't change |
| p, b, k, q | The protein, fiber, fat and carbohydrate rules | Yes, saved |
| r | The share of its minimum below which a nutrient is Low (orange), 80% to start with. 100: any shortfall; 0: never | Yes, saved |

Sex and age are never guessed: until both are set, the page asks for them and shows no amounts.

The dropdowns under sex adjust the tables: pregnancy or breastfeeding, menstrual periods (iron), diet, omnivore or vegetarian (iron, zinc), and smoking (vitamin C). One that can't change your figures is hidden.

## How it calculates

| Nutrients | Rule |
|---|---|
| Protein | 1.8–2.2 g per kg of LBM; on the Lean gain goal, 1.6–2.2 g per kg of m̄ |
| Dietary fiber | 17 g per 1,000 kcal of TEI, up to 0.5 g per kg of m̄. When the first is higher, it is the only figure: at least that much |
| Fat | 20–35% of TEI, at 9 kcal/g |
| Carbohydrate | 30–50% of TEI, at 4 kcal/g |
| Amino acids | The RDA in mg per kg × m̄ |
| Vitamins, minerals, essential fats, water | Read from the reports' tables by age, sex, pregnancy and breastfeeding |
| Vitamin C, smokers | RDA + 35 mg |
| Iron | The table's figure for the age, or 18 mg with periods and 8 mg without if you say which (from 19 years); × 1.8 for vegetarians |
| Zinc, vegetarians | RDA × 1.5 |
| Sodium | Stay under the CDRR |
| Caffeine | Stay under 400 mg; 200 mg when pregnant or breastfeeding; under 18, 3 mg per kg up to that figure |
| Alcohol | 0 |

The first four rows are the app's starting rules. Fat is the published range; the other three differ from their linked sources, which give 2.3–3.1 g of protein per kg of lean mass (lean athletes on a deficit), 14 g of fiber per 1,000 kcal and 45–65% of intake from carbohydrate.

An adjusted vitamin C, iron or zinc is held at its upper limit.

## Reading the table

- **Min** and **Max**: the least to get and the most to have. Type your own in any box. Clear a box to stop tracking that end: it reads **Off**, and a nutrient with no minimum is never a gap. To track it again, type an amount; hover the box, or read **Ref**, for the calculated one. Protein, fiber, fat and carbohydrate change through their rules instead. Above the published limit, a box turns red.
- **Saved**: the amounts in force now, bold where Save would change them. "Suppl." and "retinol" mark a maximum that counts only supplements (and, except for magnesium, fortified food) or only preformed vitamin A.
- **Ref**: links to the report behind the figure. *RDA* covers 97–98% of healthy people. *Adequate Intake* is the same reports' figure where there are too few studies for an RDA.
- **Name**: hover (tap on a phone) for what the nutrient is and which foods are high in it.

## Your own nutrients and supplements

**Supplements**, under the table, lists what you take every day: change an amount, ➕ adds one (names are suggested as you type), 🗑️ asks, then deletes it at once. 💾 saves the list with the rest. Name one after an item in your [pantry](pantry.md), with its grams (`Tap Water`, 2400 g), and everything in that item's Micronutrients counts. A nutrient this page doesn't work out keeps its saved amounts when you Save; change them in `DRI_MICRO_JSON`, at `/setting/dri_micro_json/`.

## What it saves

`DRI_MICRO_JSON` in the Setting tab holds one entry per nutrient, keyed by its USDA FoodData Central name:

```json
{ "Magnesium, Mg": { "unit": "mg", "amount": 420, "max": 350, "maxFrom": "supplements", "kind": "floor" } }
```

| Field | Meaning |
|---|---|
| `amount` | The minimum; on a `ceiling`, the limit. Missing when you cleared it |
| `max` | The most a day, where there is one |
| `maxFrom` | The maximum counts only `supplements` or `preformed` vitamin A |
| `kind` | `floor` (get enough), `ceiling` (stay under) or `reference` (shown, not flagged); EPA and DHA always count as `floor` |
| `custom` | Which of `amount` and `max` you typed or cleared yourself |

The rules, with your own LBM and TEI, and their gram bands go in `TUNE_JSON`, with today's phase, and the conditions, low threshold (`nutrient_gap_pct`) and supplements in `PROFILE_JSON`; Save writes every condition shown, at its default too. Saving Plan recalculates the four bands on these rules. Sex, age and height are shared with Plan.

## Sources

- National Academies, Dietary Reference Intakes: [calcium, phosphorus, magnesium, vitamin D, fluoride (1997)](https://doi.org/10.17226/5776), [B vitamins and choline (1998)](https://doi.org/10.17226/6015), [vitamins C and E, selenium (2000)](https://doi.org/10.17226/9810), [vitamins A and K, trace minerals (2001)](https://doi.org/10.17226/10026), [energy, macronutrients, amino acids (2005)](https://doi.org/10.17226/10490), [water, chloride (2005)](https://doi.org/10.17226/10925), [calcium, vitamin D (2011)](https://doi.org/10.17226/13050), [sodium, potassium (2019)](https://doi.org/10.17226/25353)
- Protein: [Helms et al. (2014)](https://doi.org/10.1123/ijsnem.2013-0054); on Lean gain, [Iraki et al. (2019)](https://www.mdpi.com/2075-4663/7/7/154). Fiber: [Dietary Guidelines for Americans, 2020–2025](https://www.dietaryguidelines.gov/sites/default/files/2020-12/Dietary_Guidelines_for_Americans_2020-2025.pdf)
- Caffeine: [EFSA (2015)](https://doi.org/10.2903/j.efsa.2015.4102). Alcohol: [WHO (2023)](https://www.who.int/europe/news/item/04-01-2023-no-level-of-alcohol-consumption-is-safe-for-our-health)

## Limits

The tables are for healthy people from 1 year old. Illness, medicines, surgery, dialysis or a multiple pregnancy can change them, and the four bands use adult formulas that don't allow for growth, pregnancy or breastfeeding. Ask your clinician or dietitian. See the [disclaimer](../../README.md#disclaimer).

## Files

In `asset/script/`:

- `health-reference-table.js`: the reports' tables, their links and the calculation. No page code.
- `health-reference-macro.js`: the protein, fiber, fat and carbohydrate bands, shared with Plan's Save.
- `health-reference-note.js`: the hover text.
- `health-reference-intake.js`: the page.

`node test/app.mjs reference` tests it.

## Related

- [Plan](plan.md): the plan that gives LBM and TEI.
- [Today](today.md) and [Insight](insight.md): where the gaps show.
- [Paper](paper.md): Section 5 sets out the same rules with their equations and sources.
- [Health formulas](../reference/health-formula.md): how the bands are graded.
