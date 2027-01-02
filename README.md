# Health

A private, serverless dashboard for body mass, food, workouts and sleep, backed by a Google Sheet you own: https://ainlamyae.github.io/health/

The model behind it, basal metabolic rate, activity, the thermic effect of food, sleep deprivation, macros and body-mass trajectory, is set out in the paper at https://ainlamyae.github.io/health/paper/

## At a glance

- **Your data, your sheet:** every record lives in your own Google Sheet; there is no backend or database.
- **Narrow access:** Google's `drive.file` scope lets the app touch only the sheet it created or you picked.
- **Opens fast:** a page draws at once from the copy its browser tab keeps, then checks it against your sheet; the copy goes when the tab closes or you sign out ([details](doc/development/data-access.md#caching)).
- **No build step:** plain HTML, CSS and JavaScript served by GitHub Pages.
- **Opt-in services:** AI and USDA data run only once you add your own API keys.
- **Light or dark:** the app and the paper follow your device's setting, or your own pick in Setting → Display.
- **Documentation:** [doc](doc/README.md) has a guide to every page, the formulas and sheet tabs, and the developer notes.

## Pages

In the home page's own order, each page's sub-pages after it:

| Page | What it holds |
|---|---|
| **Health** | Last night's sleep, today's total energy intake (TEI), macros and TEF on bars with their desired ranges, activity, an estimate of the day's energy balance, progress toward the healthy body mass or how long you have held it with your BMI, and micronutrient gaps ([details](doc/guide/today.md)) |
| **Paper** | The model behind the app, with the app's own calculators as its appendices ([details](doc/guide/paper.md)) |
| **Chart** | Every logged day against the phase it was under: body mass, pace, calories, macros, activity, sleep and rotation |
| **Micronutrient** | The vitamins, minerals and other nutrients you ate over a range of days, against your daily amounts |
| **Insight** | An AI read of your data in six modes: Plan, Wellness, Food, Micronutrient, Activity, Pattern; each knows your current goal and the phases before it ([details](doc/guide/insight.md)) |
| **Activity** | Your exercise plan, as an icon per group and a picture card per exercise with its trend over the last 3 months, with a rest timer that ends in three beeps, with vibration on Android, and asks before a tap stops it, and gym music in random order that plays on from page to page, with its controls and the countdown on the phone's lock screen ([details](doc/guide/activity.md)) |
| **Pantry** | Your ingredient catalogue, with macros and micronutrients, filled from USDA or a label photo |
| **Meal** | Your prepared meals, one card each, added to any day, and how rich each is in vitamins and minerals ([details](doc/guide/meal.md)) |
| **Log** | The daily record: one row per day for body mass, with its rolling average, daily change and BMI, sleep, food and workout; each food or exercise you type has its figures beside it, yellow until Calculate prices it, and bars set the day against its own targets, each marked ✅ met, ⚠️ partly, ⏳ still to go or ❌ missed ([details](doc/guide/log.md)) |
| **Today** | Today's log: body mass, sleep, food and workout |
| **Setting** | Six pages: Plan, DRI, Activity, Sleep, Display and AI ([details](doc/guide/setting.md)) |
| **Plan** | The plan in phases, each kept with the date it starts and its goal (fat loss, maintenance, lean gain, recomposition), and the arithmetic behind each figure ([details](doc/guide/plan.md)) |
| **DRI** | Dietary Reference Intakes: the least and the most of each nutrient you need a day, by age, sex, body and conditions, each yours to change ([details](doc/guide/dri.md)) |
| **Activity** (in Setting) | Your whole exercise plan in one table, to add, edit, duplicate or delete, under the plan's desired activity ([details](doc/guide/setting.md)) |
| **Display** | Light, dark or the device's own; which pages, home cards and bottom-bar buttons show, and in what order; how many icons a row ([details](doc/guide/setting.md)) |
| **AI** | The AI provider and your API keys |

**Works offline**, in the account menu, opens the app and saves a day without internet, then sends it to your sheet when you are connected, never over a newer version ([details](doc/guide/offline.md)).

## Disclaimer

This model is provided for educational and informational purposes only and is not a medical source. It does not constitute medical, dietary, or clinical advice, and the author accepts no responsibility or liability for any decision or outcome arising from its use. Consult a qualified medical practitioner or licensed dietitian or nutritionist before making any change to your diet, activity, or body mass.

## Using it

1. Press the glowing 🔑 to sign in with Google, then **Create my Health sheet**. It makes one spreadsheet in your Drive with four tabs (Physique, Nutrition, Activity, Setting), starter foods and starter exercises. The app can open only that file.
2. In **Setting**, enter your keys in **AI** (🤖, step 4) and save; in **Plan** (🎛️), fill in your sex, age and height and choose a plan; in **DRI** (🎯), check your daily amounts and Save.
3. **Today** logs the day. Foods and exercises already in your tables need nothing else.
4. Optional: add your own Groq or OpenRouter key in **Setting → AI** for foods not in your table, photo scan and Insight, and a USDA key for micronutrients.

## Google Cloud setup

`asset/script/config.js` holds the OAuth client ID and the Picker API key (both public by design). The project needs the Google Sheets, Drive and Picker APIs, the `drive.file` scope, the site's origin as an authorised JavaScript origin, and `https://ainlamyae.github.io/health/` as an authorised redirect URI. The consent screen must be **In production** for people other than test users to sign in.

## Running it locally

```
python script/serve.py 8888     # serves 404.html for a row's address, as GitHub Pages does
node test/app.mjs               # browser tests, against a fake Google (test/fake-google.js)
```

## Versioning

The footer's version comes from the commit messages: `feat!:` (or a `BREAKING CHANGE:` footer) raises the major number, for a new main feature or a change to how the data is stored; `feat:` the minor, for an improvement to something that exists; anything else the patch. So far: 1 Physique, 2 Micronutrients, 3 pages and sidebar, 4 Paper, 5 body-mass goals, 6 an app on the user's own sheet, 7 DRI, 8 Works offline, 9 settings in JSON rows, 10 goal history, 11 Meal, 12 each day's loads. A post-commit hook stamps `asset/script/version.js` and the [changelog](doc/changelog.md) into each commit. Once per clone: `git config core.hooksPath script/hook`.

## Files

Own scripts and stylesheets are linked with a version (`?v=health-84`), so a browser can't mix in older files. Change it everywhere at once: `git ls-files -z '*.html' | xargs -0 sed -i 's/?v=health-[0-9]*"/?v=health-84"/'`, with the next number.

- `app.html` — the app's one copy of its markup. `index.html` and every page folder (`log/`, `setting/plan/`, …) are stubs that build themselves from it (`asset/script/section-page.js`); `404.html` does the same for a row's address.
- `asset/script/` — `auth`, `drive`, `sheet`, `gate`: Google sign-in and the spreadsheet; `route`: the one list of pages; `router`, `page-nav`, `side-nav`: addresses, tiles and sidebar; `plain-frame`: Paper, Privacy and Copyright over the running app; `health-*`: the features (`health-plan*` is [Plan](doc/guide/plan.md), `health-reference-*` is [DRI](doc/guide/dri.md)).
- `asset/style/style.css` — the look, shared by the app and the paper.
- `asset/data/starter.json` — the tabs, foods and exercises a new sheet starts with.
- `asset/image/` — the home-screen icon and the drawn dumbbell; `activity/` holds the exercises' movement guides, which belong to their owners.
- `asset/font/` — Inter, shown where Apple's own font isn't (SIL Open Font License, `OFL.txt`).
- `asset/music/` — gym songs, public domain (CC0); sources in its `CREDIT.md`.
- `script/` — the local server, the version stamper, and `page.cjs`, which writes the page folders from `route` and the song list from `asset/music/` (`node script/page.cjs`).
- `test/` — the browser tests.
- `doc/` — the documentation. Every address: [site map](doc/reference/site-map.md); every file: [project structure](doc/development/project-structure.md).
- `privacy/` — what the app reads, keeps and sends.
- `copyright/` — the licence and the work of others, as shown on the site.
- `paper/` — the paper. It is the author's own work and isn't open for changes.

## License

All rights reserved, the app and the paper alike: neither may be copied, changed or republished, in whole or in part, without the author's written permission. The gym songs and the exercise pictures are not the author's and stay under their owners' terms. See [LICENSE](LICENSE), also at `/copyright/` on the site.
