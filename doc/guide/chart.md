# Chart

[Docs](../README.md) › Guide

The Chart page plots every logged day against the plan: body mass, pace, calories, macros, activity, sleep and rotation.

## At a glance

- **Address:** `/chart/`. ❌ goes home, and every chart reads the Physique tab, one row per day.
- **One range for all:** 1w, 1m (default), 3m, 6m, 1y, All, each ending today; every chart redraws together. The Rotation cards name it in their heading, here and on Pantry, Activity and Workout: `Activity Rotation (Month)`.
- **Each day by its own phase:** desired figures, bands and colours are those of the [phase](plan.md) in force that day, so a new phase never recolours the days before it.
- **Graded colours:** bars and dots are coloured by how close the day came to its desired figure, in five grades.
- **Averages:** each average line smooths over Plan's period length L_p and is named for it (L_p = 7 reads **7-Day Average**).

## What it shows

- **Daily Progress:** a calendar heatmap (rows Monday to Sunday, one block per month), each day coloured by its intake against that day's desired intake: dark green on it, fading to light green toward 30% either way (On target), purple further under (Too low), red further over (Too high), and blue for today while it is still under (In progress). The card is as tall as its circles, which shrink over a longer range.
  - **Hover:** `26-10-04: 1,650 of 1,824 kcal desired, 10% under · On target`, then the day's Balance; a day with no calories logged is an empty circle.
- **Body Mass:** one dot per reading joined by a thin grey line, with the L_p-Day Trend over them.
  - **Axes:** kg on the left, BMI (kg/m²) on the right.
  - **Overlays:** Healthy Body Mass (cyan marks), Healthy BMI (20–25) band, Calorie Trend, Glycogen + Water Swing and Muscle Loss.
  - **Calorie Trend:** body mass walked forward from logged calories alone; its gap to the trend is water, glycogen or missed logging.
  - **Hover:** the reading, BMI, Δm (Changed Mass) in g/day and the Calorie Trend with its slope.
- **Safe Pace:** the two "too harsh a cut" checks Plan makes, read off what actually happened.
  - **Weekly Loss** (left axis, %/wk): the trend's weekly change as a % of body mass.
  - **Deficit vs BMR** (right axis, % BMR): each day's (BMR − intake) ÷ BMR as faint dots, plus its L_p-Day Average.
  - **Zones:** Safe (green) up to the 1 %/wk = 20 % line, Too Fast (red) above, Gaining (amber) below 0.
- **Calorie Balance:** each day's balance D as a bar against the desired balance, with a grams-of-fat twin axis.
  - **Hover:** TEI, the BMR picked in Plan, AEE, TEF and SD (0 when none), then D and the L_p-Day Average.
- **Caloric Intake:** protein, dietary fiber, fat and carbohydrate as stacked kcal, scaled so the stack equals the day's TEI.
  - **Over it:** a graded TEI dot, the L_p-Day Average, the desired cap and a cap at the BMR picked in Plan. The dot has Daily Progress's colours, so its legend isn't repeated here.
  - **Hover:** `Protein: 480 kcal (120 g)` per segment.
- **Protein, Dietary Fiber, Fat and Carbohydrate Intake:** daily grams against a shaded desired band; grams on the right axis, kcal on the left.
- **Physical Activity:** stacked minutes per activity type (Strength, Cardio, NEAT, …) with a graded burn dot per day.
- **Sleep:** a floating bar from bed to wake per night on a clock axis (right), graded by hours ÷ that day's desired sleep.
  - **Deprivation Effect dot** (left axis, kcal): green at a full night, through amber to full red at 60 kcal/day.
  - **L_p-Day Average Bed & Wake:** two smoothed clock-time lines.
- **Protein Source Rotation:** one bar per Pantry Group: protein eaten in range, stacked by ingredient, with a red tick at its desired share.
  - **Donut:** reference Protein % (outer), last 4 weeks, last week (inner).
- **Activity Rotation:** one bar per Activity Group: sessions logged in range, with a red tick at its Weekly Desired scaled to the range.
  - **Donut:** Weekly Desired split (outer), last 4 weeks, last week (inner); bars coloured by Category.

## Actions

- **Range:** pick 1w, 1m, 3m, 6m, 1y or All; All starts at the first logged Physique day.
- **Legend switches:** click any legend entry to hide that series; click again to bring it back.
  - **One entry per graded series:** its grades (Beat, Met, Near, Short, Missed desired; Within, Over, Under desired; Toward, Away from desired) share one entry with a swatch of all their colours, and hide together.
  - The axes refit to what is still shown, and hidden entries stay hidden across range changes until reload.

## Rules & calculations

- **Grades:** each day's ratio (actual ÷ desired) picks a grade; colours blend smoothly between grades.

| Grade | Ratio from |
|---|---|
| Beat desired | 1.10 |
| Desired met | 0.85 |
| Near desired | 0.60 |
| Short of desired | 0.30 |
| Missed desired | below 0.30 |

- **Too low, Too high:** a finished day over 30% under its desired intake is purple, and a day over 30% over it red, on Daily Progress, Caloric Intake, Calorie Balance, Log, Home and Insight alike. Set the 30% in [Plan](plan.md) (**low**). A day logged only in part can be too low.
- **In progress:** today is blue, never red or purple, while it can still be met.
- **Lift:** a day is lifted to one grade under its L_p-Day Average's grade, so one off day in a good stretch reads as a dip.
  - The average behind the grades starts again with each phase.
- **Band colours:**
  - **Protein:** red under the band, green in it, darker green over it (a ceiling, not extra credit).
  - **Dietary Fiber:** red under the band, green in it, lighter green over it.
  - **Fat:** red under, green in, lighter green over (still within healthy limits).
  - **Carbohydrate:** muted under the band (not a deficiency), green in it, red over it.
- **Bands:** set on [DRI](dri.md).
- **No band saved yet:** Fat falls back to 65 g and Carbohydrate to 275 g (USDA reference values).
- **SD:** added to the balance, never subtracted, since a short night shrinks a deficit and grows a surplus.
- **Trend:** an exponential moving average over L_p days, run on the full history then cropped to the range.
  - It restarts after a gap of more than 14 days without a reading.
- **Shared dates:** every dated chart uses one date list and eight evenly spaced gridlines, so dates line up down the page.
- **Rotation shares:** each ingredient's Protein % is scaled so the tracked ones add to 100 %, then taken of the top of the protein band.
- **Sessions:** a day counts as a session for every Activity Group its Workout touches.
- **Hovers:** every line reads `label (definition): number unit`, with a sign only on negatives.
- **Formulas:** see [Health formulas](../reference/health-formula.md).

## Data

- **Physique tab:** every column; see [Log](log.md).
- **Nutrition tab:** Group and Percent, for Protein Source Rotation.
- **Activity tab:** Category, Group and Weekly Desired, for Physical Activity and Activity Rotation.
- **Setting tab:** the plan saved by [Plan](plan.md) and the bands saved by DRI.
- **Columns in full:** see [Data model](../reference/data-model.md).

## Code

| File | Role |
|---|---|
| `asset/script/health-chart.js` | Range, grades, shared dates; draws every chart (`renderHealthCharts`) |
| `asset/script/health-chart-body-mass.js` | Body Mass |
| `asset/script/health-chart-safe-pace.js` | Safe Pace |
| `asset/script/health-chart-energy-balance.js` | Calorie Balance |
| `asset/script/health-chart-intake.js` | Caloric Intake |
| `asset/script/health-chart-protein.js`, `-fiber.js`, `-fat.js`, `-carb.js` | The four macro charts |
| `asset/script/health-chart-activity.js`, `health-chart-sleep.js` | Physical Activity and Sleep |
| `asset/script/health-chart-heatmap.js` | Daily Progress |
| `asset/script/health-chart-protein-rotation.js`, `health-chart-activity-rotation.js` | The two Rotation charts |
| `asset/script/chart-base.js` | Shared chart helpers, legend switches |

## Related

- [Today](today.md): the same figures for today only.
- [Plan](plan.md): sets the plan and L_p; [DRI](dri.md) sets the macro bands.
- [Pantry](pantry.md) and [Activity](activity.md): each carries a copy of its Rotation card.
- [Design system](../reference/design-system.md): chart colours and conventions.
