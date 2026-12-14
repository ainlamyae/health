# Health

Log body mass, food, workouts and sleep to your own Google Sheet, and see what they do to your weight. A static site with no server: https://ainlamyae.github.io/health/

The model behind it, basal metabolic rate, activity, the thermic effect of food, sleep deprivation, macros and body-mass trajectory, is set out in the paper at https://ainlamyae.github.io/health/paper/

## Disclaimer

This model is provided for educational and informational purposes only and is not a medical source. It does not constitute medical, dietary, or clinical advice, and the author accepts no responsibility or liability for any decision or outcome arising from its use. Consult a qualified medical practitioner or licensed dietitian or nutritionist before making any change to your diet, activity, or body mass.

## Using it

1. Press the glowing 🔑 to sign in with Google, then **Create my Health sheet**. It makes one spreadsheet in your Drive with four tabs (Physique, Nutrition, Activity, Setting), starter foods and starter exercises. The app can open only that file.
2. In **Settings**, set `HEIGHT_CM`, `BIRTH_DATE` and `SEX`; in **Tune**, choose a plan.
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

The footer's version comes from the commit messages: `feat:` raises the minor number, `feat!:` or a `BREAKING CHANGE:` footer the major, anything else the patch. A post-commit hook stamps `assets/script/version.js` and the [changelog](docs/changelog.md) into each commit. Once per clone: `git config core.hooksPath scripts/hooks`.

## Files

Own scripts and stylesheets are linked with a version (`?v=health-1`), so a browser can't mix in older files. Change it everywhere at once: `sed -i 's/?v=health-1"/?v=health-2"/' $(git ls-files '*.html')`.

- `app.html` — the app's one copy of its markup. `index.html` and every page folder (`physique/`, `tune/`, …) are stubs that build themselves from it (`assets/script/section-page.js`); `404.html` does the same for a row's address.
- `assets/script/` — `auth`, `drive`, `sheets`, `gate`: Google sign-in and the spreadsheet; `router`, `page-nav`, `side-nav`: addresses, tiles and sidebar; `health-*`: the features.
- `assets/style/styles.css` — the look, shared by the app and the paper.
- `assets/data/starter.json` — the tabs, foods and exercises a new sheet starts with.
- `assets/images/activities/` — the exercises' movement guides.
- `privacy/` — what the app reads, keeps and sends. `gym/` — redirects the Gym page's old address.

The paper:

- `paper/index.html`, `paper/assets/script.js`, `paper/assets/style.css` — assemble the files below; the stylesheet holds only what a paper adds to the app's.
- `paper/content/0 Abstract.tex` — the abstract.
- `paper/content/1 Introduction.tex` — the introduction: obesity statistics and the case for a multi-input multi-output (MIMO) view of metabolism.
- `paper/content/2 Literature Review.tex` — the literature review.
- `paper/content/3 System Diagram.tex` — the system diagrams: the forward human metabolic system (Fig. 1), its inverse used as a feedforward (Fig. 2), and the full loop with the human decision maker between them (Fig. 3).
- `paper/content/3 System Diagram.html` — Fig. 1, the forward system block diagram, as SVG for the site.
- `paper/content/3 Inverse System Diagram.html` — Fig. 2, the inverse system block diagram, as SVG for the site.
- `paper/content/3 Full Loop Diagram.html` — Fig. 3, the full-loop block diagram, as SVG for the site.
- `paper/content/4 Human Metabolic System Model.tex` — the model's equations: the body profile (including Boer and U.S. Navy lean body mass), the four basal metabolic rates (Mifflin-St Jeor, Katch-McArdle, calibrated, adapted) and their average, the energy balance, and the mass trajectory.
- `paper/content/5 Dietary Requirements.tex` — protein, dietary fiber, fat, and carbohydrate targets, plus deficit rate/magnitude safety limits.
- `paper/content/6 Case Study.tex` — the case study: a paragraph introducing the subject, then Figs. 4–9 (body mass, calorie balance, intake against the four BMRs, the macronutrient bands, activity, sleep) over 130 days of logged data.
- `paper/assets/figures/` — the case study's chart images, exported from the ledger app's Health → Chart page on its All range.
- `paper/content/7 Conclusion.tex` — the conclusion.
- `paper/content/8 Glossary.tex` — acronyms, symbols and variables, subscripts and indices.
- `paper/content/9 References.bib` — the model's bibliography.
- `paper/content/10 Appendix Interactive Calculation Sheet.html`, `paper/assets/appendix.js` — the appendix: the app's own Tune and Physique log, run on example figures.
- `paper/gym/`, `paper/assets/gym.js` — the Gym page: each workout group's exercises with load, sets x reps, rest and movement guide.
- `paper/assets/qr-health.svg` — QR code linking to the live site.
