# Data model

[Docs](../README.md) › Reference

Every tab of the Google Sheet behind Health, column by column.

## At a glance

- **One sheet per user:** **Create my Health sheet** makes it, with all four tabs; tab names live only in `CONFIG.SHEETS` (`config.js`).
- **Starter rows:** foods, exercises and setting names come from `asset/data/starter.json`.
- **Tabs:** Physique (one row per day), Nutrition (ingredients), Activity (exercise catalogue), Setting.
- **Other tabs:** a sheet shared with another app can hold more; Health neither reads nor changes them.
- **Read and write rules:** typed text stays as typed, columns found by header, appends after the last data row; see [Data access](../development/data-access.md).

## Tab index

| `CONFIG.SHEETS` key | Tab | Used by |
|---|---|---|
| `PHYSIQUE` | `Physique` | Every chart, card and Insight mode |
| `NUTRITION` | `Nutrition` | Pantry, 🧮 Calculate |
| `ACTIVITIES` | `Activity` | Activity, Workout, MET prices |
| `SETTINGS` | `Setting` | Every setting key |

## Physique

- **Rows:** one per date; saving onto a logged date merges into that row instead of adding one.
- **Meals:** a row with a blank Date is a prepared meal, shown on the [Meal](../guide/meal.md) page and left out of Log, every chart and Insight. Only Consumption, Breakdown and their totals are filled.
- **Columns by header:** found by row-1 name, so they can move; unknown columns are left alone.
- **Hidden totals:** TEI to TEF and Duration/AEE are filled by 🧮 Calculate; the form shows them only in its breakdown tables.
- **Arithmetic:** every number field accepts an expression such as `30+15`.

| Column | Header | Type | Notes |
|---|---|---|---|
| A | Date | Date | ISO; blank marks a meal |
| B | Body Mass | Number | kg |
| C | Derived | JSON | The day's BMR and body-mass figures; see below |
| D | Bed | Time | `HH:MM` |
| E | Wake | Time | `HH:MM` |
| F | Sleep | Number | Hours, wake − bed across midnight; written on every save |
| G | Deprivation | Number | kcal, the day's Sleep Deprivation Effect; written on every save |
| H | Consumption | Text | One food per line |
| I | Breakdown | JSON | Calculate's per-item table; see below |
| J | TEI | Number | kcal |
| K | Protein | Number | g |
| L | Dietary Fiber | Number | g, summed from the day's Breakdown items |
| M | Fat | Number | g |
| N | Carbohydrate | Number | g |
| O | TEF | Number | kcal, measured from the items' macros; blank when nothing is measurable |
| P | Workout | Text | One activity per line, ending in its load if it has one: `30x Leg Press @+110lb` |
| Q | Duration | Number | Minutes |
| R | AEE | Number | kcal |

- **Derived keys:** `BMR_mif`, `BMR_kat`, `BMR_cal`, `BMR_adp` (kcal) and `m`, `BMI`, `m_avg`, `m_d` (kg, kg/m², kg, kg/day).
- **When Derived is written:** on every save, for blank cells on load, and for every day when a setting it depends on changes or Plan's 🔄 Update runs.
- **`BMR_cal` kept:** a re-save keeps a day's stored value; only a settings change rewrites it.
- **Breakdown items:** `{name, amount, calories, protein, fiber, fat, carbohydrate, tef, source, noteLine, newRow}`, in Pantry's column order.
- **Item amount:** grams (`"62g"`) when the food's Pantry row gives a weight; `"×N"` only when it doesn't.
- **Item macros:** fiber, fat, carbohydrate and tef appear only when the ingredient has a typed figure or pulled 🧬 Micronutrients.
- **`noteLine`:** the standardised line an item came from, so a re-run of 🧮 Calculate reuses unchanged lines (amount set from the line; ✅ rows repriced from Pantry). Typed anchors stay in it (`100kcal 5p Bar`). Lines Calculate merges become one item with the summed amount and macros, its `source` values joined with ` + `.
- **Sleep and Deprivation backfill:** blank cells that can be computed are filled once on load in one batch.
- **TEF fallback:** a day with blank TEF uses `TEF_PERCENT_OF_INTAKE` × TEI wherever TEF is needed.

## Nutrition

- **Rows:** one per ingredient, header in row 1; columns found by header name (`A1:ZZ`).
- **Lookup:** the name you typed, case-insensitive; exact match first, then with a trailing "s" removed.
- **Typed over estimated:** a typed Fiber/Fat/Carbohydrate/TEF wins; otherwise they come from 🧬 Micronutrients and Atwater × TEF share.
- **New rows:** added by ➕ Add, by 💾 or ✏️ on a breakdown row, or banked by Calculate (always per 100 g).

| Column | Type | Notes |
|---|---|---|
| Group | Text | `Dairy`, `Poultry`, …; groups Food insight and Protein Source Rotation |
| Name | Text | Matched against your typed food text |
| Amount | Text | Grams first: `100g`, `32g (1 scoop)`; or a count: `1 rice cake` |
| Calories | Number | kcal for the Amount |
| Protein | Number | g for the Amount |
| Fiber | Number, optional | g |
| Fat | Number, optional | g |
| Carbohydrate | Number, optional | g |
| TEF | Number, optional | kcal |
| Percent | Number, optional | Share of desired protein; blank leaves it out of Protein Source Rotation |
| Micronutrients | JSON | One `{amount, unit, locked}` per nutrient, scaled to Amount |

- **Micronutrients order:** first Calories, Protein, Dietary Fiber, Fat, Carbohydrates, TEF, then every USDA nutrient.
- **Units:** `g`, `mg`, `µg`, `IU`, `kcal`, never USDA's upper case.
- **Locked:** `locked: true` marks a ticked row that 🧲 Complete never overwrites.

## Activity

- **Rows:** one per exercise, header in row 1, data from row 2 (`A2:L`); read by position.
- **Join key:** Name must match the Workout lines; an unknown name is priced at MET 3.5, has no muscle group and stacks as `Other`.
- **Missing tab:** plan tables are empty and everything stacks as `Other`; charts still draw.

| Column | Type | Notes |
|---|---|---|
| A — Category | Text | `Strength`, `Cardio`, `NEAT`, …; what Physical Activity stacks by |
| B — Group | Text | The plan sub-table and Workout group |
| C — Name | Text | Join key |
| D — Unit | Text | `x` (reps), `sec` (hold), `step`, `min` |
| E — Sets x Reps, Rest | Text | `3 x 10, 90 sec`, `3 x 45 sec, 45 sec`, `6000 step`; split on the last comma |
| F — Image | Text | URL or repo path of the figure; blank is label-only. |
| G — MET | Number | Metabolic equivalent for the burn formula; the `Walk` row sets desired activity |
| H — Muscle Group | Text | Feeds the neglected-muscle insight |
| I — Weight | Text | Shown as **Load**, the one in use now (`45 lbs`, `20kg`, `-40 lb` of help); copied onto each logged line |
| J — Weekly Desired | Number | Sessions/week for the Group; blank leaves it out of Activity Rotation; max wins |
| K — Time per Unit | Number | Seconds one rep or step takes; blank uses `WORKOUT_REP_SEC` or `WORKOUT_STEPS_PER_MIN`. Added to an older sheet by the first save of an activity |
| L — Load Counts As | Text | `Each side`, `Total`, or blank: each side for dumbbells. Added to an older sheet the same way |

## Setting

- **Columns:** A Key, B Value, C Notes (Notes is never read), data from row 2 (`A2:C`).
- **Optional:** a missing tab or row falls back to the built-in default.
- **Written `RAW`:** a computed value round-trips exactly.
- **JSON rows:** settings that belong together share one row; a blank field is left out.

| Key | Fields |
|---|---|
| `PLAN_JSON` | `goals`, the phases, oldest first, each with `start`, its `goal` and that phase's own targets; `parameters`, what the equations run on; `macro_rules`, DRI's rules for the macronutrients |
| `SLEEP_JSON` | `schedule`, the bed and wake times; `sleep_length_h`, `deprivation_pct_per_h` and `desired_h` |
| `PROFILE_JSON` | `sex`, `birth_date`, `height_cm`, `neck_cm`, `waist_cm`, `hip_cm`, `diet`, `smoking`, `life_stage`, `menstruation`, `nutrient_gap_pct`, `supplements` |
| `AI_JSON` | `provider`; `groq` and `openrouter`, each with `api_key` and `models`; `usda` with `api_key` |
| `DRI_MICRO_JSON` | The daily amount of each vitamin, mineral and other nutrient |
| `DISPLAY_JSON` | The [Display](../guide/setting.md) layout and theme |
| `WIDGET_DEFAULT_CITY` | Not JSON: the city, as `Waterloo, ON`. Ledger's row too; here it picks the public holidays |
| `INSIGHT_<MODE>_JSON` | That mode's last answer and its time; an `INSIGHT_PROTEIN_JSON` from before is kept and not read |

### `PLAN_JSON`

```json
{
  "goals": [
    { "start": "2026-03-01", "goal": "fat-loss", "weekly_fat_loss_kg": 0.5, "body_mass_healthy_kg": 72 },
    { "start": "2026-12-01", "goal": "maintenance", "activity_min": 30, "body_mass_healthy_kg": 72 }
  ],
  "parameters": { "bmr_formula": "mifflin" },
  "macro_rules": { "protein_g_per_kg_lbm": { "min": 1.8, "max": 2.2 } }
}
```

| Part | Fields |
|---|---|
| A phase in `goals` | `start`, `goal` (`fat-loss`, `maintenance`, `lean-gain`, `recomposition`), `solve_for`, `weekly_fat_loss_kg`, `weekly_fat_loss_pct`, `intake_kcal`, `activity_min`, `activity_kcal`, `intake_tolerance_kcal`, `lean_gain_weekly_pct`, `recomposition_mass_kg`, `balance_weekly_kg`, `body_mass_healthy_kg`, `lbm_kg`, `tei_kcal`, and `macro_g` with `protein`, `fiber`, `fat` and `carb`, each a `min` and `max` |
| `parameters` | `bmr_formula`, `bmr_basis`, `lbm_formula`, `bmr_cal_period_count`, `bmr_cal_limit_pct`, `bmr_cal_period_days`, `adaptation_pct_per_week`, `adaptation_pct_max`, `met_ml_o2_per_kg_min`, `tef_pct`, `tef_protein_pct`, `tef_carb_pct`, `tef_fat_pct`, `intake_low_pct`, `glycogen_swing_kg`, `rep_seconds`, `steps_per_min` |
| `macro_rules` | `protein_g_per_kg_lbm`, `protein_g_per_kg_lean_gain`, `fat_pct_of_kcal` and `carb_pct_of_kcal`, each a `min` and `max`; `fiber_g_per_1000_kcal.min`, `fiber_g_per_kg.max` |

- **Before version 13:** the row was `TUNE_JSON`, with sleep inside it. It is still read, and the next save renames it and moves the sleep out.
- **Phases are safe:** only removing a phase on Plan may shorten `goals`; any other save that would is refused.

### `SLEEP_JSON`

```json
{
  "schedule": {
    "work": { "bed": "23:00", "wake": "07:00" },
    "off": { "bed": "00:30", "wake": "09:00" },
    "work_days": [1, 2, 3, 4, 5],
    "tolerance_min": 30
  },
  "sleep_length_h": 7.5,
  "deprivation_pct_per_h": 3
}
```

| Field | Default | Meaning |
|---|---|---|
| `schedule.work`, `schedule.off` | — | Bed and wake, `HH:MM` in 24 hours, on working days and on days off |
| `schedule.work_days` | `[1, 2, 3, 4, 5]` | 1 Monday to 7 Sunday; a night counts for the day it ends on |
| `schedule.tolerance_min` | 30 | Minutes off the times that are still green, 1 to 240 |
| `sleep_length_h` | desired sleep | s: the sleep the plan assumes, hours |
| `deprivation_pct_per_h` | 3 | γ: fat-loss efficiency lost for each hour short, % |
| `desired_h` | 8 | Desired hours from an older sheet, used only with no `schedule` |

- **Keys:** every key, its default and its page are listed in [Configuration](../development/configuration.md).

## Related

- [Data access](../development/data-access.md): Sheets read/write rules, batching, quota, caching.
- [Configuration](../development/configuration.md): `CONFIG`, `Setting` keys and browser storage.
- [Health formulas](health-formula.md): every Health formula, constant and default.
- [Conventions](convention.md): names, units, dates and hover format.
