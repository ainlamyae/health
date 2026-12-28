# Site map

[Docs](../README.md) › Reference

Every address in Health, with the breadcrumb step that names it. Addresses are under `https://ainlamyae.github.io/health/`.

## At a glance

- **One build:** every address loads the same `app.html`; a page folder holds only a stub.
- **Row addresses:** have no stub; GitHub Pages serves `404.html`, which loads the app and opens the row.
- **Breadcrumbs:** each node's name is its step, as in `Health / Physique / 2026-10-17 / Micronutrients`.

## Placeholders

- **`<…>`:** filled per row with a slug: lowercase words joined by hyphens (`Chicken Breast` → `chicken-breast`).
- **Repeats:** a second row with the same slug gets `-2`, then `-3`, in sheet order.

## Pages

| Breadcrumb | Kind | Address | Opened by |
|---|---|---|---|
| Health | Home | `/` | App icon, breadcrumb |
| Chart | Page | `/chart/` | Tile |
| Insight | Page | `/insight/` | Tile |
| Plan | View | `/insight/plan/` | Mode tile |
| Wellness | View | `/insight/wellness/` | Mode tile |
| Food | View | `/insight/food/` | Mode tile |
| Micronutrient | View | `/insight/micronutrient/` | Mode tile |
| Activity | View | `/insight/activity/` | Mode tile |
| Protein | View | `/insight/protein/` | Mode tile |
| Pattern | View | `/insight/pattern/` | Mode tile |
| Activity | Page | `/activity/` | Tile |
| Workouts | Form | `/activity/workouts/` | 💪 |
| `<group>` | Sub-page | `/activity/workouts/<group>/` | Group |
| Add | Form | `/activity/add/` | ➕ |
| `<activity>` | Row | `/activity/<activity>/` | Row ✏️ |
| Duplicate | Sub-page | `/activity/<activity>/duplicate/` | Row 📋 |
| Physique | Page | `/physique/` | Tile |
| Micronutrients | Form | `/physique/micronutrients/` | 🧬 |
| Log | Form | `/physique/log/` | 📝 |
| `<date>` or `pattern-<n>` | Row | `/physique/<date>/` | Row ✏️; 📍 Today opens today's |
| Micronutrients | Sub-page | `/physique/<date>/micronutrients/` | Row 🧬 |
| Duplicate | Sub-page | `/physique/<date>/duplicate/` | Row 📋 |
| Nutrition | Page | `/nutrition/` | Tile |
| Add | Form | `/nutrition/add/` | ➕ |
| `<ingredient>` | Row | `/nutrition/<ingredient>/` | Row ✏️ |
| Tune | Page | `/tune/` | Tile |
| DRI | Page | `/dri/` | Tile |

- **Today:** `/physique/today/`, or today's date before today is logged, opens a new Log.

## Settings

| Breadcrumb | Kind | Address | Opened by |
|---|---|---|---|
| Settings | Page | `/setting/` | Tile; opens on All |
| All | View | `/setting/` | Tab, Settings' own page |
| Profile | View | `/setting/profile/` | Tab |
| AI & Keys | View | `/setting/ai/` | Tab |
| Tune | View | `/setting/tune/` | Tab |
| DRI | View | `/setting/dri/` | Tab |
| AI Responses | View | `/setting/responses/` | Tab |
| Add | Form | `/setting/add/` | ➕ |
| `<key>` | Row | `/setting/<key>/` | Row ✏️; key in lowercase |

## Pages of their own

| Address | What it is |
|---|---|
| `/paper/` | The paper, with the app's calculators as its appendices |
| `/paper/gym/` | The Gym page: each workout group's exercises, open to anyone |
| `/privacy/` | What the app reads, keeps and sends |
| `/gym/`, `/setting/health/` | Old addresses, forwarded to `/paper/gym/` and `/setting/profile/` |

## Adding a page

- **Panel:** a `.panel` with its `data-route` in `app.html`.
- **Stub:** copy a neighbour's `<page>/index.html`, fixing its `<base>` depth and `<title>`.
- **`404.html`:** add the page to its `pages` list and update the script's hash (see [Security](../development/security.md)).
- **Tile:** its place and emoji in `TILE_ORDER` and `TILE_ICONS` (`page-nav.js`).
- **Tests and docs:** add it to `PAGES` in `tests/app.mjs`, here, and as a guide page under [Docs](../README.md).

## Related

- [Navigation](../guide/navigation.md): tiles, sidebar, bottom bar, addresses and forms.
- [Architecture](../development/architecture.md): how a stub becomes a page.
