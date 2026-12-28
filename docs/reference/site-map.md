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
| Chart | Page, under Physique | `/physique/chart/` | Tile |
| Insight | Page, under Physique | `/physique/insight/` | Tile |
| Plan | View | `/physique/insight/plan/` | Mode tile |
| Wellness | View | `/physique/insight/wellness/` | Mode tile |
| Food | View | `/physique/insight/food/` | Mode tile |
| Micronutrient | View | `/physique/insight/micronutrient/` | Mode tile |
| Activity | View | `/physique/insight/activity/` | Mode tile |
| Protein | View | `/physique/insight/protein/` | Mode tile |
| Pattern | View | `/physique/insight/pattern/` | Mode tile |
| Activity | Page | `/activity/` | Tile |
| Workouts | Form | `/activity/workouts/` | 💪 |
| `<group>` | Sub-page | `/activity/workouts/<group>/` | Group |
| Add | Form | `/activity/add/` | ➕ |
| `<activity>` | Row | `/activity/<activity>/` | Row ✏️ |
| Duplicate | Sub-page | `/activity/<activity>/duplicate/` | Row 📋 |
| Micronutrients | Page, under Physique | `/physique/micronutrients/` | Tile |
| Physique | Page | `/physique/` | Tile |
| Log | Form | `/physique/log/` | 📝 |
| `<date>` or `pattern-<n>` | Row | `/physique/<date>/` | Row ✏️; 📍 Today opens today's |
| Micronutrients | Sub-page | `/physique/micronutrients/<date>/` | Row 🧬 |
| Duplicate | Sub-page | `/physique/<date>/duplicate/` | Row 📋 |
| Nutrition | Page | `/nutrition/` | Tile |
| Add | Form | `/nutrition/add/` | ➕ |
| `<ingredient>` | Row | `/nutrition/<ingredient>/` | Row ✏️ |

- **Today:** `/physique/today/`, or today's date before today is logged, opens a new Log.

## Settings

| Breadcrumb | Kind | Address | Opened by |
|---|---|---|---|
| Settings | Page | `/setting/` | Tile |
| Tune | Page | `/setting/tune/` | 🎛️ |
| Dietary Reference Intakes | Page | `/setting/dri/` | 🎯 |
| AI | Page | `/setting/ai/` | 🤖 |
| Add | Form | `/setting/add/` | Its address only |
| `<key>` | Row | `/setting/<key>/` | Its address only; key in lowercase |

## Pages of their own

| Address | What it is |
|---|---|
| `/paper/` | The paper, with the app's calculators as its appendices |
| `/privacy/` | What the app reads, keeps and sends |

## Adding a page

- **Panel:** a `.panel` with its `data-route` in `app.html`.
- **Stub:** copy a neighbour's `<page>/index.html`, fixing its `<base>` depth and `<title>`.
- **`404.html`:** add the page to its `pages` list and update the script's hash (see [Security](../development/security.md)).
- **Tile:** its place and emoji in `TILE_ORDER` and `TILE_ICONS` (`page-nav.js`).
- **Tests and docs:** add it to `PAGES` in `tests/app.mjs`, here, and as a guide page under [Docs](../README.md).

## Related

- [Navigation](../guide/navigation.md): tiles, sidebar, bottom bar, addresses and forms.
- [Architecture](../development/architecture.md): how a stub becomes a page.
