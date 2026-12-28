# Health

A private, serverless dashboard for body mass, food, workouts and sleep, backed by a Google Sheet you own: https://ainlamyae.github.io/health/

The model behind it, basal metabolic rate, activity, the thermic effect of food, sleep deprivation, macros and body-mass trajectory, is set out in the paper at https://ainlamyae.github.io/health/paper/

## At a glance

- **Your data, your sheet:** every record lives in your own Google Sheet; there is no backend or database.
- **Narrow access:** Google's `drive.file` scope lets the app touch only the sheet it created or you picked.
- **No build step:** plain HTML, CSS and JavaScript served by GitHub Pages.
- **Opt-in services:** AI and USDA data run only once you add your own API keys.
- **Light or dark:** the app and the paper follow your device's setting.
- **Documentation:** [docs](docs/README.md) has a guide to every page, the formulas and sheet tabs, and the developer notes.

## Pages

In the order of the home page and the sidebar:

| Page | What it holds |
|---|---|
| **Health** | Today's energy budget, macros, activity and sleep, progress toward the healthy body mass, and micronutrient gaps |
| **Paper** | The model behind the app, with the app's own calculators as its appendices ([details](docs/guide/paper.md)) |
| **Chart** | Every logged day against the plan: body mass, pace, calories, macros, activity, sleep and rotation |
| **Micronutrients** | The vitamins, minerals and other nutrients you ate over a range of days, against your daily amounts |
| **Insight** | An AI read of your data in seven modes: Plan, Wellness, Food, Micronutrient, Activity, Protein, Pattern |
| **Activity** | Your exercise catalogue and plan |
| **Physique** | The daily log: one row per day for body mass, sleep, food and workout; Calculate prices them into calories, macros and burn |
| **Nutrition** | Your ingredient catalogue, with macros and micronutrients, filled from USDA or a label photo |
| **Tune** | The plan by goal (fat loss, maintenance, lean gain, recomposition), with the arithmetic behind each figure |
| **Workouts** | A picture guide to the exercises of each group |
| **Today** | Today's log: body mass, sleep, food and workout |
| **DRI** | Dietary Reference Intakes: the least and the most of each nutrient you need a day, by age, sex, body and conditions, each yours to change ([details](docs/guide/dri.md)) |
| **Settings** | Every preference and API key, by where it comes from: your profile, AI and keys, Tune and DRI. Only settings the app uses are listed |

**Works offline**, in the account menu, opens the app and saves a day without internet, then sends it to your sheet when you are connected, never over a newer version ([details](docs/guide/offline.md)).

## Disclaimer

This model is provided for educational and informational purposes only and is not a medical source. It does not constitute medical, dietary, or clinical advice, and the author accepts no responsibility or liability for any decision or outcome arising from its use. Consult a qualified medical practitioner or licensed dietitian or nutritionist before making any change to your diet, activity, or body mass.

## Using it

1. Press the glowing 🔑 to sign in with Google, then **Create my Health sheet**. It makes one spreadsheet in your Drive with four tabs (Physique, Nutrition, Activity, Setting), starter foods and starter exercises. The app can open only that file.
2. In **Settings → Profile**, fill in your sex, birth date and height, then your keys in **AI & Keys** (step 4); in **Tune**, choose a plan; in **DRI**, check your daily amounts and Save.
3. **Today** logs the day. Foods and exercises already in your tables need nothing else.
4. Optional: add your own Groq or OpenRouter key in **Settings → AI & Keys** for foods not in your table, photo scan and Insight, and a USDA key for micronutrients.

## Google Cloud setup

`assets/script/config.js` holds the OAuth client ID and the Picker API key (both public by design). The project needs the Google Sheets, Drive and Picker APIs, the `drive.file` scope, the site's origin as an authorised JavaScript origin, and `https://ainlamyae.github.io/health/` as an authorised redirect URI. The consent screen must be **In production** for people other than test users to sign in.

## Running it locally

```
python scripts/serve.py 8888     # serves 404.html for a row's address, as GitHub Pages does
node tests/app.mjs               # browser tests, against a fake Google (tests/fake-google.js)
```

## Versioning

The footer's version comes from the commit messages: `feat!:` (or a `BREAKING CHANGE:` footer) raises the major number, for a new main feature or a change to how the data is stored; `feat:` the minor, for an improvement to something that exists; anything else the patch. So far: 1 Physique, 2 Micronutrients, 3 pages and sidebar, 4 Paper, 5 body-mass goals, 6 an app on the user's own sheet, 7 DRI, 8 Works offline. A post-commit hook stamps `assets/script/version.js` and the [changelog](docs/changelog.md) into each commit. Once per clone: `git config core.hooksPath scripts/hooks`.

## Files

Own scripts and stylesheets are linked with a version (`?v=health-50`), so a browser can't mix in older files. Change it everywhere at once: `sed -i 's/?v=health-50"/?v=health-51"/' $(git ls-files '*.html')`.

- `app.html` — the app's one copy of its markup. `index.html` and every page folder (`physique/`, `tune/`, …) are stubs that build themselves from it (`assets/script/section-page.js`); `404.html` does the same for a row's address.
- `assets/script/` — `auth`, `drive`, `sheets`, `gate`: Google sign-in and the spreadsheet; `router`, `page-nav`, `side-nav`: addresses, tiles and sidebar; `health-*`: the features (`health-reference-*` is [DRI](docs/guide/dri.md)).
- `assets/style/styles.css` — the look, shared by the app and the paper.
- `assets/data/starter.json` — the tabs, foods and exercises a new sheet starts with.
- `assets/images/activities/` — the exercises' movement guides.
- `privacy/` — what the app reads, keeps and sends. `gym/` and `setting/health/` — redirect old addresses.
- `paper/` — the paper. It is the author's own work and isn't open for changes.

## License

All rights reserved, the app and the paper alike: neither may be copied, changed or republished, in whole or in part, without the author's written permission. See [LICENSE](LICENSE).
