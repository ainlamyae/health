# Architecture

[Docs](../README.md) › Development

How Health is put together: a static site that talks to Google's APIs straight from the browser, one page shell, and many plain scripts.

## At a glance

- **No server:** GitHub Pages serves static files; the browser calls Google Sheets with the user's own OAuth token.
- **One markup file:** `app.html` holds every page and form; each address is a stub that fetches it and shows one page.
- **No build step:** vanilla ES6+ in classic `<script>` tags sharing one global scope, loaded in a fixed order.
- **Sheets is the database:** each user's own spreadsheet, reached through `drive.file`.
- **Optional services:** AI and USDA run only with the user's own keys from the `Setting` tab.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | HTML5, CSS3, vanilla JavaScript (ES6+); no framework, no bundler |
| Charts | [Chart.js](https://www.chartjs.org/) |
| Sign-in | [Google Identity Services](https://developers.google.com/identity) OAuth 2.0 token client (popup); OAuth 2.0 browser redirect for renewal and phone sign-in |
| File choice | [Google Picker API](https://developers.google.com/drive/picker) |
| Data | Google Sheets API v4; Google Drive API v3 for the file name |
| AI and nutrition | [Groq](https://groq.com/) or [OpenRouter](https://openrouter.ai/) chat completions; [USDA FoodData Central](https://fdc.nal.usda.gov/) |
| Hosting | GitHub Pages |

## System diagram

```mermaid
flowchart TD
    subgraph Browser["Browser: GitHub Pages static site"]
        App["app.html + style.css + asset/script/*.js"]
        Store[("localStorage<br/>sign-in, preferences,<br/>days saved offline")]
        App <--> Store
    end
    GIS["Google Identity Services<br/>drive.file, userinfo.email, userinfo.profile"]
    Picker["Google Picker"]
    Sheets["Sheets API v4"]
    Drive["Drive API v3"]
    Sheet[("The user's own Health spreadsheet")]
    Opt["Opt-in, user's own keys:<br/>Groq / OpenRouter, USDA"]

    App -- "token request" --> GIS
    GIS -- "access token" --> App
    App -- "pick spreadsheet" --> Picker
    App -- "Bearer token" --> Sheets
    Sheets --> Sheet
    App -- "file name" --> Drive
    App -.-> Opt
```

## Pages

- **Two sections:** Health, whose home is the app root and whose pages sit right under it (`/log/`), and Setting (`/setting/`), whose first block is its own page (`data-solo`) with the others under it: `/setting/plan/`, `/setting/dri/`, `/setting/activity/`, `/setting/sleep/`, `/setting/display/`, `/setting/ai/`.
- **Stubs:** each address is a folder with a small `index.html` (CSP, `<base>`, title, `theme-boot.js`, `motion.js`, `section-page.js`); only `<base>` and `<title>` differ. `script/page.cjs` writes them from the page list, `route.js`.
- **Loader:** `section-page.js` fetches `app.html`, replays its head, body and scripts into the stub, and hides the other section.
- **Hidden, not removed:** the rest stays in the DOM, so every renderer finds its elements.
- **Routing:** `router.js` reads the rest of the path from `healthSectionPage.route`, opens that page or form, and keeps the address in step.
- **One slug, two pages:** `activity` is a page in both sections; a slug is looked up in the section on screen (`routedPanel`, `router.js`).
- **Moved pages:** an old address is swapped for the new one before the router reads it (`MOVED_PAGES`, `router.js`): `/setting/tune/` is `/setting/plan/`.
- **Row addresses:** `/pantry/<name>/`, `/log/<date>/` and similar have no folder; GitHub Pages serves `404.html`, which sets `<base>` and loads the loader.
- **Slugs:** lowercase with hyphens, set by `data-route` on panels and buttons.
- **Stacked forms:** each form is a history step, so Back closes the innermost one.

## Boot and data flow

```mermaid
flowchart TD
    Head["head: motion.js, theme-boot.js, page-boot.js<br/>theme, sidebar, hub/page classes"] --> Scripts["App scripts in order,<br/>replayed by section-page.js"]
    Scripts --> Route["routeDashboard: panel toggles, page nav, router"]
    Route --> Boot["bootDashboard: gate, menus, controls, shortcuts"]
    Boot --> Auth{"Stored token<br/>still valid?"}
    Auth -- no --> Renew{"Signed in here before<br/>and nothing open?"}
    Renew -- yes --> Silent["Silent redirect renewal<br/>(prompt=none, same window)"]
    Silent -- "token" --> File
    Silent -- "Google needs sign-in" --> Out
    Renew -- no --> Out["Signed-out view with 🔑<br/>no popup opens on load"]
    Out -- "🔑 click" --> Consent["Google sign-in"] --> File
    Auth -- yes --> File{"Spreadsheet<br/>chosen?"}
    File -- no --> Gate["File gate:<br/>Create my Health sheet / Use a sheet I already have"] --> Load
    File -- yes --> Load["loadDashboard: settings + the page's tabs,<br/>batched reads, Promise.allSettled"]
    Load --> Idle(["Interactive"])
    Idle -- "save / delete" --> Write["Sheets write"] --> Reread["Re-read that tab, re-render"] --> Idle
    Idle -- "Refresh" --> Load
```

- **Before first paint:** `theme-boot.js` (every page) sets the device's theme and the sidebar; `page-boot.js` sets the hub/page classes and registers the service worker with **Works offline** on, else removes any.
- **Start-up hooks:** `app.js` registers `routeDashboard` with `onRoute()` and `bootDashboard` with `onBoot()`.
- **Google's script isn't waited for:** with a valid stored token the data loads while it arrives; it is needed only to sign in.
- **Route first:** `html[data-routing]` hides content until the route step runs, so a reload never shows the home page before the right one.

## Sign-in

- **On load:** a stored token with over 5 minutes left is used; otherwise, for someone who has signed in on this browser before, the page renews silently (below) before loading anything; failing that it shows signed-out with the 🔑 icon.
- **Expiry:** tokens last about an hour and there is no refresh token (that needs a server-held secret); at expiry the page renews silently if it can, else goes signed-out quietly.
- **Silent redirect renewal:** the page itself goes to Google's authorize endpoint with `prompt=none` and the account's email as `login_hint`, and Google sends it straight back to the app root with a new token in the URL fragment. It runs in the page's own window, so it uses the Google session that window keeps, which usually lasts weeks to months; nothing is shown and no tap is needed.
- **When it runs:** on load, at expiry, and on returning to the app with under 5 minutes left; only on a visible page with no form or dialog open, online, after a sign-in here before.
- **Coming back:** `auth.js` reads the fragment as it loads, removes it from the address and history, checks its `state` against the one this tab sent (kept in `sessionStorage`), stores the token and returns to the page the user was on.
- **When Google says no:** `login_required` and similar stop silent attempts until the next successful sign-in; other errors wait 10 minutes; one tab never tries twice within a minute, so it cannot loop.
- **🔑 on phones and home-screen apps:** signs in by the same redirect (Google's normal screens, consent only the first time) instead of GIS's popup, which there opens a separate browser that often has no Google session and can't hand the token back. On a computer, and on a phone with a form open, the popup stays, so no typing is lost.
- **Across tabs:** signing in on one tab signs in the others through the `storage` event.
- **Before a write:** a capture-phase listener (`setupAuthGatedActions`, `app.js`) awaits a token before any button that opens a form or edits the sheet.
- **Token check:** `ensureAccessToken()` returns a token with over 2 minutes left at once; otherwise it opens sign-in, but only inside a user click.
- **At save:** a 401 renews the token once and re-sends the same request, so a long-open form still saves.
- **Sign-out:** revokes the token and clears the token, the tab's copy of the sheet, consent flag, account hint, renewal state, and chosen spreadsheet.

## What each page loads

- **Health pages:** Setting, Activity, Physique and Nutrition, in batched reads (see [Data access](data-access.md)).
- **Setting:** the Setting tab; its Plan, DRI and Activity pages read the log and the Activity tab too.
- **Between Health and Setting:** no page load; the router shows the other section in place and reads its tabs again (`enterSection`, `router.js`).
- **Paper, Privacy and Copyright:** signed in, they open in a frame over the app at their own address (`plain-frame.js`), so the music and rest timer go on. Opened directly, reloaded or signed out, they load as pages of their own.
- **Opens on:** the tab's copy of the sheet, on every page but Setting's, then the sheet itself (see [Data access](data-access.md#caching)).
- **Only what is on screen is drawn:** the home page's cards and each block wait until they are shown.
- **One-off repairs** (missing figures, unit amounts into grams) run when the browser is idle.
- **Charts:** built lazily by `upsertChart` (`chart-base.js`) once a chart box scrolls into view.
- **Insight:** nothing is computed on load; a mode click builds its preview, and **Send to AI** sends what is on screen.
- **Refresh:** re-reads every range, the tab list included.

## Module map

Scripts load in this order; [Project structure](project-structure.md) has one line per file.

| Layer | Files |
|---|---|
| Head (before paint) | `motion.js`, `theme-boot.js`, `page-boot.js` |
| External | Google sign-in and Picker (async), Chart.js (deferred) |
| Core | `config.js`, `auth.js`, `drive.js`, `sheet.js`, `cache.js`, `offline.js`, `shared.js`, `ui-helper.js`, `ai.js` |
| Nutrition services | `health-nutrition-usda.js`, `health-nutrient-desired.js`, `health-nutrition.js`, `health-nutrition-temporary.js`, `health-physique-estimator.js` |
| Charts | `chart-base.js`, `health-math.js`, `health-chart.js`, `health-chart-*.js` |
| Pages | `health-activity*.js`, `health-physique*.js`, `health-meal.js`, `phase.js`, `setting-group.js`, `setting.js`, `display.js`, `rest-timer.js`, `gym-music.js` |
| Insight, Plan and DRI | `health-insight-*.js`, `health-insight.js`, `health-plan*.js`, `health-reference-*.js`, the two rotation charts |
| Shell | `gate.js`, `version.js`, `app.js`, `router.js`, `plain-frame.js`, `side-nav.js`, `page-nav.js` |
| Stubs only | `section-page.js` |

- **Order matters:** a file may use globals from any file above it at load time, and from any file once boot runs.
- **No page code:** `health-math.js` and `health-reference-table.js` only calculate.
- **Animation:** `motion.js` animates pages, behind `window.Motion`.

## Related

- [Project structure](project-structure.md): every file, one line each.
- [Data access](data-access.md): Sheets read/write rules, batching, quota, caching.
- [Security](security.md): scopes, secrets, what leaves the browser, CSP, pinned libraries.
- [Site map](../reference/site-map.md): every address and its breadcrumb.
