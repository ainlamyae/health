# Settings

[Docs](../README.md) › Guide

Settings lists every key on the Setting tab, grouped by where its value comes from.

## At a glance

- **Address:** `/setting/`, opened from its tile or the sidebar.
- **Six tabs:** Profile, Tune, DRI, AI & Keys, AI Responses and All.
- **Changes apply live:** a saved setting takes effect without a reload.
- **Tune and DRI** save most of these for you; edit here only what you want to set by hand.

## What it shows

- **Table:** Note, Key, Value, alphabetical; Note and Value are cut at 32 characters, the full text on hover and in Edit.
- **Tabs:** one group at a time, each with its own address.

| Tab | Address | Keys |
|---|---|---|
| Profile | `/setting/profile/` (also bare `/setting/`) | What you type about yourself: `BIRTH_DATE`, `SEX`, `HEIGHT_CM`, `NECK_CM`, `WAIST_CM`, `HIP_CM`, `BODY_MASS_HEALTHY_KG`, and DRI's conditions (`NUTRIENT_DIET`, `NUTRIENT_LIFE_STAGE`, `NUTRIENT_MENSTRUATION`, `NUTRIENT_SMOKING`) |
| Tune | `/setting/tune/` | The plan, and every key no other tab claims |
| DRI | `/setting/dri/` | `PROTEIN_*`, `FIBER_*`, `FAT_*`, `CARB_*`, `NUTRIENT_*`, `MICRONUTRIENT_*` |
| AI & Keys | `/setting/ai/` | `AI_*`, `*_API_KEY`, `*_MODELS`, tokens and secrets |
| AI Responses | `/setting/responses/` | Insight's saved answers and their times |
| All | `/setting/all/` | All of the above |

- **Not listed:** another app's display switches (`SHOW_*`) and AI responses in a shared sheet; they stay in the sheet.
- **Old address:** `/setting/health/` opens Profile.
- **Secrets:** keys ending in `API_KEY`, `_TOKEN` or `_SECRET` are masked; 👁️ reveals one for this session, 🙈 hides it.

## Actions

- **➕ Add** a setting; ✏️ edits a row (`/setting/<key>/`), 🗑️ deletes it.
- **Value:** a multi-line box, trimmed on save.
- **Export Physique:** downloads every logged day as CSV.

## Rules & calculations

- **Notes fill themselves:** a blank Note is filled with the app's default note for that key on save and on load.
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
| `assets/script/settings.js` | Tabs, form, default notes and secret masking |
| `assets/script/csv.js` | Export Physique |

## Related

- [Tune](tune.md) and [DRI](dri.md): the pages that save most settings.
- [Configuration](../development/configuration.md): what the service keys do.
