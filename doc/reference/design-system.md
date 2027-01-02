# Design system

[Docs](../README.md) › Reference

Health's colours, type, spacing, tables, buttons and chart rules, all defined in `asset/style/style.css`.

## At a glance

- **One stylesheet:** pages and scripts carry no inline styles; scripts pass only numbers as custom properties (`--meter-pct`).
- **Apple system palette:** iOS blue, green and red on an off-white (light) or true-black (dark) page.
- **Light or dark:** follows the device, or the pick on Display (`theme-boot.js` sets `data-theme` on `<html>`).
- **Seven text colours:** text, muted, white, red, green, orange, blue; nothing else.
- **Contrast:** text is at least 4.5:1 on a card and on the page, in both themes.
- **Four type sizes, one bold:** `system-ui` at 600 weight; no italic, no all-caps.
- **Reuse before adding:** copy an existing block, row, table pattern or animation rather than writing new CSS.

## Colour tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `--color-primary` | `#007AFF` | `#0A84FF` | Blue: links, primary buttons, active range |
| `--color-income` | `#34C759` | `#30D158` | Green: good, met |
| `--color-danger` | `#FF3B30` | `#FF453A` | Red: bad, destructive |
| `--color-text` | `#1F2937` | `#E2E8F0` | Body text |
| `--color-income-text` | `#1B7A34` | `#30D158` | Green as text |
| `--color-danger-text` | `#D70015` | `#FF453A` | Red as text |
| `--color-caution-text` | `#B45309` | `#FF9F0A` | Orange as text |
| `--color-text-muted` | `#6C6C70` | `#8E8E93` | Muted text, gray tile tint |
| `--color-muted` | `#64748B` | `#64748B` | Gray button background |
| `--color-other` | `#7C3AED` | `#7C3AED` | Purple: AI tiles |
| `--color-bg` | `#F4F4F4` | `#000000` | Page |
| `--color-surface` | `#FFFFFF` | `#1C1C1E` | Cards, fields, buttons |
| `--color-border` | `#C6C6C8` | `#38383A` | Every line and border |
| `--color-error-bg` | `#FEF2F2` | `#422006` | Error box background |
| `--color-pending-bg` | `#FFF3B0` | `#574A00` | A field or Log line changed and not saved |

## Text colours

| Name | Token | Use |
|---|---|---|
| text | `--color-text` | Everything by default |
| muted | `--color-text-muted` | Hints, labels, secondary figures |
| white | `#fff` | Text on a coloured button or cell |
| red | `--color-danger-text` | Bad, over, missed, errors |
| green | `--color-income-text` | Good, met |
| orange | `--color-caution-text` | Body mass moving too slowly or too fast |
| blue | `--color-primary` | Links |

- **No new shades:** a new state reuses one of these seven.
- **On glass:** text uses `--glass-text` and `--glass-text-muted`, which resolve to text and muted.

## Surfaces

- **Page:** plain `--color-bg` on a layer of its own; it never moves.
- **Cards:** `--color-surface`, rounded `--radius-md` (8px), `--shadow-card`; every field sits in a titled card.
- **Glass:** the floating layer only: sidebar, bottom bars, account menu and wide-screen dialogs.
- **Glass tokens:** `--glass-bg`, `--glass-bg-strong`, `--glass-blur`, `--glass-border`, `--glass-highlight`.
- **Phone bars:** lighter glass (40% surface, 12px blur); every glass turns solid without blur support or with reduced transparency.
- **Tiles** (the home page's, Setting's, Insight's modes and Activity's groups): a home screen icon: an emoji, or a small drawing where none fits, on a rounded square tinted 16% with `--tile-tint`, its name under it; as many a row as fit, or the number picked on Display (`.icon-tile`).
  - They lift on hover and shrink while pressed.

| Tile kind | `--tile-tint` | Opens |
|---|---|---|
| Default | `--color-text-muted` (gray) | A page of rows |
| `form` | `#34C759` (green) | A form |
| `chart` | `#FF9500` (orange) | A chart, or the paper |
| `ai` | `--color-other` (purple) | An AI view |

## Chart colours

| Token | Value | Use |
|---|---|---|
| `--chart-good` | `--color-income` | Desired met, within band |
| `--chart-good-high` | `#166534` | Beat desired, protein over band |
| `--chart-good-light` | `#4ADE80` | Fat and fiber over band; an intake near its limit |
| `--chart-near` | `#A3E635` | Near desired |
| `--chart-warn` | `#F59E0B` | Short of desired, Gaining zone |
| `--chart-yellow` | `#EAB308` | Recomposition phase on Home's Progress card |
| `--chart-bad` | `--color-danger` | Missed desired, Too Fast zone |
| `--chart-orange` | `#D97706` | Accent series |
| `--chart-neutral` | `#9CA3AF` | Unscored (grey) |
| `--chart-blue` | `--color-primary` | In progress: today, still short; accent series |
| `--chart-purple` | `--color-other` | Too low: ate far under the desired intake |
| `--chart-cyan` | `#0891B2` | Every desired mark on Health charts |
| `--chart-indigo` | `#6366F1` | Accent series |

- **Series hues:** `seriesColor` spreads categories evenly around the colour wheel at 65% saturation, 55% lightness.
- **Lookup:** scripts read tokens through `chartColor` and `seriesColor` (`chart-base.js`), so dark mode needs no chart code.
- **Meaning:** the same on every chart, bar and figure of a day:

| Colour | Text class | Meaning |
|---|---|---|
| Green | `.income` | Met |
| Orange | `.caution` | Partly met, or worth a look |
| Red | `.expense` | Missed, or too high |
| Purple | `.too-low` | Ate too little: over the low % under the desired intake, on a finished day |
| Blue | `.still-short` | Today, not there yet |
| Grey | `.neutral` | Not scored |

- **One rule each:** `intakeGrade` judges every intake, `shareVerdict` every amount to reach, `macroBands` the macros, and `verdictOnDay` turns today's misses blue (`health-chart.js`).

## Typography

| Token | Size | Used for |
|---|---|---|
| `--text-small` | .8rem | Card content, table cells, word buttons, labels, hints, menus, badges, chart text |
| `--text-body` | 13px | Body text, breadcrumb, sidebar links, status lines |
| `--text-title` | 1.1rem | Every heading (`h1`–`h4`), emoji buttons |
| `--text-display` | 1.4rem | Landing title |
| `--input-font-size` | 13px, as body text, on every device | Every input, select and textarea |

- **Family:** Apple's own font (`-apple-system`) on its devices, Inter elsewhere, for pages, fields, Plan's formulas, charts and the paper.
- **Digits:** tabular (`tabular-nums`) on every page, field and button, so a 1 is as wide as an 8. Chart text is drawn on a canvas, which has no such setting.
- **Weight:** 600 for bold; 400 otherwise.
- **Line height:** 1.2 for text and controls, 1.5 for paragraphs.
- **No zoom on iPhone:** `maximum-scale=1.0` in every app page's viewport stops Safari zooming into a field; pinch-zoom still works.

## Spacing and effects

| Token | Value |
|---|---|
| `--space-xs` / `-s` / `-m` | .2rem / .5rem / .75rem |
| `--space-l` / `-xl` / `-xxl` | 1rem / 1.5rem / 2rem |
| `--field-pair-gap` | `--space-s`; `--space-l` at ≤ 1179px |
| `--radius-md` / `--radius-lg` | 8px / 16px |
| `--shadow-card` | Cards, tiles |
| `--shadow-dropdown` | Menus, toast, phone bars |
| `--shadow-hover` | Lift on a hovered tile or panel |
| Disabled | Opacity .5 |
| Borders | 1px; table rows .5px |

| Motion | Value |
|---|---|
| Hover and colour | .2s |
| Fold and unfold | .3s on `--ease-spring` `cubic-bezier(.2, .8, .2, 1)` |
| Page leaving | .35s, `cubic-bezier(.4, 0, 1, 1)` |
| Page arriving | .55s, `cubic-bezier(.2, .8, .2, 1)` |
| Emoji button at work | 1.1s a bounce, amber glow (`signin-glow`), at least one whole bounce |
| Heartbeat | 50 beats a minute, a pulse every 190px, along the breadcrumb's line; only while connected; still after 10 seconds untouched |
| Moves | Slides only (`down`, `up`, `sideways`), never a fade; all in `motion.js` |

## Tables

- **Width:** sized to their text (`width: fit-content`), scrolling sideways past the card.
- **In a card past 820px:** the table fills the card; only data columns grow, button and checkbox columns stay tight.
- **Cells:** 2.5px side padding, so columns sit 5px apart in every table at every width.
- **Lines:** one colour, `--color-border`: .5px between rows, 1px under the header, above a Total and at group breaks.
- **Dashed line:** 1px dashed above an Ideal/day row.
- **Level bar (`.nutrient-level-bar`):** 6px, square, full at 100% of the ideal; gray, orange when low, red under half.
- **Range bar (`.macro-bar`):** the same bar with the desired range shaded behind it, 3px taller each side; in its figure's colour: blue while today is short, green in the range, red past a cap. Every row of them is drawn by `rangeBar`.
- **Line sheet (`.line-sheet`):** a text box with each line's figures level beside it, both sides in 22px lines; a line not saved or not priced yet is `--color-pending-bg` across both (`syncLineCard`).
- **Compact:** `.table-compact` drops row lines, keeping the line under the header.
- **Row buttons:** ✏️ 📋 🧬 🗑️ always stay side by side on one line.

| Row | Height |
|---|---|
| Header or one-line text | 19px |
| Two-line text | 32px |
| Row with buttons | 29px |

| Row tint | Meaning |
|---|---|
| Green (`rgba(52, 199, 89, .13)`) | Today's row, or logged today |
| Orange (`rgba(255, 149, 0, .13)`) | Logged food not saved to Pantry |

## Buttons

| Height | Used for |
|---|---|
| 24px | Row buttons in tables |
| 30px | Every other button, same as a search box |
| One text line (25px; 29px on a phone) | A form's one-line field, same as an empty Consumption |
| 42px | Phone action bar and tiles |

- **Square emoji:** emoji buttons are square and always white, whatever role class they carry.
- **Alignment:** field text left-aligned, button text centred; the account menu is the one left-aligned list.
- **Busy:** a slow action blocks re-clicks until it settles; a word button dims and shows `…`, an emoji button bounces in a round glow like the sign-in 🔑, then settles. Only the emoji moves; the button stays put.
- **Pressed:** every other emoji button bounces and glows once.
- **Names:** the word shows on hover, to screen readers and in the breadcrumb (`… / Add`).

| Role | Class | Colour | Examples |
|---|---|---|---|
| Commit | `.btn-primary` | Blue | Create my Health sheet, active range |
| Default | `.btn` | White | Everything else |

| Emoji | Name | Emoji | Name |
|---|---|---|---|
| 💾 | Save | 🧲 | Complete (USDA) |
| ➕ | Add | 📏 | Norm |
| 📝 | Log | 💪 | Activity |
| 🔄 | Update | 🤖 | Send to AI |
| 📷 | Scan | ♻️ | Reset |
| 🧮 | Calculate | 📍 | Today |
| 🧬 | Micronutrient | ❌ | Close |
| 🔀 | Swap | 🔠 | Capitalize Names |
| 🔑 | Sign in | | |
| ✏️ | Edit | 📋 | Duplicate |
| 🗑️ | Delete | 🔗 | Merge Selected |
| ↩️ | Undo | 📝 | Log ticked |
| 👁️ | Show a key | 🙈 | Hide it |

- **Selection bars:** 🧮 Calculate on Log; 🔗 Merge, 🔠 Capitalize and 🧲 Complete on Pantry.
  - **Placement:** the count and buttons lead the page's own in the bottom bar; ❌ still closes, so untick rows to clear.

## Charts

- **Legends are switches:** each entry hides its series; a hidden entry stays dimmed and struck through so it can come back.
  - **Graded series:** one entry named after the series, its swatch a gradient of every grade colour (`legendGroup`, chart-base.js), never one entry per grade.
- **Axes refit:** hiding an entry refits the axes to what's left.
- **Health legends:** entries in words (`Healthy Body Mass`), under each dated chart; hidden names last until reload.
- **Grades:** Beat desired, Desired met, Near desired, Short of desired, Missed desired; bands use Within/Over/Under desired.
- **Desired marks:** cyan on every Health chart.
- **Trend line:** one solid neutral curve with monotone interpolation, so it can't overshoot the data.
- **Style:** after Wealthsimple: no grid lines but zero's, rounded bars and slices.
- **Health x axis:** 2 to 4 flat dates, as the width allows, first and last on the edges.
- **Health y axes:** one fixed width on every dated chart so plot areas line up.
- **Hovers:** drawn over the page, beside the pointer and kept on screen; format in [Conventions](convention.md).
- **Flush:** every chart sits directly under its card heading.

## Responsive breakpoints

| Width | Change |
|---|---|
| All | One bottom bar: Today on the home page, a page's own buttons elsewhere; account button bottom-left |
| ≥ 1180px | Sidebar navigation |
| ≤ 1179px | No sidebar; wider field gaps |
| ≥ 821px | A card's table fills the card |
| ≤ 820px | Phone layout: stacked cards, dropped columns (e.g. Muscle Group) |
| ≤ 800px | Narrower form-page gutter |
| ≤ 640px | Tap (not hover) opens nutrient sources |
| ≤ 560px | Plan keeps each formula row on one line, tightened |
| ≤ 420px | Cards one per row; one field per line |

## Stacking order

| Layer | z-index |
|---|---|
| Page chrome | 0–9 |
| Header | 10 |
| Dropdowns | 20–21 |
| Modals | 100 |
| Paper, Privacy or Copyright over the app | 105 |
| Toasts, phone suggestion lists, chart hovers | 110 |
| Confetti, warning pulse | 120 |

## Print

- **Hidden:** navigation, sidebar, footer, buttons and range pickers.
- **Breaks:** a single chart box avoids a page break, not a whole panel.
- **Shapes:** canvases keep their proportions, so donuts stay round; legend swatches print their colour.

## Related

- [Conventions](convention.md): names, units, dates and hover format.
- [Health formulas](health-formula.md): every Health formula, constant and default.
- [Navigation](../guide/navigation.md): tiles, sidebar, bottom bar, addresses, forms, motion and shortcuts.
- [Site map](site-map.md): every address and its breadcrumb.
