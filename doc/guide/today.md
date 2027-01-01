# Today

[Docs](../README.md) › Guide

The Today cards show the day's energy budget, macros, activity, sleep and progress toward the healthy body mass.

## At a glance

- **Where:** on the home page (`/`), under the tiles.
- **Cards** (their order and which show are yours to pick on [Display](setting.md)): Progress, then Body Mass, full width under the icons; Sleep, Consumption and Activity beside Summary; Micronutrient Gaps, full width, last.
- **Colours:** a value reads green when it is on the right side of its desired figure, red when not, orange when partly met or when body mass moves too slowly or too fast, blue when it is today's and can still be met, and plain when nothing is logged.
- **Same maths as the charts:** each card uses the same desired figures as the chart of the same name, so the two can't disagree.
- **Log reminder:** the Log tile shows a **Today** badge until today has a Physique row, every day of the week.
- **Weigh reminder:** once the newest body-mass reading is L_p days old, the tile shows **Weigh** and Chrome notifies once a day if allowed; **Today** wins the one slot.

## What it shows

- **Summary:** today's whole energy budget, top to bottom; each row reads `today / desired unit`.

| Row | Meaning | Example |
|---|---|---|
| m | The latest reading, against the healthy body mass ± the glycogen + water swing | `80.9 / 70 ± 1.9 kg` |
| m̄ | The L_p-day rolling average, against the healthy body mass | `80.6 / 70 kg` |
| Δm | Measured change per day: the slope of the smoothed body-mass trend, against the desired weekly fat loss ÷ 7 | `-108 / -101 g` |
| BMI | BMI of m̄ against the BMI of the healthy body mass | `27.9 / 24.2 kg/m²` |
| TEI | Total Energy Intake against the desired intake | `706 / 1335 kcal` |
| TEF | Thermic effect of food (digestion), against the TEF the desired intake would cost | `-118 / -167 kcal` |
| AEE | Activity Energy Expenditure against the desired activity burn | `0 / -358 kcal` |
| SD | Sleep Deprivation Effect against 0 (a full night costs nothing) | `16 / 0 kcal` |
| BMR_… | The one BMR picked in Plan, named by its key (`BMR_mif`, `BMR_kat`, `BMR_cal` or `BMR_adp`) | `-1648 kcal` |
| M | Maintenance (BMR + AEE): today's, then with the desired AEE | `-1648 / -2003 kcal` |
| D | The day's net energy balance against the desired balance | `-1058 / -852 kcal` |
| Δm′ | Calculated change: D as fat mass (D ÷ 7700 kcal/kg), against the desired D converted the same way | `-137 / -111 g` |
| ETA | Days to the healthy body mass and the arrival date, as on the Progress card; **In band** / **Out of band** on Maintenance and Recomposition | `102 days (2027-01-27)` |

- **Not logged yet:** an empty day reads as 0 against its desired figure (`0 / 2100 kcal`), not `—`; with no food logged, TEI, TEF and D have no colour.
- **Row hovers:** each row's tooltip spells out its short label.
- **Consumption:** the same bars as on the day's [Log](log.md) form, one to one: **Cal** (calories), **Pro** (protein), **DF** (dietary fiber), **Fat**, **Crb** (carbohydrate) and **TEF** (thermic effect of food), each against its desired figure or range (`53 / 112~154 g`), which is marked on the bar. Every bar ends a quarter past its maximum. Hover or tap a row for what is still to go.
- **Activity:** **Cardio**, **NEAT** and **Strength**, each as `N min (-N kcal)`; informational only, so never coloured.
- **Sleep:** the Log form's three bars: **Window** (bed–wake over the desired one, in hours: `3-10.5 / 0.5-9.5` is 3:00-10:30 over 0:30-9:30; hover for the clock times), **Duration** and **SD**, against [Setting → Sleep](setting.md#sleep).
- **Progress:** titled with today's goal, `Progress (Maintenance)`; two bars from the first body-mass reading, one on Maintenance and Lean gain.
  - **Body-mass bar:** kg lost or gained, whichever happened, and kg left, both from m̄ (the rolling average), marked every 2 kg; the bubble shows m̄ (`80 kg`) at the end of the fill, and a hollow diamond (◇) marks the latest reading. A reading past an end of the bar isn't drawn.
  - **Time bar:** days elapsed and days ahead, marked every 4 weeks, ending at the projected arrival date.
  - **Fill colour:** blue on Fat loss, however far the goal; a wrong-direction bar is red. Lean gain's dot goes from green on the target rate to red at its ends.
  - **Note:** a line appears under the bars only when there is no forecast: reached, no change, wrong direction or levelling off.
  - **Reached:** a toast offers **Maintenance** once a day; only a tap saves it.
- **Progress by goal** (Plan → Goal), each with its own labels from the first day, before there are readings:
  - **Maintenance:** how long the rolling average has stayed inside the band, today included and whenever the phase began (`12 days in band`, or `out of band`), beside the title; then today's mass (or `Latest, 31 Dec`) and the rolling average ± the standard deviation of its readings (`70.9 ± 0.5 kg`).
    - **Bar:** the pale part is the glycogen band, the healthy body mass minus and plus the glycogen swing (`min 69.1`, `72.9 max`); the solid part runs from the lowest to the highest reading of the rolling window, today's included, each written above its end, or as one label when they are close; the line is the healthy body mass.
    - **Red:** a reading outside the band widens the bar, and that part is red; the average is red only when it is itself outside.
  - **Recomposition:** the same bar around the mass it holds. Under it, **weeks in range** counts, of the last 8 weeks ending today, those whose average m̄ sat inside the band, so one day outside doesn't undo a week; the lower bar fills with them. Weeks before this goal began aren't counted, and a week without a reading isn't in range.
  - **Drift:** on both, a **drift** warning replaces the flat-trend one.
  - **Lean gain:** no target mass, so the dot shows the measured rate (m̄'s change over 28 days, %/week) on 0 to 2× the **target rate**; no time bar.
- **Body Mass:** the last year's readings as a line, a dot on the latest, and the healthy body mass dashed, one line for each phase, broken on the day the next phase starts and coloured by its goal: Fat loss blue, Maintenance green, Recomposition yellow, Lean gain purple; no axes or figures. As tall as Progress. The full chart is on [Chart](chart.md).
- **Micronutrient Gaps (Week):** every nutrient whose last-week average (supplements included) is low (orange) or very low (red), furthest short first, with the Micronutrient page's bar, full at the ideal.
  - **One day's own gaps:** the same card is on each day's Log form.
  - Shown as `average / ideal unit` (`0.006 / 1.6 g`), largest shortfall first, in two columns (one on a phone).
  - Reads **None** (all met) when there is no gap, and **no logged days** when the week is empty.

## Rules & calculations

- **Δm vs Δm′:** Δm is measured on the scale; Δm′ is worked out from the day's calories. The prime keeps them apart.
- **TEF:** the day's measured TEF if its macros are known, else the TEF share of intake set in Plan.
- **D:** TEI − BMR − AEE − TEF + SD, the same balance the Calorie Balance chart plots for each day.
- **SD colour:** green at 0, through amber to red as the short night costs more.
- **Green or red by goal:**
  - **m, BMI and Δm on Fat loss:** judged by pace until the healthy mass is reached: green when losing at a safe pace, orange when flat (under 30% of the planned pace, either way) or above 1.1% of body mass a week, red when gaining.
  - **TEI:** green within 30% of the desired figure (Plan's **low**), red further over, blue further under, as the day isn't over; on a past day's Log that is purple.
  - **D:** the colour of TEI when that isn't green. Else, on a cut, green at or under the desired figure; on a bulk, at or over it. Missing it by no more than the intake tolerance (± 150 kcal) is still green.
  - **TEF:** green at or over the desired figure, whatever the goal: food that costs more to digest is no miss. Under it, red on a cut; on Maintenance and Recomposition only past the intake tolerance.
  - **AEE and Sleep Duration:** as their charts: green from 85% of the desired figure, orange from 30%, red under that.
- **Macro bands:**
  - **On the card:** blue under the floor, as the day isn't over; green in the band. Over the ceiling, Pro, DF and Fat stay green and Crb turns red.
  - **On a day's [Log](log.md) form:** the same today. On a past day Pro, DF and Fat are red under the floor, and Crb is muted.
- **BMR:** read from today's stored Physique row (or the latest earlier one); a BMR not yet known falls back to the plain equation.
- **ETA:** "arrival" means the rolling average m̄ reaching the healthy body mass; m̄ already smooths out water-heavy days.
- **Formulas:** see [Health formulas](../reference/health-formula.md).

## Data

- **Physique tab:** Date, Body Mass, Derived, Bed, Wake, TEI, Protein, Dietary Fiber, Fat, Carbohydrate, TEF, Workout, Duration, AEE.
- **Nutrition tab:** each ingredient's Micronutrients panel, for the Micronutrient Gaps card.
- **Setting tab:** today's phase and the plan's settings (`PLAN_JSON`), the daily amounts saved by DRI (`DRI_MICRO_JSON`), and your supplements (`PROFILE_JSON`).
- **Columns in full:** see [Data model](../reference/data-model.md).

## Code

| File | Role |
|---|---|
| `asset/script/health-chart.js` | Fills the four cards (`setStatusEnergyTile`, `consumptionFigures`) and Micronutrient Gaps (`renderTodayMicronutrientGaps`) |
| `asset/script/health-chart-projection.js` | Progress bars and the forecast behind ETA |
| `asset/script/health-physique.js` | Physique data and the **Today** badge |
| `asset/script/health-math.js` | Desired figures, m̄, energy balance |

## Related

- [Chart](chart.md): the same figures day by day.
- [Plan](plan.md) and [DRI](dri.md): where every desired figure is set.
- [Log](log.md): logging the day.
- [Navigation](navigation.md): the tiles under these cards.
