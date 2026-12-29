# Setting

[Docs](../README.md) › Guide

Setting holds every key Health uses on the Setting tab, grouped by where its value comes from.

## At a glance

- **Address:** `/setting/`, opened from its tile or the sidebar.
- **Four pages, by their icons:** 🎛️ [Tune](tune.md) (`/setting/tune/`), 🎯 [DRI](dri.md) (`/setting/dri/`), 🖥️ Display (`/setting/display/`) and 🤖 AI (`/setting/ai/`). The spreadsheet itself is renamed or switched from the account menu.
- **Changes apply live:** a saved setting takes effect without a reload.
- **New here:** fill in your sex, age and height in **Tune**, then your keys in **AI**.
- **Tune and DRI** save most of the rest for you.

## What it shows

- **About you:** sex, age, height, girths and healthy body mass are on [Tune](tune.md); diet, smoking, pregnancy and periods on [DRI](dri.md). Both keep a saved birth date while the age matches it; the exact date is at `/setting/birth_date/`.
- **AI:** the AI provider, the chosen one's API key and models, and the USDA key, with a link to get each key. Keys are hidden until 👁️.

- **Display:** light or dark, Activity's look, and what the home page shows, in what order. Tick to show, ↑ and ↓ to move.
  - **Appearance:** Same as device (the default), Light or Dark; the paper follows it on this device too.
  - **Activity Page:** Cards (the default) or Table; see [Activity](activity.md).
  - **Pages:** the home page's icons and the sidebar. Setting can move but always shows.
  - **Home Cards:** Progress, Body Mass, Status, Macronutrient, Physical Activity, Sleep and Micronutrient Gaps.
  - **Bottom Bar:** 📍 Today, which keeps its line in the sidebar.
  - **Hiding only tidies the screen:** a hidden page still opens by its address, and no data or figure changes.

| Page | Address | Keys |
|---|---|---|
| AI | `/setting/ai/` | `AI_PROVIDER`, `*_API_KEY`, `*_MODELS` |
| Display | `/setting/display/` | `DISPLAY_JSON` |
| Tune | `/setting/tune/` | `BIRTH_DATE`, `SEX`, `HEIGHT_CM`, `NECK_CM`, `WAIST_CM`, `HIP_CM`, `BODY_MASS_HEALTHY_KG`, `TUNE_GOAL_JSON`, `TUNE_PARAMETERS_JSON` |
| DRI | `/setting/dri/` | `NUTRIENT_*`, `DRI_PARAMETERS_JSON`, `DRI_MACRO_JSON`, `DRI_MICRO_JSON`, `DAILY_SUPPLEMENTS` |

- **Not shown:** Insight's saved answers (`INSIGHT_<MODE>_JSON`) stay in the sheet, for Insight; so does any row the app doesn't use, such as another app's in a shared sheet.
- **Old addresses:** `/setting/profile/`, `/setting/responses/` and `/setting/health/` open Setting.
- **Secrets:** API keys are hidden; 👁️ shows one, 🙈 hides it.

## Actions

- **♻️** on Display puts the app's own layout back in the lists; **💾** saves them.
- **💾** on AI saves its boxes. After a change to sex, age, height or your plan in Tune, save DRI too, to update your daily amounts.
- **Any key by hand:** `/setting/<key>/` (in lowercase) edits a saved row and `/setting/add/` adds one; nothing links to them.
- **Value:** a multi-line box, trimmed on save.

## Rules & calculations

- **Notes fill themselves:** a blank Note is filled with the app's default note for that key on save and on load.
- **JSON rows:** Tune, DRI and Insight keep their settings in a few JSON rows. A sheet with a row per setting gets them on the first load or save; its old rows stay in the sheet, unread and unlisted. Deleting a JSON row brings the old ones back into use.
- **`DISPLAY_JSON`:** the whole layout in one row, blank for the app's own: `{"theme": "system", "activity": "cards", "pages": {"order": [...], "hidden": [...]}, "cards": {...}, "bar": {...}}`. A page or card added to the app later shows in its usual place. The device keeps a copy, so the page opens in the right layout; signing out removes it.
- **Obsolete keys** are removed from the tab on load.
- **Kept elsewhere:** walking MET is the Activity tab's **Walk** row; BMR_cal comes from Physique.
- **AI provider:** `AI_PROVIDER` is `groq` (default) or `openrouter`, each with its own key and models setting.
  - **Models:** `GROQ_MODELS` or `OPENROUTER_MODELS` as JSON with a `"text"` and a `"vision"` model.
  - **Example:** `{"text": "openai/gpt-oss-120b", "vision": "qwen/qwen3.8-27b"}`.
  - **Errors:** a missing or invalid JSON shows an error naming the setting to fix.

## Data

- **Setting tab:** Key, Value, Notes; see the [data model](../reference/data-model.md).

## Code

| File | Role |
|---|---|
| `asset/script/setting.js` | The AI page's boxes, the form, default notes and hidden keys |
| `asset/script/display.js` | The Display page, and the home page's order and hidden items |
| `asset/script/setting-group.js` | The JSON rows: which key goes where, and reading and writing them |

## Related

- [Tune](tune.md) and [DRI](dri.md): the pages that save most settings.
- [Configuration](../development/configuration.md): what the service keys do.
