// Setting → Display: light or dark, Activity as cards or a table, and which pages, home cards and bottom-bar buttons
// show, in what order. All of it is one row of the Setting tab, DISPLAY_JSON:
//   { "theme": "system" | "light" | "dark", "activity": "cards" | "table",
//     "icons": 8, "pages": { "order": [...], "hidden": [...] }, "cards": {...}, "bar": {...} }
// No row: the app's own layout, the page list's (route.js) and HOME_CARDS'.
//
// Hiding only leaves something off the screen: its address, data and figures stay.

const DISPLAY_KEY = 'DISPLAY_JSON';
// The device's copy, so the next load starts in the right layout instead of jumping to it.
const DISPLAY_STORAGE_KEY = 'health_display';

// The home page's cards, by data-card in app.html. `wide`: always the page's full width.
const HOME_CARDS = [
  { id: 'progress', name: 'Progress', wide: true },
  { id: 'mass', name: 'Body Mass', wide: true },
  { id: 'status', name: 'Status' },
  { id: 'macronutrient', name: 'Macronutrient' },
  { id: 'activity', name: 'Physical Activity' },
  { id: 'sleep', name: 'Sleep' },
  { id: 'gaps', name: 'Micronutrient Gaps', wide: true },
];

const homePages = (onBar) => APP_SECTIONS.health.pages.filter((page) => (page.tile === false) === onBar)
  // Setting always shows: it is the way back to this page.
  .map((page) => ({ id: page.route, name: page.name, icon: page.icon, locked: page.route === 'settings' }));

// Each list the page offers, in the app's own order.
const DISPLAY_LISTS = { pages: homePages(false), cards: HOME_CARDS, bar: homePages(true) };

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

// The Activity page's look: its cards unless the table was picked.
const pickedActivityView = (text = displayText) => (parseJsonObject(text)?.activity === 'table' ? 'table' : 'cards');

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

// Home's pages and shortcuts in the user's order, each entry with `hidden` (sectionEntries).
function orderHomeEntries(entries) {
  return [...displayList('pages'), ...displayList('bar')]
    .map(({ id, hidden }) => ({ ...entries.find((entry) => entry.key === id), hidden }));
}

// --- The home page's cards. Wide ones take a line; those between them share one in two
// columns: Status (as tall as the rest together) beside the others, else turn about.
function layoutHomeCards() {
  const group = document.getElementById('health');
  const list = displayList('cards');
  const cards = new Map(list.map(({ id }) => [id, group.querySelector(`[data-card="${id}"]`)]));
  const before = group.querySelector(':scope > .panel');
  const grids = [...group.querySelectorAll('.today-glance-cards')];
  let run = [];
  const closeRun = () => {
    if (!run.length) return;
    const grid = document.createElement('div');
    grid.className = 'cards today-glance-cards';
    const others = run.filter(({ id }) => id !== 'status');
    const columns = others.length < run.length
      ? (run[0].id === 'status' ? [run.slice(0, 1), others] : [others, run.filter(({ id }) => id === 'status')])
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

// Body Mass stays as tall as Progress, whose height changes with the goal and its notes.
function matchBodyMassCardHeight() {
  const progress = document.querySelector('[data-card="progress"]');
  new ResizeObserver(() => {
    // Hidden, or on another page: the last height stays.
    if (progress.offsetHeight) document.getElementById('health').style.setProperty('--progress-height', `${progress.offsetHeight}px`);
  }).observe(progress, { box: 'border-box' });
}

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
  showActivityView(pickedActivityView());
  refreshPageNav();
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
    box.addEventListener('change', () => { item.hidden = !box.checked; displayEdited = true; });
    label.append(box, `${item.icon ? `${item.icon} ` : ''}${item.name}`);
    if (item.locked) label.title = 'Always shown: it leads back here';
    row.append(
      label,
      displayButton('↑', `Move ${item.name} up`, i === 0, () => move(i, -1)),
      displayButton('↓', `Move ${item.name} down`, i === items.length - 1, () => move(i, 1)),
    );
    return row;
  }));
}

// A choice's radio buttons: `theme` or `activity`.
const displayBoxes = (name) => [...document.querySelectorAll(`input[name="display-${name}"]`)];
const displayPick = (name) => displayBoxes(name).find((box) => box.checked).value;

const iconRowSelect = () => document.getElementById('display-icons');

function fillDisplayPage(text = displayText) {
  iconRowSelect().replaceChildren(new Option('Auto', ''), ...ICON_ROW_COUNTS.map((count) => new Option(count, count)));
  iconRowSelect().value = pickedIconRow(text) ?? '';
  displayBoxes('theme').forEach((box) => { box.checked = box.value === pickedTheme(text); });
  displayBoxes('activity').forEach((box) => { box.checked = box.value === pickedActivityView(text); });
  Object.keys(DISPLAY_LISTS).forEach((name) => fillDisplayList(name, displayList(name, text)));
}

// The lists as they stand, as the row's JSON; blank when they are the app's own.
function readDisplayPage() {
  const [theme, activity] = [displayPick('theme'), displayPick('activity')];
  const lists = Object.fromEntries(Object.keys(DISPLAY_LISTS).map((name) => {
    const rows = [...document.getElementById(`display-${name}`).children];
    return [name, {
      order: rows.map((row) => row.dataset.id),
      hidden: rows.filter((row) => !row.querySelector('input').checked).map((row) => row.dataset.id),
    }];
  }));
  const icons = Number(iconRowSelect().value) || null;
  const own = !icons && theme === 'system' && activity === 'cards' && Object.entries(DISPLAY_LISTS).every(([name, items]) => !lists[name].hidden.length && lists[name].order.join() === items.map(({ id }) => id).join());
  return own ? '' : JSON.stringify({ theme, activity, icons, ...lists });
}

// With the other settings (renderSettingForms): none without a Setting tab in the sheet.
function renderDisplayPage() {
  ['setting-display', 'display-reset-btn', 'display-save-btn'].forEach((id) => { document.getElementById(id).hidden = settingsSheetMissing; });
  // From the rows just read: currentSettings may not have them yet.
  if (!displayEdited) fillDisplayPage(savedSettings()[DISPLAY_KEY] ?? '');
}

async function saveDisplayPage() {
  clearFieldError('display-status');
  try {
    await saveSettingValues({ [DISPLAY_KEY]: readDisplayPage() });
    displayEdited = false;
    applySavedDisplay();
    showToast('Saved');
  } catch (err) {
    showFieldError('display-status', err.message);
  }
}

function initDisplayPage() {
  onAsyncClick('display-save-btn', saveDisplayPage);
  iconRowSelect().addEventListener('change', () => { displayEdited = true; });
  [...displayBoxes('theme'), ...displayBoxes('activity')].forEach((box) => box.addEventListener('change', () => { displayEdited = true; }));
  document.getElementById('display-reset-btn').addEventListener('click', () => {
    displayEdited = true;
    fillDisplayPage('');
  });
}
