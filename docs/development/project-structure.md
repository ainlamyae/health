# Project structure

[Docs](../README.md) › Development

Every folder and file in the repository, one line each.

## At a glance

- **One copy of the markup:** `app.html`; the page folders hold copies of a small stub.
- **One stylesheet:** `assets/style/styles.css`, shared with the paper.
- **Scripts:** `assets/script/`; `health-*` are the features, the rest is the core.
- **Tools:** `scripts/` holds the local server and the version stamper; `tests/` the browser tests.

## Top level

| Path | What it is |
|---|---|
| `app.html` | Every page, form and dialog, the CSP and the script order |
| `index.html` | The home page's stub |
| `activity/`, `chart/`, `dri/`, `insight/`, `nutrition/`, `physique/`, `setting/`, `tune/` | Page folders; every one below holds a stub `index.html` |
| `gym/`, `setting/health/` | Old addresses, forwarded |
| `404.html` | Serves row addresses (`/nutrition/<name>/`); one inline script, allowed by hash |
| `paper/` | The paper, the author's own work and not open for changes; `gym/` holds the public workout guides |
| `privacy/` | What the app reads, keeps and sends |
| `assets/style/styles.css` | All styling |
| `assets/data/starter.json` | The tabs, foods, exercises and settings a new sheet starts with |
| `assets/images/` | Touch icon; `activities/` has one figure per movement |
| `sw.js` | Service worker, only while **Works offline** is on |
| `favicon.svg`, `manifest.json` | Icon and web app manifest |
| `.gitattributes` | Keeps `404.html` and `scripts/hooks/*` LF |
| `docs/` | This documentation and the generated `changelog.md` |
| `LICENSE`, `README.md` | Licence and landing page |

## Core scripts

| File | Role |
|---|---|
| `motion.js` | Page and form moves, emoji buttons at work, toast, confetti and the heartbeat, behind `window.Motion` |
| `theme-boot.js` | Before first paint on every page: the device's light or dark, and the sidebar |
| `page-boot.js` | Before first paint: hub/page classes; registers `sw.js` with **Works offline** on, else removes any service worker |
| `config.js` | `CONFIG`: Client ID, Picker key, tab names |
| `auth.js` | Google sign-in and out, token storage, silent redirect renewal, `ensureAccessToken` |
| `drive.js` | Creating the Health sheet, Picker, chosen spreadsheet id, file name |
| `sheets.js` | Sheets API wrapper: batched reads, 401 renew, 429 backoff, cell helpers |
| `cache.js` | Numeric-expression evaluator and **Clear cache** |
| `offline.js` | **Works offline**: the device's copy, waiting days, sending and conflicts |
| `shared.js` | Dates, range buttons and the row-delete request |
| `ui-helpers.js` | Table, modal, row-button, busy-button and number helpers |
| `ai.js` | Chat client for Groq or OpenRouter, including photo scans |
| `charts-base.js` | Chart theme, axes, legends, hovers, lazy `upsertChart`, 📤 export |
| `csv.js` | Export Physique |
| `gate.js` | Signed-out view, file gate and sign-in state changes |
| `version.js` | `APP_VERSION`, written by `scripts/version.cjs` |
| `app.js` | Boot, `loadDashboard`, account menu, theme change, shortcuts |
| `router.js` | Page, form and row addresses, history steps |
| `side-nav.js` | Showing and hiding the sidebar |
| `page-nav.js` | Tiles, breadcrumb, sidebar links, bottom bar and badges |
| `section-page.js` | Rebuilds `app.html` in each stub |
| `setting-groups.js` | Tune, DRI and Insight settings as JSON rows |
| `settings.js` | Settings page, default notes, masking, `saveSettingValues` |

## Health scripts

| File | Role |
|---|---|
| `health-math.js` | Pure formulas: BMR, TEF, desired intake, macro bands, trend, projection |
| `health-nutrition-temporary.js` | Logged foods not in Nutrition: list, save, swap, delete |
| `health-nutrition-usda.js` | USDA FoodData Central client with full nutrient panels |
| `health-nutrient-desired.js` | Ideal/day micronutrient amounts and gap thresholds |
| `health-nutrition.js` | Nutrition block: table, Group, USDA lookup, merge, Pull Micronutrients |
| `health-physique-estimator.js` | Calculate for food: split, table-first lookup, USDA fallback |
| `health-physique.js` | Physique block: one row per day, form, and the entries every chart reads |
| `health-physique-breakdown.js` | Physique's Calculate, Combine & Sort (merged rows summed), line sums (`300-100g`), split rounding, toast order, Consumption autocomplete |
| `health-activity-catalogue.js` | `Activity` tab catalogue: plan table, Workouts, MET and muscle lookups |
| `health-activity.js` | Activity block: logged-today ticks, Log a Workout |
| `health-activity-estimator.js` | Workout note parsing and MET-based burn |
| `health-chart.js` | Shared chart helpers, the Today cards, range control |
| `health-chart-body-mass.js` | Body Mass chart |
| `health-chart-intake.js` | Caloric Intake chart |
| `health-chart-protein.js` | Protein chart and the band chart Fiber, Fat and Carbohydrate share |
| `health-chart-fiber.js` | Fiber chart |
| `health-chart-fat.js` | Fat chart |
| `health-chart-carb.js` | Carbohydrate chart |
| `health-chart-activity.js` | Physical Activity chart |
| `health-chart-sleep.js` | Sleep chart |
| `health-chart-projection.js` | State Trend & Forecast chart, progress meters, forecast notes |
| `health-chart-energy-balance.js` | Energy Balance chart |
| `health-chart-safe-pace.js` | Safe Pace chart: weekly loss and deficit against their limits |
| `health-chart-heatmap.js` | Daily Progress heatmap |
| `health-chart-protein-rotation.js` | Protein Source Rotation bars and donut |
| `health-chart-activity-rotation.js` | Activity Rotation bars and donut |
| `health-tune-fields.js` | Tune field definitions and input helpers |
| `health-tune-render.js` | Tune's substituted formulas and section renderers |
| `health-tune.js` | Tune block: solve for any field, BMR switch, save to `Setting` |
| `health-tune-calibration.js` | BMR calibration from logged data |
| `health-reference-tables.js` | DRI's tables, their links and the calculation; no page code |
| `health-reference-macros.js` | DRI's protein, fiber, fat and carbohydrate bands, shared with Tune's Save |
| `health-reference-notes.js` | DRI's hover texts |
| `health-reference-intakes.js` | The DRI page |
| `health-insight-wellness.js` | Insight shared helpers and Wellness mode |
| `health-insight-food.js` | Insight Food mode |
| `health-insight-micronutrient.js` | Insight Micronutrient mode; the unit-column amount cells all three Micronutrients tables share |
| `health-insight-activity.js` | Insight Activity mode |
| `health-insight-protein.js` | Insight Protein mode |
| `health-insight-plan.js` | Insight Plan mode |
| `health-insight-pattern.js` | Insight Pattern mode |
| `health-insight.js` | Insight panel: modes, AI call, saved reports |

## `scripts/` and `tests/`

| File | Role |
|---|---|
| `scripts/serve.py` | Local server with GitHub Pages' `404.html` fallback |
| `scripts/version.cjs` | Version from commit messages; writes `version.js` and `docs/changelog.md` |
| `scripts/hooks/post-commit` | Runs `version.cjs --hook` after each commit |
| `scripts/hooks/commit-msg` | Strips trailer and attribution lines from commit messages |
| `tests/app.mjs` | Browser tests in headless Chrome |
| `tests/fake-google.js` | The fake Google sign-in and sheet they run against |

## Related

- [Architecture](architecture.md): how the pieces work together.
- [Versioning](versioning.md): version stamping, hooks and the changelog.
- [Site map](../reference/site-map.md): every address and its breadcrumb.
