# Insight

[Docs](../README.md) › Guide

Insight sends a chosen slice of your Health data to an AI model and shows its read, with seven modes for different questions.

## At a glance

- **Address:** `/insight/`; each mode is its own page (`/insight/plan/`).
- **Seven modes:** Plan, Wellness, Food, Micronutrient, Activity, Protein, Pattern.
- **Preview first:** a mode shows exactly what would be sent; 🤖 Send to AI sends that same data.
- **Your own key:** uses Groq or OpenRouter, whichever is picked in Setting → AI.
- **Stale badge:** a mode last generated more than 30 days ago shows a red `<days>d` badge on its tile.

## What it shows

- **Range card:** 1w (default), 1m, 3m, 6m, 1y, All, each ending today; picking one reloads the open mode.
- **Insight card:** the seven mode tiles.
- **Ask card:** an optional question box and a **Prompt template** dropdown.
  - **Prompt template:** the full system prompt and user message, with on-screen data shown as `[data shown above]`.
- **Data card:** the data the mode will send, as lines or a table.
- **Response card:** the AI's answer, with when it was generated, and the phase if that one has ended.

| Mode | What it sends | What it asks |
|---|---|---|
| Plan | Tune's saved plan, its equations and DRI's, the worked figures, plus Wellness's data for the range | Is the plan feasible, given what is actually logged? |
| Wellness | The range's averages against the equal-length period before it | How is it going, and what to change? |
| Food | Ingredients eaten, grouped by Group, with Calories, Protein, Fiber, Fat, Carbohydrate and TEF | What to eat more or less of |
| Micronutrient | Real nutrient totals from each ingredient's USDA panel, against ideal daily amounts | Which nutrients fall short |
| Activity | Rep volume against the period before, routine activities, and each muscle group with its exercises | Which muscles are neglected |
| Protein | Each tracked ingredient's desired protein share against what was eaten | How well eating matched the rotation |
| Pattern | Per-period averages (phase, m, Δm, ΔM, BMRs, SD, macros, AEE by type, D, Offset) | Which habits line up with what each phase's goal wants and a higher BMR |

## Actions

- **Pick a range, then a mode tile:** loads that mode's data; nothing is computed before a tile is clicked.
- **Type a question:** optional; it is added to the prompt.
- **🤖 Send to AI:** sends the previewed data and shows the answer; the button stays off until a mode is loaded.
- **Pattern: period length:** an editable row above the table, starting at Tune's L_p; changing it re-splits the periods.
- **Micronutrient: hover a nutrient's name:** lists the ingredients that gave it; on a phone, tap the dotted name.
- **❌ Close:** leaves the page.

## Rules & calculations

- **Profile block:** every mode sends age, sex, height, body mass with healthy body mass, and BMI; Plan sends its own inputs first.
- **Phases:** every mode sends a `PHASES:` block with the current [phase](tune.md)'s goal, start, day number and desired figures.
  - **Earlier phases:** one the range reaches into (or, in Wellness, Plan and Activity, the period before it) is listed with its dates, its desired figures and what changed.
  - **Averages per phase:** Wellness and Plan give each phase its own averages beside its own desired figures; the whole-period averages then have none. Activity gives each phase's reps, with a weekly rate.
  - **Short phases:** one with under 7 days in the range is marked too few to judge.
  - **Instructions:** the AI advises for the current goal, judges past days by their own phase, and doesn't call a change the new phase asks for a decline.
- **Coverage:** where only some days are logged, the prompt says `[only N/M days logged]`.
- **Plan:** read from saved settings and m̄, not Tune's unsaved boxes, using the same functions as Tune.
  - It asks for **Verdict / What works / Risks / Do this / Avoid this**.
- **Food:** groups sorted by calories, `Unclassified` last; the table ends with Total, Avg/day and Ideal/day rows, thousands separated by commas.
  - **Avg/day:** divides by the days that have calculated data, not the range's calendar length.
- **Micronutrient:** sums real panel data only, so coverage is partial; the AI is told a missing nutrient is not a zero.
  - **Daily supplements:** each of your daily supplements is added once per logged day, shown as **Supp / day**. List them in [DRI](dri.md).
  - **Gaps:** a nutrient under the share of its Ideal / day set on [DRI](dri.md) (80% to start with) is low (orange bar and text), and very low (red) under half; running over is never flagged.
  - **Level:** a bar of the average against its ideal, full at 100%; empty for a limit and for a nutrient with no ideal.
  - **Order:** Very low rows, then Low ones, above a divider; then Nutrition Facts lines, then nutrients with an ideal, then the rest, each alphabetical. The 🧬 Micronutrient views on Physique use the same order.
  - **Hidden:** a nutrient at 0 with no ideal figure is left out.
- **Activity:** minutes are net active time, so the AI judges training by reps and muscle coverage, not time.
- **Protein:** uses the same figures as Protein Source Rotation, largest shortfall first.
- **Pattern:** periods with no logged day are left out of the prompt.
  - **Phase:** periods are counted back from each phase's last day, so none mixes two phases; the days left over at a phase's start get no row.
- **Ideal / day:** the amounts saved on [DRI](dri.md), as `min~max` where there is a maximum; until then the FDA Daily Values, for a general adult.
- **Units:** shown once, in each row's last column; numbers keep at most 4 significant digits (1000+ whole), an Ideal in another unit is converted, and a missing value is a blank cell.
- **Safe output:** the answer is shown as plain text, never as HTML.

## Data

- **Physique, Nutrition and Activity tabs:** the logged days, ingredients and exercises for the range.
- **Setting tab:**
  - read: `TUNE_JSON`, `PROFILE_JSON`, `DRI_MICRO_JSON` and `AI_JSON`;
  - written: each mode's last answer and time (`INSIGHT_<MODE>_JSON`, with `LAST_RESULT` and `LAST_GENERATED_AT`).
- **Columns and keys in full:** see [Data model](../reference/data-model.md) and [Configuration](../development/configuration.md).

## Code

| File | Role |
|---|---|
| `asset/script/health-insight.js` | Range, mode tiles, preview, send, badges (`INSIGHT_MODES`) |
| `asset/script/health-insight-phase.js` | The phase block and instructions every mode sends |
| `asset/script/health-insight-plan.js` | Plan |
| `asset/script/health-insight-wellness.js` | Wellness |
| `asset/script/health-insight-food.js` | Food |
| `asset/script/health-insight-micronutrient.js` | Micronutrient totals and gaps |
| `asset/script/health-insight-activity.js`, `health-insight-protein.js`, `health-insight-pattern.js` | Activity, Protein, Pattern |
| `asset/script/health-nutrient-desired.js` | Ideal daily amounts and gap severity |

## Related

- [Tune](tune.md) and [DRI](dri.md): the plan and bands the Plan mode sends.
- [Log](log.md): the 🧬 Micronutrient views share this table.
- [Today](today.md): Micronutrient Gaps uses the same gap rule.
- [Configuration](../development/configuration.md): AI keys and provider.
