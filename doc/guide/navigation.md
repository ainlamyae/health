# Navigation

[Docs](../README.md) › Guide

How you move around Health: the home page and its tiles, the sidebar and bottom bar, addresses, forms, motion and shortcuts.

## At a glance

- **Home (`/`):** a tile for every page, then today's cards.
- **Breadcrumb:** the only heading (`Health / Log / Add`); every step is a link, in the same colour as the page's name; pointing at one underlines it.
- **Wide screens (≥1180px):** also a left sidebar listing every page, each page's own pages indented under it.
- **Forms are pages:** Add, Edit and views replace the page under their own address; ❌ closes them.
- **Every view has an address:** reload, Back, Forward or a shared link land on the same page, form or row.

## What it shows

### Home tiles

- **Look:** home screen icons, as many a row as the screen fits, or the number picked on [Display](setting.md). Setting opens with a card of them too, for Plan, Dietary Reference Intakes, Activity, Display and AI; so do Insight, for its modes, and Activity, for its groups.
- **Order:** Paper, Chart, Micronutrient, Insight, Activity, Pantry, Meal, Log (`route.js`), until changed on [Display](setting.md). The sidebar uses the same and ends with Setting, each main page's own pages under it, one level only, as the breadcrumb and the address have them: Plan to Pattern under Insight; Add and Today under Log; Add under Activity, Pantry and Meal; Plan, Dietary Reference Intakes, Activity, Display and AI under Setting.
- **Colour says what it opens:**

| Colour | Opens | Tiles |
|---|---|---|
| Gray | A sheet's rows | Activity (in Setting too) and its groups, Pantry, Meal, Log |
| Green | A form | Plan in Setting |
| Orange | Charts and reading | Chart, Micronutrient, Paper |
| Purple | An AI read | Insight and its mode tiles; AI in Setting |

- **Today**, in the sidebar and the bottom bar, opens its form directly.
- **Paper** opens without signing in, and glows until you do.
- **Badges:** a red pill on a tile's corner and after its breadcrumb: **Log** or **Weigh** on Log, `45d` on an Insight mode; see [Today](today.md) and [Insight](insight.md).

### Sidebar and bottom bar

- **Sidebar (wide screens):** every page, by the breadcrumb's levels; the current one is white on blue.
  - **Hide it:** the button at its top, the app icon in the breadcrumb, or Ctrl+. (⌘. on a Mac); the choice is kept in this browser.
- **Setting:** ⚙️ at the right of the breadcrumb, opposite the app icon, on every page outside Setting.
- **App icon in the breadcrumb:** on a narrower screen it goes to the home page.
- **Breadcrumb:** stays at the top while the page scrolls under it, fading from solid at the screen's edge to see-through, the footer's reverse.
- **Bottom bar:** your avatar (or 🔑 sign-in) at the left opens the account menu.
  - **On the home page:** 📍 Today; every other page has its tile.
  - **On a page or form:** that page's own buttons, ❌ last; it scrolls sideways when long.
  - **On Paper, Privacy and Copyright:** ❌, and 📑 on Paper, which opens its contents above the bar, or hides and shows the sidebar on a wide screen. Their account menu holds Open in Google Sheets and Sign out.
- **Footer:** `© ALI — Health v… — Paper — Privacy`; © opens Copyright, the licence and the work of others the app uses.

### Account menu

- **Items:** Refresh data, Clear cache, Works offline, Rename Health file, Switch spreadsheet, Open in Google Sheets, Enable notifications, Sign out.
- **Last load:** the time of the last load sits under your name and email.
- **Enable notifications:** shown until answered; lets Chrome show the daily weigh-in reminder.
- **Clear cache:** re-downloads the app's own files and reloads, for when the browser still runs an older version.
- **Works offline:** opens the app and saves days without internet; see [Works offline](offline.md).

### Opening a page

- **At once:** after the first page in a browser tab, the next ones open from the copy that tab keeps, then are checked against your sheet; a page is drawn again if the sheet changed.
- **A save waits for that check:** if the sheet did change, the save is refused with `Your sheet has changed since`; try again on the fresh page.
- **Setting's pages** always wait for the sheet.

- **Paper, Privacy and Copyright:** signed in, they open over the app, which keeps running, so the music and rest timer go on. Back returns to the page you left; ❌ goes home.

### Heartbeat

- **Connected:** a red dot draws a heart monitor's trace along the breadcrumb's line, from where its text ends, 50 beats a minute, fading out right behind the dot; the health icon beats with it.
- **It rests:** after 10 seconds without a touch, key or scroll it holds still, to spare the battery, and goes on at the next one.
- **No heartbeat:** signed out, no internet, or **Works offline** on.

## Actions

### Keyboard shortcuts

| Key | Does |
|---|---|
| `n` | Log today |
| `Esc` | Close a form or menu |
| `?` | Show or hide the shortcuts help |
| Ctrl+. / ⌘. | Hide or show the sidebar |

- **While typing:** `n` and `?` are ignored inside a field.

### Light and dark

- **Follows the device:** the app and the paper use your laptop's or phone's setting and change with it at once, unless you pick Light or Dark on [Display](setting.md).
- **Nothing typed is lost:** only the charts redraw.

### Forms

- **Save never closes:** 💾 shows "Saved" in a toast and the form stays open; an Add becomes the new row's Edit.
- **Close:** ❌, Back, Esc or a breadcrumb step close a form and return to where you were scrolled.
- **Stacked forms:** a form opened from another (a day's 🧬 view from its Edit) shows on top; closing returns to the first.
- **Slow actions:** the button shows it is busy and ignores clicks until done (saves, deletes, AI and USDA calls).
- **Deletes:** many show an Undo toast (↩️); yes/no questions use the browser's confirm box.
- **Messages:** results, progress and errors appear in one box, centred right under the breadcrumb, on every page; errors are red and stay longer.

## Rules & calculations

### Addresses

| Kind | Example |
|---|---|
| Page / form | `/setting/plan/`, `/log/add/` |
| View | `/insight/plan/` |
| Row Edit | `/pantry/chicken-breast/`, `/log/2026-10-03/` |
| Row duplicate | `/log/2026-10-03/duplicate/` |

- **Row names:** a row uses its label or date; repeats get `-2`, `-3`… in sheet order.
- **Reloading a form address** opens straight onto that form once data loads; signed out, it waits for sign-in.
- **Running locally:** row addresses need `script/serve.py` (see [Getting started](../development/getting-started.md)).
- **Full list:** [Site map](../reference/site-map.md).

### Motion

- **Down / up:** going a level deeper (home → page → form) slides the old screen up and the new one in from below; back up reverses it.
- **Sideways:** moving on the same level (next page, Plan to DRI, Paper to Privacy) slides left or right in menu order.
- **What moves:** only cards and fields; the breadcrumb, bars, sidebar and background stay put.

### Layout and accessibility

- **One layout:** it reflows by width; there is no separate mobile site.
- **Dialogs:** focus is trapped inside and returned on close; focus rings stay visible.
- **Hover text on a phone:** tap a label, table heading or option to see what a mouse shows on hover; tap again, tap elsewhere or scroll to close it. In the home cards, rows with a text are underlined with dots.
- **Hidden pages** are taken out of the tab order and find-in-page.
- **Print:** drops navigation, buttons and range pickers; a chart is never split across sheets.

## Code

| File | Role |
|---|---|
| `asset/script/page-nav.js` | Tiles, breadcrumb, bottom bar and badges |
| `asset/script/side-nav.js` | Showing and hiding the sidebar |
| `asset/script/plain-page.js` | The account circle on Paper, Privacy and Copyright |
| `asset/script/plain-frame.js` | Opening those three over the app, which keeps running |
| `asset/script/router.js` | Addresses, history and forms as pages |
| `asset/script/section-page.js` | Builds each page from `app.html` |
| `asset/script/motion.js` | Every slide, the toast and confetti |
| `asset/script/theme-boot.js` | Light or dark, before first paint |
| `asset/script/app.js` | Shortcuts and account menu |

## Related

- [Today](today.md): the cards under the tiles.
- [Site map](../reference/site-map.md): every address and breadcrumb.
- [Design system](../reference/design-system.md): colours, buttons and tables.
