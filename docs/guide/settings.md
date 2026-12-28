# Settings

[Docs](../README.md) › Guide

Settings holds every key Health uses on the Setting tab, grouped by where its value comes from.

## At a glance

- **Address:** `/setting/`, opened from its tile or the sidebar.
- **One page:** the AI card, saved with 💾. The spreadsheet itself is renamed or switched from the account menu.
- **Its own pages:** 🎛️ [Tune](tune.md) (`/setting/tune/`) and 🎯 [DRI](dri.md) (`/setting/dri/`), from the icons at the top.
- **Changes apply live:** a saved setting takes effect without a reload.
- **New here:** fill in your sex, age and height in **Tune**, then your keys here.
- **Tune and DRI** save most of the rest for you.

## What it shows

- **About you:** sex, age, height, girths and healthy body mass are on [Tune](tune.md); diet, smoking, pregnancy and periods on [DRI](dri.md). Both keep a saved birth date while the age matches it; the exact date is at `/setting/birth_date/`.
- **AI:** the AI provider, the chosen one's API key and models, and the USDA key, with a link to get each key. Keys are hidden until 👁️.

| Card or page | Address | Keys |
|---|---|---|
| AI | `/setting/` | `AI_PROVIDER`, `*_API_KEY`, `*_MODELS` |
| Tune | `/setting/tune/` | `BIRTH_DATE`, `SEX`, `HEIGHT_CM`, `NECK_CM`, `WAIST_CM`, `HIP_CM`, `BODY_MASS_HEALTHY_KG`, `TUNE_GOAL_JSON`, `TUNE_PARAMETERS_JSON` |
| DRI | `/setting/dri/` | `NUTRIENT_*`, `DRI_PARAMETERS_JSON`, `DRI_MACRO_JSON`, `DRI_MICRO_JSON`, `DAILY_SUPPLEMENTS` |

- **Not shown:** Insight's saved answers (`INSIGHT_<MODE>_JSON`) stay in the sheet, for Insight; so does any row the app doesn't use, such as another app's in a shared sheet.
- **Old addresses:** `/setting/ai/`, `/setting/profile/`, `/setting/responses/` and `/setting/health/` open Settings.
- **Secrets:** API keys are hidden; 👁️ shows one, 🙈 hides it.

## Actions

- **💾** saves the AI card. After a change to sex, age, height or your plan in Tune, save DRI too, to update your daily amounts.
- **Any key by hand:** `/setting/<key>/` (in lowercase) edits a saved row and `/setting/add/` adds one; nothing links to them.
- **Value:** a multi-line box, trimmed on save.

## Rules & calculations

- **Notes fill themselves:** a blank Note is filled with the app's default note for that key on save and on load.
- **JSON rows:** Tune, DRI and Insight keep their settings in a few JSON rows. A sheet with a row per setting gets them on the first load or save; its old rows stay in the sheet, unread and unlisted. Deleting a JSON row brings the old ones back into use.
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
| `assets/script/settings.js` | The cards' boxes, the form, default notes and hidden keys |
| `assets/script/setting-groups.js` | The JSON rows: which key goes where, and reading and writing them |

## Related

- [Tune](tune.md) and [DRI](dri.md): the pages that save most settings.
- [Configuration](../development/configuration.md): what the service keys do.
