# Project structure

[Docs](../README.md) › Development

Every folder and file in the repository, one line each.

## At a glance

- **One copy of the markup:** `app.html`; the page folders hold copies of a small stub, written by `script/page.cjs`.
- **One stylesheet:** `asset/style/style.css`, shared with the paper.
- **Scripts:** `asset/script/`; `health-*` are the features, the rest is the core.
- **Tools:** `script/` holds the local server, the page writer and the version stamper; `test/` the browser tests.

## Top level

| Path | What it is |
|---|---|
| `app.html` | Every page, form and dialog, the CSP and the script order |
| `index.html` | The home page's stub |
| `activity/`, `chart/`, `insight/`, `log/`, `meal/`, `micronutrient/`, `pantry/`, `setting/` | Page folders, written by `script/page.cjs`; not edited by hand |
| `404.html` | Serves row addresses (`/pantry/<name>/`); one inline script, allowed by hash |
| `paper/` | The paper, the author's own work and not open for changes |
| `privacy/` | What the app reads, keeps and sends |
| `copyright/` | The licence, word for word as `LICENSE`, and the work of others the app uses |
| `asset/style/style.css` | All styling |
| `asset/data/starter.json` | The tabs, foods, exercises and settings a new sheet starts with |
| `asset/image/` | Touch icon; `activity/` has one figure per movement |
| `asset/font/` | Inter (`inter.woff2`), its licence (`OFL.txt`) and what was changed in it (`README.md`) |
| `asset/music/` | Gym songs, `gym-music-01.mp3` and on (CC0), `CREDIT.md`, and `list.json` (file, title, artist) written by `script/page.cjs` |
| `sw.js` | Service worker, only while **Works offline** is on |
| `favicon.svg`, `manifest.json` | Icon and web app manifest |
| `.gitattributes` | Keeps `404.html` and `script/hook/*` LF |
| `doc/` | This documentation and the generated `changelog.md` |
| `LICENSE`, `README.md` | Licence and landing page |

## Core scripts

| File | Role |
|---|---|
| `motion.js` | Page and form moves, emoji buttons at work, toast, confetti and the heartbeat, behind `window.Motion` |
| `theme-boot.js` | Before first paint on every page: light or dark, as picked on Display or as the device has it, and the sidebar |
| `page-boot.js` | Before first paint: hub/page classes; registers `sw.js` with **Works offline** on, else removes any service worker |
| `route.js` | The page list: every address, name, emoji, colour and place |
| `config.js` | `CONFIG`: Client ID, Picker key, tab names |
| `auth.js` | Google sign-in and out, token storage, silent redirect renewal, `ensureAccessToken` |
| `drive.js` | Creating the Health sheet, Picker, chosen spreadsheet id, file name |
| `sheet.js` | Sheets API wrapper: batched reads, 401 renew, 429 backoff, cell helpers |
| `cache.js` | Numeric-expression evaluator and **Clear cache** |
| `offline.js` | **Works offline**: the device's copy, waiting days, sending and conflicts |
| `shared.js` | Dates, range buttons and the row-delete request |
| `ui-helper.js` | Table, modal, row-button, busy-button and number helpers |
| `ai.js` | Chat client for Groq or OpenRouter, including photo scans |
| `chart-base.js` | Chart theme, axes, legends, hovers, lazy `upsertChart`, 📤 export |
| `gate.js` | Signed-out view, file gate and sign-in state changes |
| `version.js` | `APP_VERSION`, written by `script/version.cjs` |
| `app.js` | Boot, `loadDashboard`, account menu, theme change, shortcuts |
| `router.js` | Page, form and row addresses, history steps, moving between Health and Setting in place |
| `plain-frame.js` | Paper, Privacy and Copyright in a frame over the app |
| `rest-timer.js` | Workout: the rest countdown, its beeps, and what the lock screen shows of it |
| `gym-music.js` | Workout: random gym music, faded out under the beeps, and the lock screen's controls |
| `side-nav.js` | Showing and hiding the sidebar |
| `plain-page.js` | Paper, Privacy and Copyright: the account circle in their bottom bar |
| `display.js` | Setting → Display: the home page's order and hidden items, one JSON row in the sheet |
| `page-nav.js` | Tiles, breadcrumb, sidebar links, bottom bar and badges |
| `section-page.js` | Rebuilds `app.html` in each stub |
| `phase.js` | The phase history: each phase's start date, and the settings a day was under |
| `setting-group.js` | The profile, Plan, DRI, AI and Insight settings as JSON rows |
| `setting.js` | Setting page, default notes, masking, `saveSettingValues` |

## Health scripts

| File | Role |
|---|---|
| `health-math.js` | Pure formulas: BMR, TEF, desired intake, macro bands, trend, projection |
| `health-nutrition-temporary.js` | Logged foods not in Pantry: list, save, swap, delete |
| `health-nutrition-usda.js` | USDA FoodData Central client with full nutrient panels |
| `health-nutrient-desired.js` | Ideal/day micronutrient amounts and gap thresholds |
| `health-nutrition.js` | Nutrition block: table, Group, USDA lookup, merge, Pull Micronutrients |
| `health-physique-estimator.js` | Calculate for food: split, table-first lookup, USDA fallback |
| `health-physique.js` | Physique block: one row per day, form, and the entries every chart reads |
| `health-meal.js` | Meal page: a card per dateless row, and adding the ticked ones to a day |
| `health-physique-breakdown.js` | Physique's Calculate, Combine & Sort (merged rows summed), line sums (`300-100g`), split rounding, toast order, each line beside its figures (`syncLineCard`), Consumption autocomplete |
| `health-activity-catalogue.js` | `Activity` tab catalogue: cards and their trend, the activity form, Setting's table and Desired Activity card, MET and muscle lookups |
| `health-activity.js` | Activity block: today's logged exercises, Log a Workout |
| `health-activity-estimator.js` | Workout note parsing and MET-based burn |
| `health-chart.js` | Shared chart helpers, the Today cards, the Consumption bars Home and Log share (`consumptionFigures`), the Log's marks (`verdictMark`), range control |
| `health-chart-body-mass.js` | Body Mass chart |
| `health-chart-intake.js` | Caloric Intake chart |
| `health-chart-protein.js` | Protein chart and the band chart Fiber, Fat and Carbohydrate share |
| `health-chart-fiber.js` | Fiber chart |
| `health-chart-fat.js` | Fat chart |
| `health-chart-carb.js` | Carbohydrate chart |
| `health-chart-activity.js` | Physical Activity chart |
| `health-chart-sleep.js` | Sleep chart |
| `health-sleep.js` | The sleep schedule, its bars and Setting → Sleep |
| `health-chart-projection.js` | State Trend & Forecast chart, progress meters, forecast notes |
| `health-chart-energy-balance.js` | Energy Balance chart |
| `health-chart-safe-pace.js` | Safe Pace chart: weekly loss and deficit against their limits |
| `health-chart-heatmap.js` | Daily Progress heatmap |
| `health-chart-protein-rotation.js` | Protein Source Rotation bars and donut |
| `health-chart-activity-rotation.js` | Activity Rotation bars and donut |
| `health-plan-field.js` | Plan field definitions and input helpers |
| `health-plan-render.js` | Plan's substituted formulas and section renderers |
| `health-plan.js` | Plan block: solve for any field, BMR switch, save to `Setting` |
| `health-plan-calibration.js` | BMR calibration from logged data |
| `health-reference-table.js` | DRI's tables, their links and the calculation; no page code |
| `health-reference-macro.js` | DRI's protein, fiber, fat and carbohydrate bands, shared with Plan's Save |
| `health-reference-note.js` | DRI's hover texts |
| `health-reference-intake.js` | The DRI page |
| `health-insight-wellness.js` | Insight shared helpers and Wellness mode |
| `health-insight-phase.js` | The phase block and instructions every Insight mode sends |
| `health-insight-food.js` | Insight Food mode |
| `health-insight-micronutrient.js` | Insight Micronutrient mode; the unit-column amount cells all three Micronutrients tables share |
| `health-insight-activity.js` | Insight Activity mode |
| `health-insight-plan.js` | Insight Plan mode |
| `health-insight-pattern.js` | Insight Pattern mode |
| `health-insight.js` | Insight panel: modes, AI call, saved reports |

## `script/` and `test/`

| File | Role |
|---|---|
| `script/serve.py` | Local server with GitHub Pages' `404.html` fallback |
| `script/page.cjs` | Writes the page folders, `404.html` and `app.html`'s names from `route.js`; `--check` only compares |
| `script/version.cjs` | Version from commit messages; writes `version.js` and `doc/changelog.md` |
| `script/hook/post-commit` | Runs `version.cjs --hook` after each commit |
| `script/hook/commit-msg` | Strips trailer and attribution lines from commit messages |
| `test/app.mjs` | Browser tests in headless Chrome |
| `test/fake-google.js` | The fake Google sign-in and sheet they run against |

## Related

- [Architecture](architecture.md): how the pieces work together.
- [Versioning](versioning.md): version stamping, hooks and the changelog.
- [Site map](../reference/site-map.md): every address and its breadcrumb.
