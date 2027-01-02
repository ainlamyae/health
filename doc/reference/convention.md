# Conventions

[Docs](../README.md) › Reference

The one name, unit and format each thing uses everywhere in Health.

## At a glance

- **Body mass, never weight:** for the body; an exercise's load is **Load**.
- **Goal words:** the body-mass goal is **healthy**; every other goal is **desired**; no other word for a goal.
- **Hover format:** `label (definition): number unit`, with a sign on negatives only.
- **Dates:** stored and typed as `YYYY-MM-DD`; shown as `YY-MM-DD` in tables and on chart axes.
- **Thousands:** separated by commas wherever a figure is shown (`1,824 kcal`): cards, tables, chart axes and hovers, messages (`withCommas`, ui-helper.js). Plain in boxes you type in, the sheet and AI prompts.
- **Units:** standard symbols only (`g`, `mg`, `µg`, `IU`, `kcal`).

## Wording

- **Body mass:** the body has body mass, in text, labels, keys and ids.
- **Phase:** a dated entry in Plan; its **Goal** is Fat loss, Maintenance, Lean gain or Recomposition.
- **Healthy:** the body-mass goal (`body_mass_healthy_kg`, Healthy Body Mass, healthy BMI band).
- **Desired:** every other goal (desired intake, desired sleep, `SLEEP_DESIRED_HOURS`, Weekly Desired).
- **Load:** an exercise's dumbbell or machine load; the Activity tab's header can stay `Weight`.
- **Physique labels:** form labels match sheet headers: **Bed**, **Wake**, **Sleep**, **Deprivation**.
- **Log and Add:** **📝 Log** sends ticked foods or activities to today's day; **➕ Add** opens a blank form.
- **Panel headings:** one word: **Activity**, **Pantry**, **Chart**.
- **Search boxes:** read `🔍 Search`; what each one searches is its hover title.
- **Button names:** pages and docs use the app's own names, emoji included (💾 Save, 🧮 Calculate).
- **Tab names:** live only in `CONFIG.SHEETS` (`config.js`), so renaming a tab is one line.

## Abbreviations

| Short | Long | Unit |
|---|---|---|
| m | Body Mass | kg |
| m̄ | L_p-day average body mass | kg |
| BMI | Body Mass Index | kg/m² |
| TEI | Total Energy Intake (Calories In) | kcal |
| τ | Active time, net of rest | min |
| AEE | Activity Energy Expenditure (Calories Out) | kcal |
| TEF | Thermic Effect of Food | kcal |
| SD | Sleep Deprivation Effect | kcal |
| D | Balance (daily energy balance; negative is a deficit) | kcal |
| Δm | Changed Mass | g/day or kg/week |
| DF | Dietary Fiber | g |
| LBM | Lean Body Mass | kg |

## BMR names

| Key | Definition |
|---|---|
| `BMR_mif` | Mifflin-St Jeor BMR |
| `BMR_kat` | Katch-McArdle BMR |
| `BMR_cal` | Calibrated BMR |
| `BMR_adp` | Adapted BMR by t |

- **Same five names:** in the Log form, Estimation card, Plan, Derived cell and every hover.
- **One shown:** where only one BMR appears (Estimation, Caloric Intake, Calorie Balance), it is the one selected in Plan.

## Units

- **Symbols:** `g`, `mg`, `µg`, `IU`, `kcal`; never USDA's `G`, `MG`, `UG`.
- **Everywhere:** forms, tables, Insight and the sheet itself.
- **Body mass:** stored in kg; its rate of change shows as g/day.

## Dates and times

- **Stored and typed:** `YYYY-MM-DD` (`2026-10-04`) in the sheet and every form field.
- **Shown:** `YY-MM-DD` (`26-10-04`) in tables, chart axes and chart hovers, via `shortYearDate`.
- **Chart x axes:** every dated chart uses `datedCategoryXScale`: eight evenly spaced `YY-MM-DD` ticks at 45°.
- **Word dates:** heatmap month labels only, via `wordDate`: `Aug 26`.
- **Times:** `HH:MM`, 24-hour.

## Chart hovers

| Rule | Example |
|---|---|
| `label (definition): number unit` | `TEI (Total Energy Intake): 829 kcal` |
| Sign only on negatives | `D (Balance): -420 kcal`, never `+180` |
| L_p-Day Average is an amount, no `/day` | `1309 kcal`, `134 g`; sleep averages are clock times |
| L_p-Day Trend is a slope, always `/day` | `-71 g/day` |
| Same name everywhere | One series keeps one label across every chart, tile and legend |

- **Legends:** name entries in words (`Healthy Body Mass`, `Mifflin-St Jeor BMR`); hovers keep the symbols.

## Related

- [Design system](design-system.md): colours, type, spacing, tables, buttons, charts.
- [Health formulas](health-formula.md): every Health formula, constant and default.
- [Data model](data-model.md): every sheet tab, column by column.
