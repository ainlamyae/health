# Setting

[Docs](../README.md) › Guide

Setting holds every key Health uses on the Setting tab, grouped by where its value comes from.

## At a glance

- **Address:** `/setting/`, opened from ⚙️ at the top right of every page, or the sidebar.
- **Six pages, by their icons:** 🎛️ [Plan](plan.md) (`/setting/plan/`), 🎯 [DRI](dri.md) (`/setting/dri/`), 💪 Activity (`/setting/activity/`), 🌙 Sleep (`/setting/sleep/`), 🖥️ Display (`/setting/display/`) and 🤖 AI (`/setting/ai/`). The spreadsheet itself is renamed or switched from the account menu.
- **Changes apply live:** a saved setting takes effect without a reload.
- **Yellow:** a field changed and not saved yet, here and in every form of the app; 💾, or typing it back, clears it.
- **New here:** fill in your sex, age and height in **Plan**, then your keys in **AI**.
- **Plan and DRI** save most of the rest for you.

## What it shows

- **About you:** sex, age, height, girths and healthy body mass are on [Plan](plan.md); diet, smoking, pregnancy and periods on [DRI](dri.md). Both keep a saved birth date while the age matches it; the exact date is `birth_date` at `/setting/profile_json/`.
- **AI:** the AI provider, the chosen one's API key and models, and the USDA key, with a link to get each key. Keys are hidden until 👁️.

- **Activity:** every activity of the [Activity](activity.md) plan in one table, grouped by Category then Group.
  - **Desired Activity:** the card on top: [Plan](plan.md)'s τ, MET, κ and AEE, to change and save with 💾. τ and AEE follow each other. MET is saved to the table's **Walk** row; ε is a constant.
  - **Logging** is on the Activity page's cards, not here.
  - **Columns:** Category, Group, Activity, then Muscle Group, Load, Amount and Rest where any row uses them; a phone leaves out Category and Muscle Group. A line marks each change of Group.
  - **Amount:** sets × reps (`3 x 10`) or a single amount (`10000 step`, `30 min`).
- **Display:** light or dark, and what the home page shows, in what order. Tick to show, ↑ and ↓ to move.
  - **Appearance:** Same as device (the default), Light or Dark; the paper follows it on this device too.
  - **Icons per Row:** Auto (the default) fits as many as the screen has room for; or a fixed number, 3 to 12. A screen too narrow for it shows as many as fit.
  - **Pages:** the home page's icons and the sidebar.
  - **Home Cards:** Icons, Progress, Sleep, Consumption, Activity, Estimation and Micronutrient Gaps.
  - **Bottom Bar:** the buttons of every page's and form's bar, by what they do: 📍 Today, 🎵 Music, 📷 Scan, 🧬 Micronutrients, 🧲 Complete, 🧮 Calculate and the rest. A hidden or moved one is so wherever it appears. ⏱️ Rest Timer and 💾 Save move but always show, and ❌ keeps the right end. Today keeps its line in the sidebar.
  - **Hiding only tidies the screen:** a hidden page still opens by its address, and no data or figure changes.

| Page | Address | Keys |
|---|---|---|
| AI | `/setting/ai/` | `AI_JSON` |
| Display | `/setting/display/` | `DISPLAY_JSON` |
| Activity | `/setting/activity/` | `PLAN_JSON`, and the Activity tab |
| Sleep | `/setting/sleep/` | `SLEEP_JSON`, `WIDGET_DEFAULT_CITY` |
| Plan | `/setting/plan/` | `PLAN_JSON`, `SLEEP_JSON` (s and γ), `PROFILE_JSON` |
| DRI | `/setting/dri/` | `DRI_MICRO_JSON`, `PLAN_JSON`, `PROFILE_JSON` |

- **Not shown:** Insight's saved answers (`INSIGHT_<MODE>_JSON`) stay in the sheet, for Insight; so does any row the app doesn't use, such as another app's in a shared sheet.
- **Plan's old name:** `/setting/tune/` leads to it, and a sheet's `TUNE_JSON` row is renamed `PLAN_JSON` at the next save.
- **Old addresses:** `/setting/profile/`, `/setting/responses/` and `/setting/health/` open Setting.
- **Secrets:** API keys are hidden; 👁️ shows one, 🙈 hides it.

## Sleep

- **Sleep Deprivation:** [Plan](plan.md)'s s and γ, to change and save here too, and the SD they give. A blank s is your desired sleep.
- **Working Days and Days Off:** a bed and a wake time each; their hours follow.
- **Working Week:** the days you work. A night counts for the day you wake up on, so Friday's into Saturday is a day off's.
- **Local Days Off:** type your city and pick a suggestion, or 📍 finds it from your browser's location. Its province's public days off take the Days Off times. New Year's Day, Canada Day, Christmas Day and Boxing Day (Ontario) on a weekend also give the next free weekday. The city is the sheet's `WIDGET_DEFAULT_CITY`, which [Ledger](https://github.com/ainlamyae/ledger)'s weather and clock use too; with none saved it is Waterloo, ON.
- **Tolerance:** minutes from the desired bed or wake time that are still green (30); up to twice that is orange, further is red.
- **Desired hours:** the day's own, for Length, SD and the Sleep chart; [Plan](plan.md) uses the week's average. With nothing saved they are 8.
- **Saved on its own:** all of it but the city is one row, `SLEEP_JSON`, apart from the plan and its phases. It holds for every day, so saving new times recalculates SD for the logged days too.

## Actions

- **➕** on Activity adds an activity; a row's **✏️** edits it, **📋** duplicates it and **🗑️** deletes it. The form is the [Activity](activity.md) page's.
- **♻️** on Display puts the app's own layout back in the lists; **💾** saves them.
- **💾** on AI saves its boxes. After a change to sex, age, height or your plan on Plan, save DRI too, to update your daily amounts.
- **Any key by hand:** `/setting/<key>/` (in lowercase) edits a saved row and `/setting/add/` adds one; nothing links to them.
- **Value:** a multi-line box, trimmed on save.

## Rules & calculations

- **Notes fill themselves:** a blank Note is filled with the app's default note for that key on save and on load.
- **JSON rows:** settings that belong together share one row; the fields are in the [data model](../reference/data-model.md#setting).
  - **A sheet shared with Ledger:** both apps use `PROFILE_JSON` and `AI_JSON`, and each keeps the fields it doesn't know.
- **`DISPLAY_JSON`:** the whole layout in one row, blank for the app's own: `{"theme": "system", "pages": {"order": [...], "hidden": [...]}, "cards": {...}, "bar": {...}}`. A page or card added to the app later shows in its usual place. The device keeps a copy, so the page opens in the right layout; signing out removes it.
- **Kept elsewhere:** walking MET is the Activity tab's **Walk** row; BMR_cal comes from Physique.
- **AI provider:** Groq (default) or OpenRouter, each with its own key and models.
  - **Models:** JSON with a `"text"` and a `"vision"` model.
  - **Example:** `{"text": "openai/gpt-oss-120b", "vision": "qwen/qwen3.8-27b"}`.
  - **Errors:** a missing or invalid JSON shows an error naming the setting to fix.

## Data

- **Setting tab:** Key, Value, Notes; see the [data model](../reference/data-model.md).

## Code

| File | Role |
|---|---|
| `asset/script/setting.js` | The AI page's boxes, the form, default notes and hidden keys |
| `asset/script/health-activity-catalogue.js` | The Activity page's table and form |
| `asset/script/health-sleep.js` | The Sleep page, the schedule and the sleep bars |
| `asset/script/display.js` | The Display page, and the home page's order and hidden items |
| `asset/script/setting-group.js` | The JSON rows: which key goes where, and reading and writing them |

## Related

- [Plan](plan.md) and [DRI](dri.md): the pages that save most settings.
- [Configuration](../development/configuration.md): what the service keys do.
