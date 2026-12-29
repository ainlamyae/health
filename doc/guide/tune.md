# Tune

[Docs](../README.md) › Guide

Tune is the plan's worksheet: it sets the desired calories, activity, sleep and body mass every page uses, and shows the arithmetic behind each one.

## At a glance

- **Address:** `/setting/tune/`, 🎛️ on Setting; it reloads its boxes from the sheet every time it opens.
- **Four cards:** Plan Choices, Variables, Equations and Calculations.
- **Live preview:** typing changes nothing in the app until 💾 Save writes the plan to the Setting tab.
- **One plan everywhere:** Today, Chart, Log and Insight's Plan mode read the same saved figures through the same functions.
- **Protein, fiber, fat and carbohydrate:** set on [DRI](dri.md); saving Tune recalculates their grams for the new plan, on DRI's rules.
- **Calibrated BMR:** BMR_cal is measured from your own logged history, over n_p periods of L_p days ending yesterday.

## What it shows

- **Plan Choices:** the six decisions that shape the plan.

| Question | Options |
|---|---|
| Lean body mass | Boer (m, h, σ) (default), U.S. Navy (C_neck, C_waist, C_hip, h, σ) |
| Basal metabolic rate | Mifflin-St Jeor (default), Katch-McArdle, BMR_cal (calibrated), BMR_adp (adapted) |
| Goal | Fat loss (default), Maintenance, Lean gain, Recomposition |
| Solve for | Calories (default), Healthy body mass, Activity, Weekly fat loss % (default while a % is pinned) |
| Which stays fixed as you lose body mass | Pin desired deficit/fat loss (default), Pin desired daily intake, Pin desired fat-loss % |
| Which stays fixed on the desired activity | Pin desired activity time (default), Pin desired calorie burn |

- **Only the goal's own choices show:**

| Goal | Rate (Δm%, Δm, D) | Solve for | Pins on fat loss, arrival date |
|---|---|---|---|
| Fat loss | Weekly fat loss and its deficit, typed | All four | Shown |
| Lean gain | Weekly gain, typed as Δm% (0.25 by default), and its surplus | Calories, Activity | Hidden |
| Maintenance | The correction toward m_des, computed | Calories, Activity | Hidden |
| Recomposition | The correction toward m̄ when it was picked, computed | Calories, Activity | Hidden |

- **Variables:** one row per symbol (symbol, name, box, unit), in the order the algebra runs.

| Block | Rows |
|---|---|
| Profile | σ, h, a, C_neck, C_waist, C_hip, m, L_p, m̄, m_des, BMI_des |
| Body shape | WHtR, WHR, BRI, BF%, LBM_navy, LBM_boer |
| BMR | BMR_mif, BMR_kat, n_p, BMR_cal, λ, λt_max, BMR_adp, m∞_adp |
| Activity | τ, MET, κ, ε (200), AEE |
| Sleep | s, γ, SD |
| Rate | Δm%, Δm, ρ (7700), D |
| Intake | f, TEF, M, TEI, D_bmr% |
| Journey | t, estimated arrival date |
| Glycogen | s, m_musc, g_musc, g_liver, m_gly, r, ΔM_gly |

- **Equations:** the model's full list of equations, the same text Insight's Plan mode sends to the AI, followed by DRI's.
- **Calculations:** every equation with your numbers substituted, plus BMR_cal's **Periods** table.
  - **Periods columns:** Period, m, Δm, ΔM (kcal), D, Offset, Weight (recency: 0.1 oldest to 1.0 newest).

## Actions

- **Goal:** picking one recalculates the plan at once; Fat loss's saved rate and pins are kept for when you go back.
- **Type any editable box:** the rest recompute at once; read-only boxes are derived.
- **Unit pairs:** type either box and the other follows: Δm% ↔ Δm, m_des ↔ BMI_des, t ↔ arrival date.
- **Solve for:** the chosen quantity becomes the answer and its box turns read-only.
  - **Activity:** type either TEI or t; the one you didn't type is computed.
  - **Weekly fat loss %:** Δm% is the input, and picking it also ticks **Pin desired fat-loss %**.
- **Type m or m̄:** a what-if body mass; a typed m is copied into m̄, which every formula uses.
- **Type L_p:** re-averages m̄, τ, s and f over the new window.
- **♻️ Reset:** reloads every box from the sheet.
- **🔄 Update:** saves n_p and L_p, then recomputes every Physique day's stored BMR figures and m̄, after a confirm.
- **💾 Save:** writes the plan to the Setting tab and redraws the app; a toast lists what was saved.
- **❌ Close:** leaves without saving.

## Rules & calculations

- **m̄:** the mean of body-mass readings over the L_p days ending at the newest reading before today.
- **Seeded from history:** τ, s and f open on your L_p-day logged averages ending yesterday, else on their defaults.
- **MET:** read from the Walk row of the Activity tab; the box is a what-if only and Save doesn't write it.
- **Intake:** TEI = (BMR + AEE − D) ÷ (1 − f), since TEF is a share of the intake being solved for.
- **Sleep:** sleeping s hours, short of the desired sleep, needs a bigger deficit for the same fat loss (γ % per hour short).
- **Pins:**
  - **Deficit:** holds kg per week; the intake falls as you get lighter.
  - **Daily intake:** holds TEI; the deficit shrinks and loss slows.
  - **Fat-loss %:** holds a share of body mass; the gentlest journey, and the only one with no plateau.
- **BMR_cal:** the active equation plus a measured offset (D − ΔM per period, recency-weighted).
  - Never more than **lim** (the box above it, 10 % by default) under the lower of BMR_mif and BMR_kat, or over the higher, so a thin window can't swing it.
  - Before a full period is logged, it is the average of the other BMRs.
- **BMR_adp:** BMR × (1 − λt), metabolic adaptation growing about 1 % per week up to a ceiling.
- **Red boxes:** a warning only; they never block Save.

| Box | Red when |
|---|---|
| BMI_des | Outside 20–25 |
| Δm% | Above 1 %/week on Fat loss, 0.5 %/week on Lean gain |
| D_bmr% | Above 20 % |
| C_waist | 102 cm or more (men), 88 cm or more (women) |
| WHtR | 0.5 or more |
| WHR | 0.90 or more (men), 0.85 or more (women) |
| BF% | Above 25 % (men), 32 % (women) |

- **Defaults:**

| Setting | Default |
|---|---|
| n_p × L_p | 4 × 7 days |
| γ | 3 %/hr |
| f | 13.5 % of TEI |
| λ, λt_max | 1 %/week, 12 % |

- **New user:** with no settings or readings, Tune opens on male, 170 cm, 35 years, m 78.9 kg, m̄ 79 kg.
- **Formulas:** see [Health formulas](../reference/health-formula.md).

## Data

- **Setting tab (written by Save):**
  - the profile girths and healthy body mass;
  - `TUNE_GOAL_JSON`: the goal, Solve for, weekly fat loss, activity, sleep and the active pin;
  - `TUNE_PARAMETERS_JSON`: the BMR and lean-mass choices, adaptation, sleep deprivation, TEF and the glycogen swing;
  - `DRI_MACRO_JSON`: each macro band's grams, recalculated on DRI's rules.
- **Physique tab:** body-mass history; 🔄 Update rewrites each day's Derived cell.
- **Keys in full:** see [Configuration](../development/configuration.md) and [Data model](../reference/data-model.md).

## Code

| File | Role |
|---|---|
| `asset/script/health-tune.js` | Opens, seeds and saves Tune (`openFormulaPlayground`, `saveFormulaSettings`) |
| `asset/script/health-tune-field.js` | Field list, defaults and the Equations text |
| `asset/script/health-tune-render.js` | Live preview and the Calculations trace |
| `asset/script/health-tune-calibration.js` | BMR_cal and the Periods table |
| `asset/script/health-math.js` | The shared plan maths |

## Related

- [DRI](dri.md): the macro bands and daily nutrients; it shares sex, age, height and body mass with Tune.
- [Today](today.md) and [Chart](chart.md): where the plan's figures show.
- [Insight](insight.md): the Plan mode sends this plan to the AI.
- [Health formulas](../reference/health-formula.md): every equation and constant.
