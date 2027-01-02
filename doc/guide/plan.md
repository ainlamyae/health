# Plan

[Docs](../README.md) › Guide

Plan is the plan's worksheet: it keeps your phases by start date, sets the desired calories, activity, sleep and body mass every page uses, and shows the arithmetic behind each one.

## At a glance

- **Address:** `/setting/plan/`, 🎛️ on Setting; it reloads its boxes from the sheet every time it opens.
- **Five cards:** Phase, Plan Choices, Variables, Equations and Calculations.
- **Live preview:** typing changes nothing in the app until 💾 Save writes the plan to the Setting tab.
- **Each day by its own phase:** a phase runs from its start date until the next one starts. Charts and Log judge each day by the phase it was under; the home page, Pantry, DRI and the forecast use today's.
- **One plan everywhere:** Today, Chart, Log and Insight's Plan mode read the same saved figures through the same functions.
- **Protein, fiber, fat and carbohydrate:** set on [DRI](dri.md); saving Plan recalculates their grams for the new plan, on DRI's rules.
- **Calibrated BMR:** BMR_cal is measured from your own logged history, over n_p periods of L_p days ending yesterday.

## What it shows

- **Phase:** your phases, newest first (Start, Goal, TEI), and the start date of the one open below; its row is highlighted.
- **Plan Choices:** the six decisions that shape the plan.

| Question | Options |
|---|---|
| Lean body mass | Boer (m, h, σ) (default), U.S. Navy (C_neck, C_waist, C_hip, h, σ) |
| Basal metabolic rate | Mifflin-St Jeor (default), Katch-McArdle, BMR_cal (calibrated), BMR_adp (adapted) |
| Goal | Fat loss (default), Maintenance, Lean gain, Recomposition |
| Solve for | Calories (default), Healthy body mass, Activity, Weekly fat loss % (default while a % is pinned) |
| Which stays fixed as you lose body mass | Pin desired deficit/fat loss (default), Pin total energy intake, Pin desired fat-loss % |
| Which stays fixed on the desired activity | Pin desired activity time (default), Pin desired calorie burn |

- **Only the goal's own choices show:**

| Goal | Rate (Δm%, Δm, D) | Solve for | Pins on fat loss, arrival date |
|---|---|---|---|
| Fat loss | Weekly change, below 0, and its deficit, typed | All four | Shown |
| Lean gain | Weekly gain, typed (0.25% by default), and its surplus | Calories, Activity | Hidden |
| Maintenance | Weekly change and its deficit, typed, but no loss while m̄ is under m_des; blank uses the gray figure, a correction toward m_des | Calories, Activity | Hidden |
| Recomposition | The same; blank corrects toward m̄ when it was picked | Calories, Activity | Hidden |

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

- **Adaptation rows** (λ, λt_max, BMR_adp) show on Fat loss only; λ and λt_max also while BMR_adp is the equation picked.
- **Equations:** the model's full list of equations, the same text Insight's Plan mode sends to the AI, followed by DRI's.
- **Calculations:** every equation with your numbers substituted, plus BMR_cal's **Periods** table.
  - **Periods columns:** Period, m, Δm, ΔM (kcal), D, Offset, Weight (recency: 0.1 oldest to 1.0 newest).

## Actions

- **➕:** a new phase, copied from today's and dated today; 💾 adds it.
- **✏️:** opens a phase as it was saved; 💾 then changes that phase only.
- **🗑️:** deletes a phase after asking. Its days go to the phase before it, or to the next one if it was the first. The only phase left can't be deleted.
- **Goal choice:** picking one recalculates the plan at once; Fat loss's saved rate and pins are kept for when you go back.
- **Type any editable box:** the rest recompute at once; read-only boxes are derived.
- **Unit pairs:** type either box and the other follows: Δm% ↔ Δm, m_des ↔ BMI_des, τ ↔ AEE (minutes ↔ calories of activity), f ↔ TEF (share ↔ calories of digestion), t ↔ arrival date.
  - **Typed AEE:** holds while MET, κ or m̄ change, and τ follows; Save keeps the minutes, or the calories with **Pin desired calorie burn**.
  - **Typed TEF:** holds while the plan changes, and f follows; Save keeps f. Solving for activity from t, TEF is read-only.
- **Solve for:** the chosen quantity becomes the answer and its box turns read-only.
  - **Activity:** type either TEI or t; the one you didn't type is computed.
  - **Weekly fat loss %:** Δm% is the input, and picking it also ticks **Pin desired fat-loss %**.
- **Type m or m̄:** a what-if body mass; a typed m is copied into m̄, which every formula uses.
- **Type L_p:** re-averages m̄ over the new window.
- **♻️ Reset:** reloads every box from the sheet.
- **🔄 Update:** saves n_p and L_p, then recomputes every Physique day's stored BMR figures and m̄, after a confirm.
- **💾 Save:** writes the plan to the Setting tab and redraws the app; a toast lists what was saved.
- **❌ Close:** leaves without saving.

## Rules & calculations

- **m̄:** the mean of body-mass readings over the L_p days ending at the newest reading before today.
- **Start dates:** two phases can't start on one day; days before the first phase use the first.
- **Saved values first:** τ, s and f open as saved. One never saved opens on your L_p-day logged average ending yesterday, else on its default.
- **Shared by every phase:** the profile, sleep, the BMR and lean-mass choices, adaptation, TEF and DRI's rules. The rest is each phase's own.
- **MET:** read from the Walk row of the Activity tab; the box is a what-if only and Save doesn't write it.
- **Intake:** TEI = (D − BMR − AEE) ÷ (1 − f), since TEF is a share of the intake being solved for.
- **Sleep:** sleeping s hours, short of the desired sleep, needs a bigger deficit for the same fat loss (γ % per hour short).
- **Signs:** every change is signed, − a loss or deficit and + a gain or surplus: Δm%, Δm, D and D_bmr%. BMR, M, AEE and TEF are −, as they leave the body; AEE and TEF typed without the sign count the same. The whole app shows them so; the sheet keeps them positive. SD is always +.
- **Pins:**
  - **Deficit:** holds kg per week; the intake falls as you get lighter.
  - **Daily intake:** holds TEI; the deficit shrinks and loss slows.
  - **Fat-loss %:** holds a share of body mass; the gentlest journey, and the only one with no plateau.
- **BMR_cal:** the active equation plus a measured offset (D − ΔM per period, recency-weighted).
  - Never more than **lim** (the box above it, 10 % by default) under the lower of BMR_mif and BMR_kat, or over the higher, so a thin window can't swing it.
  - Before a full period is logged, it is the average of the other BMRs.
- **BMR_adp:** BMR × (1 − λt), metabolic adaptation growing about 1 % per week up to a ceiling. It starts over with each phase: it counts from the start of a Fat loss phase and is 0 in the others.
- **Red boxes:** a warning only; they never block Save.

| Box | Red when |
|---|---|
| BMI_des | Outside 20–25 |
| Δm% | Faster than −1 %/week on Fat loss, +0.5 %/week on Lean gain |
| D_bmr% | Under −20 % |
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

- **New user:** with no settings or readings, Plan opens on male, 170 cm, 35 years, m 78.9 kg, m̄ 79 kg.
- **Formulas:** see [Health formulas](../reference/health-formula.md).

## Data

- **Setting tab (written by Save):**
  - `PLAN_JSON`: `goals`, your phases, each with its start date, goal, healthy body mass, rate, activity, pin and macro grams; `parameters`, the BMR and lean-mass choices, adaptation, TEF and the glycogen swing; and `macro_rules`, DRI's rules;
  - `SLEEP_JSON`: s and γ, beside [Sleep](setting.md)'s times;
  - `PROFILE_JSON`: sex, birth date, height and girths.
- **Physique tab:** body-mass history; 🔄 Update rewrites each day's Derived cell.
- **Keys in full:** see [Configuration](../development/configuration.md) and [Data model](../reference/data-model.md).

## Code

| File | Role |
|---|---|
| `asset/script/health-plan.js` | Opens, seeds and saves Plan (`openFormulaPlayground`, `saveFormulaSettings`) |
| `asset/script/phase.js` | The phase history, and the settings a day was under |
| `asset/script/health-plan-field.js` | Field list, defaults and the Equations text |
| `asset/script/health-plan-render.js` | Live preview and the Calculations trace |
| `asset/script/health-plan-calibration.js` | BMR_cal and the Periods table |
| `asset/script/health-math.js` | The shared plan maths |

## Related

- [DRI](dri.md): the macro bands and daily nutrients; it shares sex, age, height and body mass with Plan.
- [Today](today.md) and [Chart](chart.md): where the plan's figures show.
- [Insight](insight.md): the Plan mode sends this plan to the AI.
- [Health formulas](../reference/health-formula.md): every equation and constant.
