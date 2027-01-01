# Security

[Docs](../README.md) › Development

What Health can reach, what leaves the browser, and how the pages guard against injected code.

## At a glance

- **Own data, own sheet:** each user's data lives in their own Google spreadsheet; there is no backend and no password store.
- **Narrowest scope:** `drive.file` reaches only files the app created or the user picked.
- **Opt-in services:** AI and USDA run only with the user's own keys, and only on a click. The city look-ups run only in Setting → Sleep.
- **Strict CSP:** every page refuses inline scripts and unknown hosts.
- **On the device:** each open tab keeps a copy of the sheet until it closes or you sign out; anything longer needs [Works offline](../guide/offline.md) on, and turning that off or signing out removes it. Neither copy holds API keys. The Display layout is kept too, until signing out.
- **Pinned libraries:** every CDN file has an exact version and an integrity hash.

## Scopes and secrets

| Item | Secret? | Notes |
|---|---|---|
| `drive.file` | — | Only files the app created or the user picked in Picker; can't list the rest of Drive |
| `userinfo.email`, `userinfo.profile` | — | Account avatar and name only |
| `CLIENT_ID`, `PICKER_API_KEY` | No | Public in `config.js`; access is enforced by OAuth consent and file ownership |
| Groq, OpenRouter and USDA API keys (`AI_JSON`) | Yes | Stored in the user's `Setting` tab, never committed |

- **Redirect renewal:** the token comes back in the URL fragment, which never reaches a server; `auth.js` removes it from the address and history at once and accepts it only with the random `state` this tab sent, so a crafted link can't plant another account's token. Its scopes are the same as the popup's.
- **Masking:** Setting masks `AI_JSON` and any key ending `_API_KEY`, `_TOKEN` or `_SECRET`; a per-row reveal resets on reload.

## What leaves the browser

| Service | When | What is sent |
|---|---|---|
| AI: Calculate | Calculate clicked | The typed ingredient text, unless every line is a weight or count of a food in Pantry; for workouts, only names missing from the `Activity` tab |
| AI: Scan | Log or Pantry **Scan** | The chosen photo (Pantry: resized to 1600 px JPEG) and the nutrient names it may fill |
| AI: every Insight mode | **Send to AI** | The current goal, and the dates, goal and desired figures of each phase the range (or the period before it) reaches into |
| AI: Wellness Insight | **Send to AI** | Age, height, BMI, body mass, healthy body mass, aggregated averages, for each phase too |
| AI: Food Insight | **Send to AI** | Age, sex, height, body mass, ingredient list by Group and your question |
| AI: Micronutrient Insight | **Send to AI** | Age, sex, height, body mass, USDA-measured nutrient totals and their Ideal/day figures |
| AI: Activity Insight | **Send to AI** | Activity-type, per-phase and per-muscle-group breakdown |
| AI: Plan Insight | **Send to AI** | Plan settings (height, age, sex, body mass, desired activity, fat-loss rate, protein rule) and averages |
| AI: Pattern Insight | **Send to AI** | Profile and period averages over Plan's L_p days |
| USDA | Pantry lookup or Calculate fallback | The ingredient name |
| Open-Meteo | Typing a city in Setting → Sleep that isn't in the app's list | The letters typed |
| BigDataCloud | 📍 in Setting → Sleep, once the browser allows it | The location's latitude and longitude |

## Content-Security-Policy

GitHub Pages can't send headers, so every page (`app.html`, each stub, `404.html`) carries the same policy in a `<meta http-equiv="Content-Security-Policy">`.

| Directive | Allows |
|---|---|
| `default-src` | `'self'` |
| `script-src` | `'self'`, `accounts.google.com/gsi/client`, `apis.google.com`, `cdn.jsdelivr.net/npm/`; `404.html` adds one `sha256-` hash |
| `style-src` | `'self'`, `'unsafe-inline'` (inline `style` attributes from the app and Google sign-in), `accounts.google.com/gsi/style` |
| `img-src` | `'self'`, `data:`, `blob:`, any `https:` (Activity images are URLs from the sheet) |
| `connect-src` | `'self'`, Sheets, `www.googleapis.com`, Google sign-in, jsDelivr, Groq, OpenRouter, USDA, Open-Meteo and BigDataCloud (the city in Setting → Sleep) |
| `frame-src` | `'self'` (Paper, Privacy and Copyright over the app), Google sign-in, `docs.google.com`, `drive.google.com` (Picker) |
| `object-src` | `'none'` |
| `base-uri`, `form-action` | `'self'` |

- **No inline scripts:** start-up code lives in `theme-boot.js` and `page-boot.js`, so injected `<script>`, `onerror=` and `javascript:` URLs are refused.
- **`404.html`'s inline script:** sets `<base>` before any relative URL resolves; it is allowed by its SHA-256 hash.
- **Keep the hash valid:** `.gitattributes` keeps `404.html` LF; after editing that script, run `node script/page.cjs`, which rewrites the hash.
- **New host or page:** add it to the policy on every page (see [Deployment](deployment.md)).
- **Without a policy:** the pages of their own, `paper/`, `privacy/` and `copyright/`.

## Pinned libraries

| File | Version | Loaded by |
|---|---|---|
| Chart.js | 4.6.1 (`dist/chart.umd.min.js`) | `app.html` |

- **Why:** a new release or a changed file at the same URL fails its hash and is refused instead of run.
- **Upgrade:** change the version, then replace the hash with `sha384-` plus the output of `curl -s <url> | openssl dgst -sha384 -binary | openssl base64 -A`.
- **Google's scripts:** sign-in and Picker can't be pinned; Google serves them unversioned and changes them in place.

## Data from the sheet and APIs

- **Never parsed as HTML:** text from the sheet or an API is placed with `textContent` or `createTextNode`.

## Related

- [Deployment](deployment.md): GitHub Pages, OAuth origin, CSP upkeep.
- [Configuration](configuration.md): `CONFIG`, `Setting` keys and browser storage.
- [Architecture](architecture.md): system, section pages, boot order, modules, tech stack.
- [Getting started](getting-started.md): Google Cloud, `config.js`, local server, tests, API keys.
