# Settings

[Docs](../README.md) › Guide

Settings holds every key Health uses on the Setting tab, grouped by where its value comes from.

## At a glance

- **Address:** `/setting/`, opened from its tile or the sidebar.
- **Six tabs:** All, Profile, AI & Keys, Tune, DRI and AI Responses.
- **Changes apply live:** a saved setting takes effect without a reload.
- **New here:** fill in **Profile**, then **AI & Keys**.
- **Tune and DRI** save most of the rest for you.

## What it shows

- **Profile:** a box for each figure, as on Tune and DRI: a date picker for the birth date, dropdowns for sex, diet and smoking (and pregnancy and periods for women), numbers for the rest. What each is for shows on hover.
- **AI & Keys:** the AI provider, the chosen one's API key and models, and the USDA key, with a link to get each key. Keys are hidden until 👁️.
- **Tune:** a box for each saved value, nothing worked out: your goal and the plan's parameters.
- **DRI:** a box for each saved rule and daily amount, and your daily supplements. An amount typed here is kept as your own on DRI; protein, fiber, fat and carbohydrate are worked out again at the next 💾 on DRI or Tune. Add a nutrient or a supplement on the line under each list: names are suggested as you type, from DRI's nutrients and your foods', and any other name works too. ➕ lists it, 💾 saves it. 🗑️ asks, then deletes a supplement, or a nutrient DRI doesn't work out, at once.
- **Table (All and AI Responses):** Note, Key, Value, alphabetical; Note and Value are cut at 32 characters, the full text on hover and in Edit.
- **Tabs:** one group at a time, each with its own address.

| Tab | Address | Keys |
|---|---|---|
| All | `/setting/` | Every key in the tabs below |
| Profile | `/setting/profile/` | What you type about yourself: `BIRTH_DATE`, `SEX`, `HEIGHT_CM`, `NECK_CM`, `WAIST_CM`, `HIP_CM`, `BODY_MASS_HEALTHY_KG`, and DRI's conditions (`NUTRIENT_DIET`, `NUTRIENT_LIFE_STAGE`, `NUTRIENT_MENSTRUATION`, `NUTRIENT_SMOKING`) |
| AI & Keys | `/setting/ai/` | `AI_*`, `*_API_KEY`, `*_MODELS`, tokens and secrets |
| Tune | `/setting/tune/` | `TUNE_GOAL_JSON`, `TUNE_PARAMETERS_JSON` |
| DRI | `/setting/dri/` | `DRI_PARAMETERS_JSON`, `DRI_MACRO_JSON`, `DRI_MICRO_JSON`, `DAILY_SUPPLEMENTS` |
| AI Responses | `/setting/responses/` | `INSIGHT_<MODE>_JSON`: an answer and its time |

- **Only Health's own:** a row the app doesn't use, such as another app's in a shared sheet, isn't listed and stays in the sheet; ➕ refuses a key Health doesn't have.
- **Old address:** `/setting/health/` opens Profile.
- **Secrets:** keys ending in `API_KEY`, `_TOKEN` or `_SECRET` are masked; 👁️ reveals one for this session, 🙈 hides it.

## Actions

- **Profile, AI & Keys, Tune, DRI:** 💾 saves every box, ♻️ brings the saved figures back. After a change to sex, age, height, a condition or your plan, save DRI too, to update your daily amounts.
- **➕ Add** a setting (All and AI Responses); ✏️ edits a row (`/setting/<key>/`), 🗑️ deletes it.
- **Value:** a multi-line box, trimmed on save.
- **Export Physique:** downloads every logged day as CSV.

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
| `assets/script/settings.js` | Tabs and their boxes, form, default notes and secret masking |
| `assets/script/setting-groups.js` | The JSON rows: which key goes where, and reading and writing them |
| `assets/script/csv.js` | Export Physique |

## Related

- [Tune](tune.md) and [DRI](dri.md): the pages that save most settings.
- [Configuration](../development/configuration.md): what the service keys do.
