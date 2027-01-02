# Site map

[Docs](../README.md) › Reference

Every address in Health, with the breadcrumb step that names it. Addresses are under `https://ainlamyae.github.io/health/`.

## At a glance

- **One build:** every address loads the same `app.html`; a page folder holds only a stub.
- **Row addresses:** have no stub; GitHub Pages serves `404.html`, which loads the app and opens the row.
- **Breadcrumbs:** each node's name is its step, as in `Health / Log / 2026-10-17 / Micronutrient`.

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
| Pattern | View | `/insight/pattern/` | Mode tile |
| Activity | Page | `/activity/` | Tile |
| `<group>` | Row | `/activity/<group>/` | Group tile |
| Add | Form | `/activity/add/` | ➕ |
| `<activity>` | Row | `/activity/<activity>/` | Card ✏️ |
| Duplicate | Sub-page | `/activity/<activity>/duplicate/` | Its address only |
| Micronutrient | Page | `/micronutrient/` | Tile |
| Meal | Page | `/meal/` | Tile |
| Add | Form | `/meal/add/` | ➕ |
| `<number>` | Row | `/meal/<number>/` | Card ✏️ |
| Log | Page | `/log/` | Tile |
| Add | Form | `/log/add/` | ➕ |
| `<date>` | Row | `/log/<date>/` | Row ✏️; 📍 Today opens today's |
| `<date>` or `<number>` | Row | `/micronutrient/<date>/` | Row or meal card 🧬 |
| Duplicate | Sub-page | `/log/<date>/duplicate/` | Row 📋 |
| Pantry | Page | `/pantry/` | Tile |
| Add | Form | `/pantry/add/` | ➕ |
| `<ingredient>` | Row | `/pantry/<ingredient>/` | Row ✏️ |

- **Today:** `/log/today/`, or today's date before today is logged, opens a new day.

## Setting

| Breadcrumb | Kind | Address | Opened by |
|---|---|---|---|
| Setting | Page | `/setting/` | ⚙️ in the breadcrumb, sidebar |
| Plan | Page | `/setting/plan/` | 🎛️ |
| Dietary Reference Intakes | Page | `/setting/dri/` | 🎯 |
| Activity | Page | `/setting/activity/` | 💪 |
| Add | Form | `/setting/activity/add/` | ➕ |
| `<activity>` | Row | `/setting/activity/<activity>/` | Row ✏️ |
| Duplicate | Sub-page | `/setting/activity/<activity>/duplicate/` | Row 📋 |
| Sleep | Page | `/setting/sleep/` | 🌙 |
| Display | Page | `/setting/display/` | 🖥️ |
| AI | Page | `/setting/ai/` | 🤖 |
| Add | Form | `/setting/add/` | Its address only |
| `<key>` | Row | `/setting/<key>/` | Its address only; key in lowercase |

## Pages of their own

| Address | What it is |
|---|---|
| `/paper/` | The paper, with the app's calculators as its appendices |
| `/privacy/` | What the app reads, keeps and sends |
| `/copyright/` | The licence, and the work of others the app uses; © in every footer opens it |

## Adding a page

Every page is one entry in `asset/script/route.js`: its address, name, emoji, colour and place.

1. **List:** add the entry to `route.js`.
2. **Panel:** add a `.panel` with the same `data-route` to `app.html`; a page a button opens needs that button's `data-route`.
3. **Table:** add its address above.
4. **Write:** `node script/page.cjs` makes its folder and updates `404.html` and the names in `app.html`. It writes nothing, and says why, while any of these disagree.

- **Rename:** change `name` in the list, then step 4.
- **Move:** change `route` in the list, the `data-route` in `app.html` and the scripts that name it, then step 4; the old folder is removed. Add the old address to `MOVED_PAGES` (`router.js`), so links to it still work.
- **Check:** `node script/page.cjs --check` writes nothing and fails if anything is out of step; the `structure` tests run it.
- **Docs:** add a guide page under [Docs](../README.md).

## Related

- [Navigation](../guide/navigation.md): tiles, sidebar, bottom bar, addresses and forms.
- [Architecture](../development/architecture.md): how a stub becomes a page.
