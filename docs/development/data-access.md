# Data access

[Docs](../README.md) › Development

How Health reads and writes Google Sheets, stays under Google's quota, and what it caches.

## At a glance

- **One wrapper:** every Sheets call goes through `sheets.js`, which adds the token and handles 401 and 429.
- **Reads are batched:** reads made within 20 ms share one `values:batchGet`, and the tab list is fetched once per load.
- **Typed text stays as typed:** text is never turned into a formula, number, date or boolean.
- **Only the app's own cells change:** your extra columns and formulas survive every edit.
- **No data cache:** every load and **Refresh** reads the sheet; none of it is kept in the browser unless [Works offline](../guide/offline.md) is on.

## Reading

- **Batching:** `getValues` calls within 20 ms go out as one `values:batchGet`; a failed batch retries range by range, so one missing tab fails only its own block.
- **Tab list:** fetched once per load and shared; dropped before and after any `batchUpdate` and on **Refresh**.
- **Per page:** each page reads only the tabs it shows (see [Architecture](architecture.md)).
- **Text cells:** read with `cellText()`, so digits Sheets stored as numbers ("711") still read as text.
- **Dates and times:** normalised to `YYYY-MM-DD` and `HH:MM`, whatever format the column displays.
- **Columns by header:** Physique and Nutrition find columns by header name; a missing header is added after the last used column.
- **No row limits:** open ranges such as `A2:F` and `A1:ZZ`, so tables can grow and wide tabs read past column Z.
- **Quoted ranges:** built with `sheetRange()` from `CONFIG.SHEETS`, so tab names with spaces work.

## Writing

- **Text written `RAW`:** names, notes and workout lines are stored exactly as typed (`=1+1`, `00123`, `1/2`, `TRUE`).
- **Mixed rows:** a row that must be `USER_ENTERED` for a date or formula writes each text cell through `sheetText()` instead.
- **Own columns only:** Physique and Nutrition edits write one cell per changed field, never the whole row.
- **Appends:** `appendValues` reads the tab and appends after the last row holding data, so a blank row inside a table can't misplace it.
- **Sheet ids:** looked up on every load, so a spreadsheet switch can't send a delete to the wrong tab; id `0` is valid.
- **A new sheet:** `createSpreadsheet` (`drive.js`) sends all four tabs and the starter rows in one request, so it is all made or none is.
- **Failures are shown:** a failed write always reaches the user as a field error, toast or alert, naming the failed step.
- **After a write:** only the affected tab is re-read and re-rendered; the page doesn't reload.
- **Busy buttons:** the clicked button shows `…` (an emoji button grows instead) and ignores clicks until the write settles; Settings saves run one at a time.
- **Several rows deleted together:** one `batchUpdate`, highest row first.

## Works offline

- **Reads:** with it on, `getValues` and the tab list keep each live answer on the device; that copy answers only when Google can't be reached.
- **No write from a copy:** `sheetsWrite` refuses while any tab on screen came from the copy, whose row numbers may be out of date.
- **A waiting day** is stored with its `base`, the version the form opened. Sending re-reads the tab, finds the day by date and writes only if the sheet still equals `base`; if it already equals the day, nothing is written, so a lost answer can't add a second row.
- **The gap that remains:** the Sheets API has no conditional write, so a change made elsewhere between that read and the write, well under a second, isn't seen.
- **One sender:** a Web Lock keeps two open tabs from sending the same day.
- **Service worker:** network first, the kept file after 4 s or no connection; Google's addresses never pass through it.

## Quota and retries

| Case | What happens |
|---|---|
| Google's limit | 60 read requests per minute per user; a request counts once however many ranges it holds |
| 429 Too Many Requests | Waits `Retry-After`, or 2, 4, 8, 16, 32 s plus jitter, up to 5 retries (about a minute), then shows Google's error |
| 401 Unauthorized | Renews the token once (inside the user's click) and re-sends the same request |
| No token at save | Signs in from the Save click first; a background read never opens a window |

- **Load cost:** the console logs `[sheets] <page> load: N requests` and `[load] <page>: page + sign-in … ms, data … ms`.

## Caching

- **Sheet data:** never cached unless Works offline is on, and even then read live when connected; a change in the sheet shows on the next load.
- **Own files:** scripts and styles are linked with `?v=health-N`, raised with every change so a browser can't mix in older ones.
- **Service worker:** `sw.js`, only while Works offline is on; otherwise `page-boot.js` removes any.
- **Clear cache** (account menu): clears Cache Storage, service workers and old `health_cache_*` keys, re-fetches own scripts and styles with `cache: 'reload'`, then reloads.
- **Kept by Clear cache:** sign-in, preferences and days saved offline.

## Related

- [Data model](../reference/data-model.md): every sheet tab, column by column.
- [Architecture](architecture.md): system, section pages, boot order, modules, tech stack.
- [Configuration](configuration.md): `CONFIG`, `Setting` keys and browser storage.
- [Security](security.md): scopes, secrets, what leaves the browser, CSP, pinned libraries.
