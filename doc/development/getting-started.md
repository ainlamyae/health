# Getting started

[Docs](../README.md) › Development

How to run your own copy of Health: Google Cloud credentials, `config.js`, a local server, the tests and API keys.

## At a glance

- **Who does this:** the developer, once; users only sign in and create or pick their sheet.
- **What you need:** a Google Cloud project, Python 3 for the local server, and Node for the tests and the version hook.
- **No build step:** edit a file, reload the page.
- **Optional keys:** AI and USDA each need a key in **Setting**; everything else works without them.

## Setup

1. **Create the Google Cloud credentials:**
   - enable the **Google Sheets API**, **Google Drive API** and **Google Picker API**;
   - create an **OAuth 2.0 Client ID** (Web application) and add your origins, e.g. `https://<user>.github.io` and `http://localhost:8000`;
   - on the same client add the app root, with its trailing slash, to **Authorized redirect URIs**, e.g. `https://<user>.github.io/<repo>/` and `http://localhost:8000/` (silent renewal and phone sign-in return there);
   - create an **API key** restricted to the Picker API and the same origins;
   - set the consent screen to **In production**, so people other than test users can sign in.
2. **Fill in `asset/script/config.js`:** `CLIENT_ID` and `PICKER_API_KEY` (see [Configuration](configuration.md)).
3. **Run it locally:** `python script/serve.py 8000`, then open `http://localhost:8000`.
4. **Turn on the git hooks:** `git config core.hooksPath script/hook` (see [Versioning](versioning.md)).

There is no template sheet to prepare: **Create my Health sheet** builds one from `asset/data/starter.json`.

## Running locally

- **Why `serve.py`:** it answers unknown paths with `404.html`, as GitHub Pages does, so row addresses like `/pantry/onion/` load.
- **Plain `http.server`:** `python -m http.server` serves every page but shows a 404 for those row addresses.
- **No stale files:** `serve.py` sends `Cache-Control: no-cache`, so an edited file shows on the next reload.
- **Scopes:** `drive.file` is not a sensitive scope, so the OAuth app needs no Google verification review.

## Tests

`node test/app.mjs` runs the app in headless Chrome against a fake Google (`test/fake-google.js`), so no account or real sheet is touched. Name groups to run only those: `node test/app.mjs reference menu`. `SHOTS=<folder>` also saves screenshots.

| Group | Checks |
|---|---|
| `structure` | Page folders, `404.html` and `app.html` match the page list |
| `signedout` | The signed-out home page, tiles and footer |
| `newuser` | Creating a sheet, logging a day line by line, Home's Consumption card against the Log's, the marks on the Log's bars, Food insight |
| `pages` | Every address opens its page |
| `phone` | Phone layout |
| `paper` | The paper: sections, tables, sample day |
| `crumb` | Breadcrumb and sidebar |
| `reference` | DRI |
| `stale` | Pages after an update |
| `heatmap` | Daily Progress, and Caloric Intake's legend |
| `layout` | Page width, no needless scrollbar, the Rotation cards' range |
| `menu` | Account menu, Setting tabs, light and dark |
| `plain` | Paper, Privacy and Copyright: their bars and moves; the licence |
| `copy` | The tab's copy of the sheet: opening on it, a changed sheet, no API keys, sign-out |
| `offline` | Works offline: saving, sending, conflicts; the heartbeat |
| `rest` | A group's page: figures, Time per Unit, rest timer and its stop question, beeps, gym music, lock-screen controls; the music through Setting, Paper and Privacy |
| `trend` | An exercise card's line and words: loads, machine help, steps and time by the week |
| `meal` | The Meal page: saving, ticking, adding to a day; a meal's Micronutrient card |
| `display` | Setting → Display: order, hidden pages and cards, theme; the home cards; Setting → Activity |
| `level` | Nutrients short of their ideal: the bars and colours in the tables and on the home card |
| `verdict` | Green, orange or red on the Estimation card and a day's form; a day with nothing logged; text contrast |
| `progress` | The Progress card under each goal: its words, Maintenance and Recomposition's bar, BMI, the days in the band, one text size and one bold title |
| `unsaved` | Every field of every page and form: yellow once changed, plain when typed back and after 💾 |
| `profile` | Setting, and what about you Plan and DRI save |
| `phase` | The phase history: Plan's table, each day on its own phase, what each Insight mode sends |
| `merge` | Setting's JSON rows; the Setting, Plan and DRI pages, with Plan's paired boxes; emoji buttons at work |

## API keys

Each key goes in **Setting → AI**, hidden until 👁️, and is kept in the `AI_JSON` row.

| Field | Service | Used for |
|---|---|---|
| `groq.api_key` | [Groq](https://groq.com) | Calculate, Scan and Insight when `provider` is `groq` |
| `openrouter.api_key` | [OpenRouter](https://openrouter.ai) | The same features when `provider` is `openrouter` |
| `usda.api_key` | [USDA FoodData Central](https://fdc.nal.usda.gov) | Ingredient lookup and micronutrients |

- **Without keys:** foods and exercises already in your tables still price; the features that need a key say which setting to add.

## Related

- [Configuration](configuration.md): `CONFIG`, `Setting` keys and browser storage.
- [Deployment](deployment.md): GitHub Pages, OAuth origin, CSP upkeep.
- [Security](security.md): scopes, secrets, what leaves the browser, CSP, pinned libraries.
