# Configuration

[Docs](../README.md) › Development

Every place Health reads configuration from: `config.js`, the `Setting` tab, and what it keeps in the browser.

## At a glance

- **`config.js`:** the OAuth Client ID, the Picker key and every tab name; none are secrets.
- **`Setting` tab:** per-user keys and preferences, edited in Setting; API keys live only here.
- **Browser storage:** sign-in, the chosen spreadsheet and view preferences; sheet data only while [Works offline](../guide/offline.md) is on.

## `config.js`

| Key | What it holds |
|---|---|
| `CLIENT_ID` | OAuth 2.0 Client ID (Web application) from Google Cloud |
| `PICKER_API_KEY` | API key for Google Picker, restricted to the Picker API and your origins |
| `SHEETS` | Tab names: `PHYSIQUE`, `ACTIVITIES`, `NUTRITION`, `SETTINGS`; every range is built from these, so a rename is one line |

## Setting keys

- **Plan and nutrients:** each key's symbol and default are in [Health formulas](../reference/health-formula.md#symbols); DRI's are in [DRI](../guide/dri.md#what-it-saves).
- **Profile (`PROFILE_JSON`):** `sex`, `birth_date`, `height_cm`, `neck_cm`, `waist_cm`, `hip_cm`, `diet`, `smoking`, `life_stage`, `menstruation`, `nutrient_gap_pct`, `supplements`.
- **Sleep (`SLEEP_JSON`):** `schedule`, `sleep_length_h`, `deprivation_pct_per_h`, `desired_h`; each is defined in the [Data model](../reference/data-model.md#sleep_json).
- **City (`WIDGET_DEFAULT_CITY`):** a row of its own, shared with Ledger, e.g. `Waterloo, ON`; its province's public holidays are days off.
- **Services (`AI_JSON`):**

| Field | Default | Meaning |
|---|---|---|
| `provider` | `groq` | `groq` or `openrouter` |
| `groq.api_key`, `openrouter.api_key` | — | The chosen provider's key |
| `groq.models`, `openrouter.models` | — | The models, e.g. `{"text": "…", "vision": "…"}` |
| `usda.api_key` | — | USDA FoodData Central lookups |

- **Masking:** `AI_JSON`, and any key ending `API_KEY`, `_TOKEN` or `_SECRET`, is masked in Setting, with a per-row reveal.
- **JSON rows:** the profile, Plan, sleep, DRI, AI and Insight settings live in a few JSON rows; the code reads each by its own key, such as `HEIGHT_CM` (`setting-group.js`).
- **A new key:** add it to its group in `SETTING_GROUPS` (`setting-group.js`), or give it a note in `SETTING_DEFAULT_NOTES` (`setting.js`) and check which Setting tab claims it (`SETTING_TABS`).

## Browser storage

`localStorage` unless noted.

| Key | Set by | Contents |
|---|---|---|
| `health_token` | `auth.js` | `{ token, expiresAt }`, shared by every open tab |
| `health_consented` | `auth.js` | `'1'` once consent is given; cleared on sign-out |
| `health_account_hint` | `auth.js` | The signed-in email, sent as `login_hint` on renewal; cleared on sign-out |
| `health_silent_renew_block` | `auth.js` | `{ at, signInRequired }` after a failed silent renewal; cleared by any sign-in |
| `health_auth_redirect` | `auth.js` | `sessionStorage`: `{ state, returnTo, silent, startedAt }` for the redirect in flight |
| `health_silent_renew_at` | `auth.js` | `sessionStorage`: when this tab last tried a silent renewal (loop guard) |
| `health_spreadsheet_id` | `drive.js` | The chosen spreadsheet's Drive id; cleared on sign-out |
| `health_side_nav` | `side-nav.js` | `'closed'` when the sidebar is hidden |
| `health_last_weigh_notified` | `health-physique.js` | Date the Weigh notification last fired |
| `health_maintenance_suggested` | `health-chart-projection.js` | Date the Maintenance toast was last offered |
| `health_activity_guesses` | `health-activity-estimator.js` | Guessed burn for workout names not yet in the sheet |
| `health_display` | `display.js` | The Display layout and theme, so a page opens with them; cleared on sign-out |
| `health_first_reads_<page>` | `sheet.js` | The addresses, not the data, that page read last time; cleared on sign-out |
| `health_tab_copy_<sheet>/<range>` | `offline.js` | `sessionStorage`: the sheet as this tab last read it, without API keys; cleared on sign-out |
| `health_motion_from` | `motion.js` | `sessionStorage`: the page just left, for the page-change motion |
| `health_offline` | `offline.js` | `'1'` while **Works offline** is on |
| `health_offline_days` | `offline.js` | Days not sent yet: `[{ spreadsheetId, date, day, base, savedAt, conflict }]`; `base` is the day as the form opened it |
| `health_offline_reload_at` | `offline.js` | `sessionStorage`: when this tab last reloaded itself on reconnecting (loop guard) |
| `health-app`, `health-sheet` | `offline.js` | Cache Storage: the app's files; the four tabs and the tab list, without API keys |

- **Light or dark** follows the device unless one is picked on [Display](../guide/setting.md) (`theme` in `DISPLAY_JSON`).

## Related

- [Getting started](getting-started.md): Google Cloud, `config.js`, local server, tests, API keys.
- [Setting](../guide/setting.md): every tab of keys.
- [Data model](../reference/data-model.md): every sheet tab, column by column.
