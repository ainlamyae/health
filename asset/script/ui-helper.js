// Shared table + form helpers for the entity modules; per-entity logic stays in each module.

// A sheet's ID by tab title; a missing tab throws, listing the tabs there are.
function findSheetId(metadata, title) {
  const sheet = metadata.sheets.find((s) => s.properties.title === title);
  if (!sheet) {
    const available = metadata.sheets.map((s) => s.properties.title).join(', ');
    throw new Error(`Sheet tab "${title}" not found. Available tabs: ${available}`);
  }
  return sheet.properties.sheetId;
}

// The confirm gate and failure alert every delete shares; `deleteFn` does the work.
async function confirmAndDelete(message, deleteFn, errorPrefix = 'Failed to delete') {
  if (!confirm(message)) return;
  try {
    await deleteFn();
  } catch (err) {
    showToast(`${errorPrefix}: ${err.message}`, true);
  }
}

// Every form/panel message is a toast now; red unless it's progress ("…").
function showFieldError(elId, message) {
  clearFieldError(elId);
  showToast(message, !message.endsWith('…'));
}

// A save never closes its form: "Saved" is a toast and the old status line goes.
function showFormSaved(elId) {
  clearFieldError(elId);
  showToast('Saved');
}

function clearFieldError(elId) {
  document.getElementById(elId).hidden = true;
}

// Marks a button busy while `run` goes, so a slow save isn't clicked twice; null
// button allowed. Emoji buttons bounce, word buttons get "…". aria-busy, not
// `disabled` (some buttons drive that from the selection); data-busy blocks keyboard submits.
async function withButtonBusy(btn, run) {
  if (!btn) return run();
  if (btn.dataset.busy) return undefined;

  const isIcon = Motion.isIconButton(btn);
  const label = btn.textContent;
  btn.dataset.busy = '1';
  btn.setAttribute('aria-busy', 'true');
  if (isIcon) Motion.iconBusy(btn);
  else btn.textContent = `${label}…`;
  try {
    return await run();
  } finally {
    checkUnsavedSoon();
    delete btn.dataset.busy;
    btn.removeAttribute('aria-busy');
    if (isIcon) Motion.iconSettle(btn);
    else btn.textContent = label;
  }
}

// Click wiring for an async action, with the same busy treatment.
function onAsyncClick(buttonId, handler) {
  const btn = document.getElementById(buttonId);
  btn.addEventListener('click', () => withButtonBusy(btn, handler));
}

// Async submit handler; `submitter` marks the button actually pressed busy.
function onFormSubmit(formId, handler) {
  const form = document.getElementById(formId);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const btn = event.submitter || form.querySelector('button[type="submit"]');
    return withButtonBusy(btn, () => handler(event));
  });
  // "Saved" (showFormSaved) goes as soon as the form is changed again.
  form.addEventListener('input', () => {
    form.querySelector('.status.status-ok')?.setAttribute('hidden', '');
  });
}

// --- Unsaved fields ---------------------------------------------------------
//
// A field whose value is not the one in the sheet is yellow (.field-pending) until 💾, or until it
// is typed back. Each page and form calls markSaved() once it is filled; nothing else is needed:
// every edit, click and finished button is followed by a check.

// Root id -> { saved: field key -> value, exempt }.
const savedFields = new Map();

const isTickBox = (field) => field.type === 'checkbox' || field.type === 'radio';
const fieldKey = (field) => field.id || field.dataset.field || `${field.name}=${field.value}`;
const fieldValue = (field) => (isTickBox(field) ? String(field.checked) : field.value.trim());
const rootFields = (rootId) => [...document.getElementById(rootId).querySelectorAll('input:not([type="file"], [type="search"]), select, textarea')];

// The fields of `rootId` as they stand are what the sheet has; `values` (by field key) when it has
// something else, such as {} for a filled form with no row yet. `exempt`: fields 💾 doesn't write.
function markSaved(rootId, { exempt = () => false, values = null } = {}) {
  const saved = new Map(values ? Object.entries(values).map(([key, value]) => [key, String(value ?? '').trim()])
    : rootFields(rootId).map((field) => [fieldKey(field), fieldValue(field)]));
  savedFields.set(rootId, { saved, exempt });
  syncUnsaved();
}

const savedFieldValue = (rootId, key) => savedFields.get(rootId)?.saved.get(key) ?? '';

// "22" and "22.0" are one figure.
const sameFieldValue = (a, b) => a === b || (a !== '' && b !== '' && Number(a) === Number(b));

// Differs from the sheet, computed or not. `dataset.saved` (setting.js) is a box's own saved value.
function fieldChanged(rootId, field) {
  const blank = isTickBox(field) ? 'false' : '';
  return !sameFieldValue(fieldValue(field), (field.dataset.saved ?? savedFieldValue(rootId, fieldKey(field))) || blank);
}

function syncUnsaved() {
  savedFields.forEach(({ exempt }, rootId) => rootFields(rootId).forEach((field) => {
    // Of a radio group, only the new pick.
    const pending = !field.readOnly && !field.disabled && !field.matches('.formula-field-computed')
      && !(field.type === 'radio' && !field.checked) && fieldChanged(rootId, field) && !exempt(field);
    // A tick box has no background of its own: its line has.
    const shown = isTickBox(field) ? field.closest('label') ?? field : field;
    shown.classList.toggle('field-pending', pending);
  }));
}

// After the handlers of what just happened have run.
let unsavedCheck = null;
function checkUnsavedSoon() {
  unsavedCheck ??= setTimeout(() => { unsavedCheck = null; syncUnsaved(); });
}
['input', 'change', 'click', 'keydown'].forEach((type) => document.addEventListener(type, checkUnsavedSoon, true));

// Standard unit symbols for USDA's upper-case ones ("G" -> "g", "UG" or "ΜG" -> "µg").
const STANDARD_UNITS = { g: 'g', mg: 'mg', ug: 'µg', 'µg': 'µg', 'μg': 'µg', mcg: 'µg', kcal: 'kcal', kj: 'kJ', iu: 'IU', mg_ate: 'mg α-TE' };

function standardUnit(unit) {
  const raw = String(unit ?? '').trim();
  return STANDARD_UNITS[raw.toLowerCase()] || raw;
}

// An emoji row/pager button on the default surface (emoji read badly on colour).
// A handler that returns a promise (every delete) gets the busy treatment.
function makeRowActionButton({ emoji, title, onClick, onLongPress, readOnly = false }) {
  const btn = document.createElement('button');
  // row-action-btn is how setupAuthGatedActions (app.js) knows it edits the sheet.
  btn.className = 'btn row-action-btn';
  // Never touches the sheet (e.g. an outside link): the sign-in gate skips it.
  if (readOnly) btn.dataset.noAuth = '1';
  btn.textContent = emoji;
  btn.title = title;
  btn.setAttribute('aria-label', title);
  const run = (handler, event) => {
    const result = handler(event);
    if (result && typeof result.then === 'function') return withButtonBusy(btn, () => result);
    return result;
  };
  btn.addEventListener('click', (event) => run(onClick, event));
  if (onLongPress) attachLongPress(btn, (event) => run(onLongPress, event));
  return btn;
}

const LONG_PRESS_MS = 600;
const LONG_PRESS_VIBRATE_MS = 15;

// Held LONG_PRESS_MS: the release runs onLongPress instead of the click, caught on
// window ahead of the auth gate. Moving off the button cancels it.
function attachLongPress(btn, onLongPress) {
  let timer = null;
  let swallow = null;
  const disarm = () => {
    clearTimeout(timer);
    timer = null;
    if (swallow) window.removeEventListener('click', swallow, true);
    swallow = null;
  };
  btn.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    disarm();
    timer = setTimeout(() => {
      swallow = (e) => {
        if (!btn.contains(e.target)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        disarm();
        onLongPress(e);
      };
      window.addEventListener('click', swallow, true);
      navigator.vibrate?.(LONG_PRESS_VIBRATE_MS);
    }, LONG_PRESS_MS);
  });
  btn.addEventListener('pointerup', () => { clearTimeout(timer); timer = null; });
  // A touch leaves on release too, before its click: only a leave mid-press cancels.
  btn.addEventListener('pointerleave', () => { if (timer !== null) disarm(); });
  btn.addEventListener('pointercancel', disarm);
  // A touch hold would otherwise open the browser's own menu.
  btn.addEventListener('contextmenu', (event) => event.preventDefault());
}

// A link from data, kept only if http(s)/mailto/tel; else ''.
function safeHref(url) {
  const text = String(url ?? '').trim();
  return /^(https?|mailto|tel):/i.test(text) ? text : '';
}

// Display only: "2026-11-21" -> "26-11-21", "2026-11" -> "26-11".
function shortYearDate(text) {
  return String(text ?? '').replace(/^20(\d{2}-)/, '$1');
}

// Display only, where a word month fits better: "17 Aug" (day) or "Aug 26" (month).
let shortMonth = null; // made on first use: making one is slow

function wordDate(d, withDay = true) {
  shortMonth ??= new Intl.DateTimeFormat('en', { month: 'short' });
  const month = shortMonth.format(d);
  return withDay ? `${d.getDate()} ${month}` : `${month} ${String(d.getFullYear()).slice(2)}`;
}

// 27000 → "27,000", with `places` decimals.
function formatThousands(value, places = 0) {
  return value.toLocaleString('en-US', { minimumFractionDigits: places, maximumFractionDigits: places });
}

// Energy leaving the body (BMR, M, AEE, TEF) as it reads everywhere: "320" → "-320". The sheet and the
// arithmetic keep it positive. 0 and "—" stay as they are.
function outText(text) {
  const shown = String(text);
  return /[1-9]/.test(shown) ? `-${shown}` : shown;
}

// Text for the screen with its numbers' thousands separated: "1824 kcal" → "1,824 kcal". A date,
// a code (E1420), a source's year ("Helms 2014, g/kg", "2020–2025") and a number in a name
// ("1000 Island") stay as they are. Never for a field, a saved
// value or a prompt. No lookbehind, which older iPhones can't read.
const LONG_NUMBER = /(^|[^\p{L}\p{N}_.,#–])(\d{4,})(?!\d|-\d\d-|–\d|, |\s(?!(?:kcal|[kmµ]?g|IU|mi?n|m?l|mL|steps|of|to|from|in|over|under)(?!\p{L}))\p{L})/gu;

function withCommas(text) {
  return String(text).replace(LONG_NUMBER, (_, before, digits) => before + formatThousands(Number(digits)));
}

// A <td> with text and an optional title (e.g. for a truncated value).
function makeCell(text, title) {
  const td = document.createElement('td');
  td.textContent = withCommas(text ?? '');
  if (title) td.title = title;
  return td;
}

// Sets the ▲/▼ on every `th.sortable` in a table to match the sort state.
function updateSortIndicators(tableSelector, sortState) {
  document.querySelectorAll(`${tableSelector} th.sortable`).forEach((th) => {
    const indicator = th.querySelector('.sort-indicator');
    if (!indicator) return;
    indicator.textContent = th.dataset.sort === sortState.key ? (sortState.dir === 1 ? ' ▲' : ' ▼') : '';
  });
}

// Click/Enter/Space sorting on every `th.sortable` by its `data-sort` key; the
// active header flips direction. Mutates the caller's { key, dir }, then calls onSortChange.
function makeSortableHeaders(tableSelector, sortState, onSortChange) {
  document.querySelectorAll(`${tableSelector} th.sortable`).forEach((th) => {
    const label = document.createElement('span');
    label.textContent = th.textContent;
    const indicator = document.createElement('span');
    indicator.className = 'sort-indicator';
    th.textContent = '';
    th.append(label, indicator);
    th.setAttribute('tabindex', '0');

    th.addEventListener('click', () => {
      const key = th.dataset.sort;
      if (sortState.key === key) {
        sortState.dir *= -1;
      } else {
        sortState.key = key;
        sortState.dir = 1;
      }
      updateSortIndicators(tableSelector, sortState);
      onSortChange();
    });
    th.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        th.click();
      }
    });
  });

  updateSortIndicators(tableSelector, sortState);
}

// A prev/"n of m"/next pager, or nothing for one page; onChange(newPage) re-renders.
function renderPager(containerId, { page, totalPages, onChange }) {
  const container = document.getElementById(containerId);
  container.innerHTML = '';
  if (totalPages <= 1) return;

  const pageButton = (emoji, title, toPage, disabled) => {
    const btn = makeRowActionButton({ emoji, title, onClick: () => onChange(toPage) });
    btn.disabled = disabled;
    return btn;
  };
  const info = document.createElement('span');
  info.textContent = `${page} of ${totalPages}`;

  container.append(
    pageButton('⬅️', 'Previous page', page - 1, page === 1),
    info,
    pageButton('➡️', 'Next page', page + 1, page === totalPages),
  );
}
