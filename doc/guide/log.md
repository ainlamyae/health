# Log

[Docs](../README.md) › Guide

Log is the daily record, kept in the sheet's Physique tab: one row per day holding body mass, sleep, food and workout, which every Health page reads.

## At a glance

- **Address:** `/log/`; a day opens at `/log/<date>/`.
- **One row per day:** saving onto a day already logged merges into it instead of adding a second row.
- **🧮 Calculate:** prices Consumption and Workout into calories, macros, TEF, duration and burn.
- **Meals:** prepared food has its own page, [Meal](meal.md); its 📝 adds the ticked ones to a day here.
- **Without internet:** a day can wait on this device; see [Works offline](offline.md).
- **Stored, not recalculated:** Sleep, Deprivation and the day's BMR and body-mass figures are worked out once and saved.

## What it shows

- **Log table:** 28 days per page, newest first.

| Column | Meaning |
|---|---|
| Date | The day |
| m | Body mass (kg) |
| S | Hours slept (hover for bed and wake times) |
| SD | Sleep Deprivation Effect (kcal) |
| TEI | Total Energy Intake (kcal) |
| Pro, DF, Fat, Crb | Protein, dietary fiber, fat, carbohydrate (g) |
| TEF | Thermic effect of food (kcal), − as it leaves the body |
| τ | Active minutes |
| AEE | Activity Energy Expenditure (kcal), − as it leaves the body |

- **Today's row:** tinted green.
- **Log form:** four cards, always shown on every day: Day, Sleep, Consumption and Workout.
  - **Day:** Date and Body Mass, then what the mass comes to: m̄ (the rolling average ± the standard deviation of its readings), Δm (its measured change per day) and BMI, each against its desired figure (`70.9 ± 0.5 / 71 kg`) with its mark.
  - **Sleep:** Bed and Wake, then three bars that follow as you type, read against [Setting → Sleep](setting.md#sleep).
    - **Window:** bed to wake over the desired window (the green band). Green when both are on time, orange a little off, red further.
    - **Length:** hours slept over the desired hours.
    - **SD:** the Sleep Deprivation Effect; it needs a body mass and a profile.
  - **Consumption:** one food per line, with ingredient names suggested from Pantry as you type. Beside each line: its Amount, TEI, Pro, DF, Fat, Crb, TEF and source.
    - **Source:** ✅ for a Pantry match; otherwise `USDA` or `AI estimate (offline)`, with 💾 to save it to Pantry and ✏️ to fix it first.
  - **Workout:** one exercise per line, with names suggested from the Activity tab, keeping the amount (`36x row` → `36x Seated Row machine`). Beside each line: its Amount, Load, MET, τ, AEE and source.
    - **Load:** typed after the name, `30x Leg Press @110 lb`; 🧮 Calculate tidies it to `@+110lb`. Minus is help from the machine, `~` an estimate (`@~+90lb`), none is no load. Picking a suggested name on today's form adds its Load. Hover for its meaning.
    - **Source:** ✅ for an Activity match; **AI** for an AI-estimated MET (💾 save, ✏️ fix first); **Default** for MET 3.5.
- **Line by line:** the text box is on the left and each line's figures are level with it on the right, with one empty line to add the next.
  - **Yellow:** a line not saved yet, as any changed field is, until 💾. One added or edited since 🧮 Calculate also shows `—` until the next one. The Total is yellow with them, and after a line is removed. Typing a line back as it was clears it and brings its figures back. A Workout line Calculate can't read stays yellow.
  - **Long names:** wrap in full, and the row grows with them.
  - **Narrow screens:** figures wider than the space left scroll sideways; the names stay.
- **Range bars:** under each Total, on every device and every day, with nothing logged yet too: the Total over the calorie target, the protein, fiber, fat and carbohydrate bands, TEF, and the workout's minutes and calories (these need a body mass). The Total and its bar's figures are green when met, orange when partly met and red when missed; calories are purple when too low; carbohydrate is grey while under its band and red over it. Today, whatever is still short is blue.
- **A past day** is judged by the [phase](plan.md) it was under, not today's.
- **Estimation:** the home page's card for this day, worked out from the open form: BMR, M, D, Δm′, ETA.
  - **Marks:** the bars of Sleep, Consumption and Workout end in the same ones.
  - **Columns:** Name, Amount, Desire, Remain (Desire − Amount, blank once met), Unit and a mark: ✅ met, ⚠️ partly met or too low, ⏳ today and still short, ❌ missed.
  - **Δm′:** both Amount and Desire are D's in grams (÷ 7700 kcal/kg), so the row always reads as D does.
  - **No food logged:** D and Δm′ read what the body burned so far, as on the home page; neither has a colour or mark.
  - **ETA:** as it stood on that day: counted from its date, its rolling average m̄ and its phase. Today's is the home page's.
- **Micronutrient Gaps:** after Estimation, the nutrients this day falls short of, updated by Calculate; with nothing eaten, every minimum but what your supplements cover. The same rows as the home page's card, for one day.
- **🧬 Micronutrient:** a day's real nutrient totals: Nutrient, Amount, Supp / day, Ideal / day, then the unit once.

## Actions

- **➕ Add:** opens a blank day form.
- **📍 Today:** opens today's row, or a new form dated today.
- **🧬 (header):** nutrient totals over a range (1d, 1w default, 1m, 3m, 6m, 1y, All), as **Daily Micronutrient**: Level, then Avg, Supp and Ideal, all per day, and the unit once at the end.
- **Row actions:** ✏️ Edit, 📋 Duplicate, 🧬 Micronutrient, 🗑️ Delete.
- **📷 Scan:** pick a meal photo; the AI lists the foods with portions, appends them to Consumption and runs Calculate.
- **🧬 (form):** the day's Micronutrient view; the day must be saved first.
- **🧮 Calculate:** prices both text boxes and tidies them.
  - **One click:** it repeats until the text stops changing, so a second click changes nothing.
  - **Consumption:** merges duplicate lines, sorts by calories (highest first) and capitalizes names; uncombined lines stay as written.
  - **Merged lines:** their priced rows are summed, never looked up again (`50g Rice` twice → one `100g Rice` row at both rows' kcal).
  - **Workout:** merges lines for the same exercise, load and unit, sorts by burn and title-cases names; a line it can't read stays as typed and is named in the toast.
  - **Known foods:** when every line is a typed weight or count of a food in Pantry, no AI key is needed.
  - **Unknown foods:** priced from USDA, else by the AI; unknown exercises get an AI-estimated MET.
  - **Emptied Consumption:** clears the Breakdown and the totals it wrote; totals typed without a Breakdown stay.
  - **Toast:** one line, ⚠️ warnings first, then the rest (`🔗 1 combined.`, `2 new.`), and `♻️ 4 reused.` last.
- **Form buttons:** 📷 🧬 🧮 💾 ❌.
  - **❌ without saving** leaves the row as it was; to keep both, 📋 Duplicate first.
- **💾 Save:** writes the day; on a day already logged, the first Save merges that row into the form and the second commits.
- **Bulk 🧮 Calculate:** tick rows and it appears left of 🧬 📍 📝 in the bottom bar; recalculates those days at once, reusing priced lines, as one undo.
  - **Same as the form:** same settled result, one AI call for every unknown exercise, and workouts skipped until the Activity catalogue has loaded.
- **Search:** filters by date, consumption, breakdown or workout.

## Rules & calculations

- **Scaling groups:** wrap lines in `( … )/n` or `( … )*n` to share or multiply a portion; Calculate writes back the scaled lines.
- **Line sums:** `+ - * /` (or `×`) on one food's line work out first: `300-100g Chicken` and `300g Chicken - 100g Chicken` both become `200g Chicken`; mixed weights add in grams. A result of 0 or less, or two different foods, stays as typed.
- **Split amounts** (`4/3g Onion` or a group): rounded so one step hides at most 2 kcal (`CONSUMPTION_ROUNDING_KCAL`): `1g Onion`, `1.5g Oil`, `0.33x Egg`; 1 decimal for a food not in Pantry, and never down to 0.
- **Amounts in grams:** a counted food is stored by its Pantry gram figure (`31g (1 scoop)` → `31g`).
- **Consumption is the reference:** Calculate first lines the Breakdown up with it, so each row's amount is the line's.
  - **Typed weight:** `5g Coffee` is 5 g, never the AI's guess of a cup, nor 5 servings of a counted row (`200g Egg` on `50g (1x)` is 200 g).
  - **Pantry units:** a unit the Pantry Amount names counts servings (`2 cup Coffee` on `5g (1cup)` is 10 g).
  - **Bare number:** on a counted row it is that many (`3 eggs` → `3x Eggs`), whatever the AI counted.
  - **Typed macros:** `100kcal 5p Bar` stays as typed; those numbers stand on every re-run, and beat the Pantry row's fiber, fat and carbs.
  - **✅ rows:** repriced from Pantry as it is now, so an edited food updates every recalculated day; an anchored line keeps its kcal and gets new grams.
- **Pricing:** other lines keep their saved numbers (rescaled to the line's grams) until their text changes; a food added to Pantry later turns ✅ on the next Calculate.
- **AI pairing:** each AI food is matched to your line by name, not by position, so a reordered reply can't swap amounts.
- **Total:** Calories In is the sum of the rows shown, so it never shifts by 1 on a re-run.
- **Burn:** each day uses its own body mass, else the latest earlier one.
- **Duration:** active time only; rest and transitions are left out.
- **Meals:** rows of the same tab with no date; Log leaves them out.
- **Stored figures:** a changed profile or BMR setting rewrites every day's figures in one request.
- **Short of desire:** saving today while Δm′ is short says by how many grams in the Saved toast, and briefly tints its Estimation row.
- **Confetti:** saving today's body mass drops confetti when m̄, the rolling average, is closer to the healthy body mass than it was yesterday; one reading alone doesn't count.
- **Formulas:** see [Health formulas](../reference/health-formula.md).

## Data

- **Physique tab:** Date, Body Mass, Derived, Bed, Wake, Sleep, Deprivation, Consumption, Breakdown, TEI, Protein, Dietary Fiber, Fat, Carbohydrate, TEF, Workout, Duration, AEE.
  - **Matched by header name,** so you can reorder columns; your own extra columns and formulas are never touched.
  - **Derived:** JSON of the day's BMR_mif, BMR_kat, BMR_cal, BMR_adp and m, BMI, m_avg, m_d.
- **Nutrition and Activity tabs:** looked up by Calculate.
- **Browser:** AI exercise guesses are kept in `localStorage` (`health_activity_guesses`).
- **Columns in full:** see [Data model](../reference/data-model.md).

## Code

| File | Role |
|---|---|
| `asset/script/health-physique.js` | Table, form, save, stored figures, micronutrient views |
| `asset/script/health-physique-breakdown.js` | Consumption pricing and tidy-up; each line beside its figures |
| `asset/script/health-physique-estimator.js` | USDA and AI food estimates |
| `asset/script/health-activity-estimator.js` | AI exercise estimates |

## Related

- [Today](today.md): today's figures from this log.
- [Pantry](pantry.md) and [Activity](activity.md): the catalogues Calculate reads.
- [Insight](insight.md): the Micronutrient mode uses the same nutrient tables.
- [DRI](dri.md): sets each nutrient's Ideal / day.
