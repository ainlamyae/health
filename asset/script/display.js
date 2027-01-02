// Setting → Display: light or dark, and which pages, home cards and bottom-bar buttons show, in
// what order. All of it is one row of the Setting tab, DISPLAY_JSON:
//   { "theme": "system" | "light" | "dark", "icons": 8, "pages": { "order": [...], "hidden": [...] }, "cards": {...}, "bar": {...} }
// No row: the app's own layout, the page list's (route.js) and HOME_CARDS'.
//
// Hiding only leaves something off the screen: its address, data and figures stay.

const DISPLAY_KEY = 'DISPLAY_JSON';
// The device's copy, so the next load starts in the right layout instead of jumping to it.
const DISPLAY_STORAGE_KEY = 'health_display';

// The home page's cards, by data-card in app.html; Icons is the page tiles' (buildPageTiles,
// page-nav.js). `wide`: always the page's full width.
const HOME_CARDS = [
  { id: 'icons', name: 'Icons', wide: true },
  { id: 'progress', name: 'Progress', wide: true },
  { id: 'sleep', name: 'Sleep' },
  // Its name before, kept so a saved order still finds it.
  { id: 'macronutrient', name: 'Consumption' },
  { id: 'activity', name: 'Activity' },
  { id: 'status', name: 'Estimation' },
  { id: 'gaps', name: 'Micronutrient Gaps', wide: true },
];

// Setting is the breadcrumb's icon (page-nav.js).
const homePages = (onBar) => APP_SECTIONS.health.pages.filter((page) => page.route !== 'settings' && (page.tile === false) === onBar)
  .map((page) => ({ id: page.route, name: page.name, icon: page.icon }));

// The buttons of every bottom bar, by what they do: `data-bar` in app.html. The same one holds on
// each page and form that has it. ❌ isn't listed: it keeps the right end.
const BAR_BUTTONS = [
  ...homePages(true),
  { id: 'music', name: 'Music', icon: '🎵' },
  { id: 'scan', name: 'Scan', icon: '📷' },
  { id: 'micronutrients', name: 'Micronutrients', icon: '🧬' },
  { id: 'complete', name: 'Complete', icon: '🧲' },
  { id: 'calculate', name: 'Calculate', icon: '🧮' },
  { id: 'norm', name: 'Norm', icon: '📏' },
  { id: 'merge', name: 'Merge Selected', icon: '🔗' },
  { id: 'capitalize', name: 'Capitalize Names', icon: '🔠' },
  { id: 'ai', name: 'Send to AI', icon: '🤖' },
  { id: 'reset', name: 'Reset', icon: '♻️' },
  { id: 'update', name: 'Update', icon: '🔄' },
  { id: 'swap', name: 'Swap', icon: '🔀' },
  { id: 'add', name: 'Add', icon: '➕' },
  { id: 'log', name: 'Log', icon: '📝' },
  // Always shown: nothing else stops the timer, or saves.
  { id: 'timer', name: 'Rest Timer', icon: '⏱️', locked: true },
  { id: 'save', name: 'Save', icon: '💾', locked: true },
];

// Each list the page offers, in the app's own order.
const DISPLAY_LISTS = { pages: homePages(false), cards: HOME_CARDS, bar: BAR_BUTTONS };

let displayText = '';
try { displayText = localStorage.getItem(DISPLAY_STORAGE_KEY) ?? ''; } catch (e) {}

// One list as `text` has it: every item in its order, each with `hidden`. An item the text
// doesn't know (new since it was saved) goes after the one it follows in the app's order.
function displayList(name, text = displayText) {
  const items = DISPLAY_LISTS[name];
  const saved = parseJsonObject(text)?.[name] ?? {};
  const ids = (list) => (Array.isArray(list) ? [...new Set(list)] : []).filter((id) => items.some((item) => item.id === id));
  const order = ids(saved.order);
  items.forEach((item, i) => {
    if (!order.includes(item.id)) order.splice(i ? order.indexOf(items[i - 1].id) + 1 : 0, 0, item.id);
  });
  const hidden = ids(saved.hidden);
  return order.map((id) => items.find((item) => item.id === id))
    .map((item) => ({ ...item, hidden: !item.locked && hidden.includes(item.id) }));
}

// Icons a row: the number picked, or null for as many as fit (style.css, .icon-tiles).
const ICON_ROW_COUNTS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
function pickedIconRow(text = displayText) {
  const count = parseJsonObject(text)?.icons;
  return ICON_ROW_COUNTS.includes(count) ? count : null;
}

function applyIconRow() {
  const count = pickedIconRow();
  document.documentElement.style.setProperty('--icon-row', count ?? '');
  document.documentElement.style.setProperty('--icon-min', count ? '3.5rem' : '');
}
applyIconRow();

// Home's pages and shortcuts in the user's order, each entry with `hidden`, then Setting
// (sectionEntries). The bar's other buttons aren't pages, whatever their names (Log).
function orderHomeEntries(entries) {
  return [...[...displayList('pages'), ...displayList('bar').filter(({ id }) => homePages(true).some((page) => page.id === id))]
    .map(({ id, hidden }) => ({ ...entries.find((entry) => entry.key === id), hidden })), entries.find(({ key }) => key === 'settings')];
}

// --- The home page's cards. Wide ones take a line; those between them share one in two
// columns: Activity and Estimation beside the others, else turn about.
const HOME_SIDE_CARDS = ['activity', 'status'];
function layoutHomeCards() {
  const group = document.getElementById('health');
  const cards = new Map(HOME_CARDS.map(({ id }) => [id, group.querySelector(`[data-card="${id}"]`)]));
  // Icons has no card until the home page first shows (buildSectionNav), which lays them out again.
  const list = displayList('cards').filter(({ id }) => cards.get(id));
  const before = group.querySelector(':scope > .panel');
  const grids = [...group.querySelectorAll('.today-glance-cards')];
  let run = [];
  const closeRun = () => {
    if (!run.length) return;
    const grid = document.createElement('div');
    grid.className = 'cards today-glance-cards';
    const isSide = ({ id }) => HOME_SIDE_CARDS.includes(id);
    const [side, others] = [run.filter(isSide), run.filter((item) => !isSide(item))];
    const columns = side.length && others.length
      ? (isSide(run[0]) ? [side, others] : [others, side])
      : [run.filter((_, i) => i % 2 === 0), run.filter((_, i) => i % 2 === 1)];
    const filled = columns.filter((column) => column.length);
    grid.classList.toggle('is-single', filled.length === 1);
    filled.forEach((column) => {
      const at = column.length > 1 ? grid.appendChild(Object.assign(document.createElement('div'), { className: 'today-glance-stack' })) : grid;
      at.append(...column.map(({ id }) => cards.get(id)));
    });
    group.insertBefore(grid, before);
    run = [];
  };
  list.forEach((item, i) => {
    const card = cards.get(item.id);
    card.hidden = item.hidden;
    // A narrow phone's one column reads in this order (style.css).
    card.style.setProperty('--card-order', i);
    if (item.hidden) group.insertBefore(card, before);
    else if (item.wide) { closeRun(); group.insertBefore(card, before); } else run.push(item);
  });
  closeRun();
  grids.forEach((grid) => grid.remove());
}

// Hides and orders the bottom bars' buttons: `buttons`, or all there are. Each bar keeps its own
// order until the list's is changed. Those made by a script (music, the timer, the home page's) ask
// for it as they are made.
function applyBarButtons(buttons = document.querySelectorAll('[data-bar]')) {
  const list = displayList('bar');
  const moved = list.map(({ id }) => id).join() !== BAR_BUTTONS.map(({ id }) => id).join();
  buttons.forEach((button) => {
    const at = list.findIndex(({ id }) => id === button.dataset.bar);
    button.classList.toggle('bar-hidden', list[at].hidden);
    button.style.setProperty('--bar-order', moved ? at + 1 : '');
  });
}
applyBarButtons();

// Shows the layout in `text`, and keeps it on the device for the next load.
function applyDisplay(text) {
  const next = parseJsonObject(text) ? text : '';
  try {
    if (next) localStorage.setItem(DISPLAY_STORAGE_KEY, next);
    else localStorage.removeItem(DISPLAY_STORAGE_KEY);
  } catch (e) {}
  if (next === displayText) return;
  displayText = next;
  const was = document.documentElement.dataset.theme;
  applyTheme(next);
  applyIconRow();
  if (document.documentElement.dataset.theme !== was) redrawForTheme();
  layoutHomeCards();
  refreshPageNav();
  applyBarButtons();
}

// The layout the settings just read hold. A failed first read has none at all: it says nothing.
function applySavedDisplay() {
  if (Object.keys(currentSettings).length) applyDisplay(getSettingString(DISPLAY_KEY, ''));
}

// --- The page: a line per item, ticked to show, with ↑ and ↓.

// Changed and not saved: a refresh leaves the lists alone.
let displayEdited = false;

function displayButton(text, label, disabled, onClick) {
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: text, title: label, disabled });
  button.setAttribute('aria-label', label);
  button.addEventListener('click', onClick);
  return button;
}

function fillDisplayList(name, items) {
  const list = document.getElementById(`display-${name}`);
  const move = (from, by) => {
    const next = [...items];
    next.splice(from + by, 0, ...next.splice(from, 1));
    displayEdited = true;
    fillDisplayList(name, next);
    // The same button of the moved line, or its other one at an end.
    const buttons = [...list.children[from + by].querySelectorAll('button')];
    (buttons[by < 0 ? 0 : 1].disabled ? buttons[by < 0 ? 1 : 0] : buttons[by < 0 ? 0 : 1]).focus();
  };
  list.replaceChildren(...items.map((item, i) => {
    const row = document.createElement('li');
    row.dataset.id = item.id;
    const label = document.createElement('label');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: !item.hidden, disabled: Boolean(item.locked) });
    box.addEventListener('change', () => { item.hidden = !box.checked; displayEdited = true; syncDisplayRows(name); });
    label.append(box, `${item.icon ? `${item.icon} ` : ''}${item.name}`);
    row.append(
      label,
      displayButton('↑', `Move ${item.name} up`, i === 0, () => move(i, -1)),
      displayButton('↓', `Move ${item.name} down`, i === items.length - 1, () => move(i, 1)),
    );
    return row;
  }));
  syncDisplayRows(name);
}

const displayRows = (name) => [...document.getElementById(`display-${name}`).children]
  .map((row) => ({ row, id: row.dataset.id, shown: row.querySelector('input').checked }));
let savedDisplayRows = {};

// A line moved or ticked since the last save is yellow, as any unsaved field is.
function syncDisplayRows(name) {
  const saved = savedDisplayRows[name];
  if (!saved) return;
  displayRows(name).forEach(({ row, id, shown }, i) => {
    row.classList.toggle('field-pending', saved[i].id !== id || saved.find((item) => item.id === id).shown !== shown);
  });
}

function markDisplaySaved() {
  savedDisplayRows = Object.fromEntries(Object.keys(DISPLAY_LISTS).map((name) => [name, displayRows(name)]));
  Object.keys(DISPLAY_LISTS).forEach(syncDisplayRows);
  markSaved('setting-display', { exempt: (field) => Boolean(field.closest('.display-list')) });
}

const themeBoxes = () => [...document.querySelectorAll('input[name="display-theme"]')];

const iconRowSelect = () => document.getElementById('display-icons');

function fillDisplayPage(text = displayText) {
  iconRowSelect().replaceChildren(new Option('Auto', ''), ...ICON_ROW_COUNTS.map((count) => new Option(count, count)));
  iconRowSelect().value = pickedIconRow(text) ?? '';
  themeBoxes().forEach((box) => { box.checked = box.value === pickedTheme(text); });
  Object.keys(DISPLAY_LISTS).forEach((name) => fillDisplayList(name, displayList(name, text)));
}

// The lists as they stand, as the row's JSON; blank when they are the app's own.
function readDisplayPage() {
  const theme = themeBoxes().find((box) => box.checked).value;
  const lists = Object.fromEntries(Object.keys(DISPLAY_LISTS).map((name) => {
    const rows = [...document.getElementById(`display-${name}`).children];
    return [name, {
      order: rows.map((row) => row.dataset.id),
      hidden: rows.filter((row) => !row.querySelector('input').checked).map((row) => row.dataset.id),
    }];
  }));
  const icons = Number(iconRowSelect().value) || null;
  const own = !icons && theme === 'system' && Object.entries(DISPLAY_LISTS).every(([name, items]) => !lists[name].hidden.length && lists[name].order.join() === items.map(({ id }) => id).join());
  return own ? '' : JSON.stringify({ theme, icons, ...lists });
}

// With the other settings (renderSettingForms): none without a Setting tab in the sheet.
function renderDisplayPage() {
  ['setting-display', 'display-reset-btn', 'display-save-btn'].forEach((id) => { document.getElementById(id).hidden = settingsSheetMissing; });
  // From the rows just read: currentSettings may not have them yet.
  if (displayEdited) return;
  fillDisplayPage(savedSettings()[DISPLAY_KEY] ?? '');
  markDisplaySaved();
}

async function saveDisplayPage() {
  clearFieldError('display-status');
  try {
    await saveSettingValues({ [DISPLAY_KEY]: readDisplayPage() });
    displayEdited = false;
    markDisplaySaved();
    applySavedDisplay();
    showToast('Saved');
  } catch (err) {
    showFieldError('display-status', err.message);
  }
}

function initDisplayPage() {
  onAsyncClick('display-save-btn', saveDisplayPage);
  iconRowSelect().addEventListener('change', () => { displayEdited = true; });
  themeBoxes().forEach((box) => box.addEventListener('change', () => { displayEdited = true; }));
  document.getElementById('display-reset-btn').addEventListener('click', () => {
    displayEdited = true;
    fillDisplayPage('');
  });
}
