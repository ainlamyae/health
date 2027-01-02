// Works offline (the account menu's switch). While it is on, this device keeps the app's
// files (sw.js serves them) and a copy of the sheet's four tabs. A Physique day saved
// without internet waits here, beside the version of the day it was made from, and is sent
// only if the sheet still holds that version; otherwise the user chooses.

const OFFLINE_KEY = 'health_offline';
// Days not in the sheet yet: [{ spreadsheetId, date, day, base, savedAt, conflict }].
const OFFLINE_DAYS_KEY = 'health_offline_days';
const APP_CACHE = 'health-app'; // sw.js's too
const SHEET_CACHE = 'health-sheet';
const RESUME_CHECK_MS = 10 * 1000;
// Never reloads by itself more often, whatever the connection does.
const RESUME_RELOAD_GAP_MS = 60 * 1000;
const RESUME_RELOAD_KEY = 'health_offline_reload_at';

// This page began without Google, so it can't sign in until it reloads.
let startedOffline = false;
// The connection was lost since the last full load.
let resumeWanted = false;
// Ranges whose latest read came from the copy, and when that copy was taken.
const rangesFromCopy = new Set();
let copyTakenAt = null;

function offlineModeOn() {
  try {
    return localStorage.getItem(OFFLINE_KEY) === '1';
  } catch {
    return false;
  }
}

function offlineNow() {
  return offlineModeOn() && (startedOffline || navigator.onLine === false);
}

// What is on screen may be older than the sheet, its row numbers included.
function usingOfflineCopy() {
  return rangesFromCopy.size > 0;
}

// Asks the site itself: navigator.onLine is also true on a network without internet.
function siteReachable() {
  return fetch(`favicon.svg?ping=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    .then((res) => res.ok, () => false);
}

// --- The sheet's copy --------------------------------------------------------

const offlineRanges = () => [SETTINGS_RANGE, ACTIVITIES_RANGE, NUTRITION_RANGE, PHYSIQUE_RANGE];

function copyUrl(range) {
  return new URL(`offline-copy/${getActiveSpreadsheetId()}/${encodeURIComponent(range)}`, document.baseURI).href;
}

// The tab list, kept beside the tabs' own ranges.
const TAB_LIST = 'tabs';

// `live()`'s answer, kept on the device while Works offline is on; without a connection,
// the one kept last.
async function liveOrCopied(range, live) {
  if (!offlineModeOn()) return live();
  if (offlineNow()) return copiedValues(range);
  try {
    const response = await live();
    await keepValues(range, response);
    return response;
  } catch (err) {
    if (!err.unreachable) throw err;
    return copiedValues(range);
  }
}

// API keys stay in the sheet, out of every copy.
function withoutSecrets(range, response) {
  if (range !== SETTINGS_RANGE) return response;
  return { ...response, values: (response.values || []).filter(([key]) => !isSecretSettingKey(cellText(key).trim())) };
}

async function keepValues(range, live) {
  rangesFromCopy.delete(range);
  if (range !== TAB_LIST && !offlineRanges().includes(range)) return;
  const response = withoutSecrets(range, live);
  try {
    const cache = await caches.open(SHEET_CACHE);
    await cache.put(copyUrl(range), new Response(JSON.stringify({ at: Date.now(), response })));
  } catch (err) {
    console.warn('Keeping the offline copy failed:', err);
  }
}

async function copiedValues(range) {
  const kept = await (await caches.open(SHEET_CACHE)).match(copyUrl(range));
  if (!kept) throw new Error("You're offline, and this page isn't on this device yet.");
  const { at, response } = await kept.json();
  // The tab list holds no rows, so nothing is written wrongly by it.
  if (range !== TAB_LIST) rangesFromCopy.add(range);
  copyTakenAt = at;
  resumeWanted = true;
  return response;
}

// The tabs this page didn't read itself.
async function completeSheetCopy() {
  const cache = await caches.open(SHEET_CACHE);
  const missing = [];
  for (const range of offlineRanges()) if (!await cache.match(copyUrl(range))) missing.push(range);
  await Promise.all([getSpreadsheetMetadata(), ...missing.map((range) => getValues(range, VALUE_PARAMS))]);
}

// --- The tab's copy ----------------------------------------------------------
//
// The sheet as this browser tab last read it, in sessionStorage: gone when the tab closes
// or on sign-out. A page opens on it at once while the sheet is read again
// (loadFromTabCopy, app.js). Until that answers, nothing is edited or written from it.
const TAB_COPY_PREFIX = 'health_tab_copy_';
// What is on screen came from the copy and isn't checked yet.
let tabCopyShown = false;
// 'same' or 'changed' once the sheet has answered, 'failed' if it couldn't.
let sheetChecked = Promise.resolve('same');
// Answers a load already holds, by range; getValues hands each out once.
let readyReads = null;

const tabCopyKey = (range) => `${TAB_COPY_PREFIX}${getActiveSpreadsheetId()}/${range}`;
const tabCopyText = (range, response) => JSON.stringify(withoutSecrets(range, response).values || []);

// Row numbers and figures on screen may be older than the sheet's.
function rowsMayBeOld() {
  return tabCopyShown || usingOfflineCopy();
}

function keepTabCopy(range, response) {
  if (offlineModeOn() || !offlineRanges().includes(range)) return;
  const key = tabCopyKey(range);
  // After the page is drawn.
  setTimeout(() => {
    if (!isSignedIn()) return;
    try {
      sessionStorage.setItem(key, tabCopyText(range, response));
    } catch {
      clearTabCopy(); // too big for this browser: pages wait for the sheet
    }
  });
}

// Range -> its rows as text, or null unless every tab is there.
function readTabCopy() {
  try {
    const kept = new Map(offlineRanges().map((range) => [range, sessionStorage.getItem(tabCopyKey(range))]));
    return [...kept.values()].includes(null) ? null : kept;
  } catch {
    return null;
  }
}

function clearTabCopy() {
  try {
    Object.keys(sessionStorage).filter((key) => key.startsWith(TAB_COPY_PREFIX)).forEach((key) => sessionStorage.removeItem(key));
  } catch { /* blocked storage held nothing */ }
}

// --- The app's copy ----------------------------------------------------------

// The files app.html names, then the pages that lead to them, so what is kept always
// belongs together; older versions go last.
async function keepAppFiles() {
  const cache = await caches.open(APP_CACHE);
  const at = (path) => new URL(path, document.baseURI).href;
  const res = await fetch('app.html', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`app.html returned ${res.status}`);
  const html = await res.text();
  const page = new DOMParser().parseFromString(html, 'text/html');
  const files = [...page.querySelectorAll('script[src], link[rel="stylesheet"]'), ...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')]
    .map((el) => at(el.getAttribute('src') || el.getAttribute('href')))
    .concat(at('asset/script/section-page.js') + new URL(document.querySelector('script[src*="section-page.js"]').src).search)
    // Inter, on a device that shows it (style.css).
    .concat([...document.fonts].some(({ family, status }) => /Inter/.test(family) && status === 'loaded') ? at('asset/font/inter.woff2') : [])
    .filter((url) => url.startsWith(at('.')) || url.startsWith('https://cdn.jsdelivr.net/'));
  await Promise.all(files.map(async (url) => {
    // A file's address changes with its version (?v=).
    if (/[?@]/.test(url) && await cache.match(url)) return;
    await cache.add(new Request(url, { cache: 'no-cache' }));
  }));
  const pages = [at('.'), at('404.html')];
  await cache.addAll(pages.map((url) => new Request(url, { cache: 'no-cache' })));
  await cache.put(at('app.html'), new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  const current = new Set([...files, ...pages, at('app.html')]);
  await Promise.all((await cache.keys()).filter(({ url }) => !current.has(url)).map((request) => cache.delete(request)));
}

// --- Days waiting to be sent -------------------------------------------------

const everyOfflineDay = () => readStoredJson(localStorage, OFFLINE_DAYS_KEY) ?? [];

function offlineDays() {
  const spreadsheetId = getActiveSpreadsheetId();
  return everyOfflineDay().filter((d) => d.spreadsheetId === spreadsheetId).sort((a, b) => a.date.localeCompare(b.date));
}

const isSameOfflineDay = (a, b) => a.spreadsheetId === b.spreadsheetId && a.date === b.date;

// Puts `next` in place of `kept`'s day, or takes it out when null.
function replaceOfflineDay(kept, next) {
  const days = everyOfflineDay().filter((d) => !isSameOfflineDay(d, kept));
  if (next) days.push(next);
  if (!writeStoredJson(localStorage, OFFLINE_DAYS_KEY, days)) throw new Error("this browser's storage is full or blocked");
  updateOfflineMenu();
}

// `base`: the day as the form opened it, null for a new one. Saving again keeps the first.
function keepDayOffline(day, base) {
  const kept = { spreadsheetId: getActiveSpreadsheetId(), date: day.date };
  const before = everyOfflineDay().find((d) => isSameOfflineDay(d, kept));
  replaceOfflineDay(kept, { ...kept, day, base: before ? before.base : base, savedAt: Date.now() });
}

// A day reached the sheet. One saved again meanwhile still waits, now on top of what was sent.
function finishOfflineDay(kept) {
  const latest = everyOfflineDay().find((d) => isSameOfflineDay(d, kept));
  replaceOfflineDay(kept, latest && latest.savedAt !== kept.savedAt ? { ...latest, base: kept.day } : null);
}

// A day's own fields, as the form holds them; the derived ones are recomputed on every write.
function physiqueDayFields(p) {
  return Object.fromEntries(PHYSIQUE_FIELDS.map(({ key, numeric }) => (
    [key, numeric ? p[key] ?? null : String(p[key] ?? '').trim()])));
}

function samePhysiqueDay(a, b) {
  if (!a || !b) return !a && !b;
  return PHYSIQUE_FIELDS.every(({ key }) => a[key] === b[key]);
}

// Shows the waiting days over the copy just read. One the sheet lacks has no row yet (below 0).
function overlayOfflineDays() {
  if (!rangesFromCopy.has(PHYSIQUE_RANGE)) return;
  offlineDays().forEach(({ day }, i) => {
    const at = allPhysiqueEntries.findIndex((p) => p.date === day.date);
    const { sleep, deprivation, bmr } = physiqueDerivedFigures(day);
    const under = at < 0 ? { row: -(i + 1), cells: [] } : allPhysiqueEntries[at];
    const entry = { ...under, ...day, sleep, deprivation, bmr, mass: massFiguresOf(bmr) };
    if (at < 0) allPhysiqueEntries.push(entry);
    else allPhysiqueEntries[at] = entry;
    physiqueDatedCache = null;
    bmrFiguresCache = new Map();
  });
}

const dayCountText = (n) => `${n} day${n === 1 ? '' : 's'}`;

let sendingOfflineDays = null;

// One run at a time, over every open tab, so a new day can't be added twice.
function sendOfflineDays() {
  if (!offlineDays().length || offlineNow()) return Promise.resolve();
  sendingOfflineDays ??= (navigator.locks
    ? navigator.locks.request('health-offline-days', { ifAvailable: true }, (lock) => (lock ? sendEachOfflineDay() : undefined))
    : sendEachOfflineDay()
  ).finally(() => { sendingOfflineDays = null; });
  return sendingOfflineDays;
}

async function sendEachOfflineDay() {
  const sent = [];
  let newConflicts = 0;
  let failure = null;
  try {
    // The Setting page never loaded these.
    if (!physiqueDataLoaded) {
      await initActivities();
      await initPhysique();
    }
    for (const kept of offlineDays()) {
      const result = await sendOfflineDay(kept, kept.base);
      if (result === 'sent') sent.push(kept.date);
      else if (!kept.conflict) newConflicts += 1;
    }
  } catch (err) {
    failure = err;
  }
  reportOfflineDays(sent, newConflicts, failure);
}

// Reads the sheet afresh, then writes only over `expected`, the version of the day the
// sheet must still hold. A write whose answer was lost shows up as already there.
async function sendOfflineDay(kept, expected) {
  await refreshPhysique(true);
  if (usingOfflineCopy()) throw new Error('the connection was lost');
  const row = savedPhysiqueDay(kept.date) ?? null;
  const inSheet = row && physiqueDayFields(row);
  if (!samePhysiqueDay(inSheet, kept.day)) {
    if (!samePhysiqueDay(inSheet, expected)) {
      replaceOfflineDay(kept, { ...kept, conflict: true });
      return 'conflict';
    }
    await writePhysiqueDay(row?.row ?? null, kept.day);
  }
  await recomputeStoredMassAfter(kept.date);
  finishOfflineDay(kept);
  return 'sent';
}

function reportOfflineDays(sent, newConflicts, failure) {
  const sentText = sent.length ? `Sent to your sheet: ${sent.map(shortYearDate).join(', ')}.` : '';
  if (failure) {
    showToast(`${sentText} Couldn't send ${dayCountText(offlineDays().length)}: ${failure.message}. Will try again.`.trim(), true);
  } else if (newConflicts) {
    openOfflineDays(sentText);
  } else if (sentText) showToast(sentText);
}

// --- The Offline days dialog -------------------------------------------------

const OFFLINE_FIELD_LABELS = () => Object.fromEntries(PHYSIQUE_COLUMNS.map(({ key, header }) => [key, header]));

function openOfflineDays(note = '') {
  const days = offlineDays();
  const conflicts = days.filter((d) => d.conflict).length;
  document.getElementById('offline-modal-note').textContent = [
    note,
    conflicts ? 'Also changed in your sheet. Choose which to keep.' : '',
    !days.length ? 'Everything is in your sheet.' : '',
  ].filter(Boolean).join(' ');
  document.getElementById('offline-modal-days').replaceChildren(...days.map(offlineDayCard));
  // An earlier "saved on this device" would contradict it.
  document.getElementById('undo-toast').hidden = true;
  document.getElementById('offline-modal').hidden = false;
}

function offlineDayCard(kept) {
  const card = document.createElement('div');
  card.className = 'card';
  const heading = document.createElement('h3');
  heading.textContent = kept.date;
  card.append(heading);
  // The sheet's side is only known from a live read.
  if (!kept.conflict || usingOfflineCopy() || !physiqueDataLoaded) {
    const line = document.createElement('p');
    line.textContent = kept.conflict ? 'Also changed in your sheet. Go online to choose.' : 'Will be sent when you are online.';
    card.append(line);
    return card;
  }

  const row = savedPhysiqueDay(kept.date);
  const inSheet = row ? physiqueDayFields(row) : null;
  const labels = OFFLINE_FIELD_LABELS();
  const table = document.createElement('table');
  table.className = 'table-compact offline-conflict';
  const head = table.createTHead().insertRow();
  ['', '📱 This device', inSheet ? '☁️ Your sheet' : '☁️ Your sheet (deleted)'].forEach((text) => {
    head.append(Object.assign(document.createElement('th'), { textContent: text }));
  });
  const body = table.createTBody();
  // Breakdown is the JSON behind Consumption, unreadable here.
  PHYSIQUE_FIELDS.map(({ key }) => key).filter((key) => key !== 'date' && kept.day[key] !== (inSheet?.[key] ?? null)
    && (kept.day[key] || inSheet?.[key])).forEach((key) => {
    const shown = (value) => (value === null || value === undefined || value === '' ? '—' : key === 'breakdown' ? 'changed' : String(value));
    const tr = body.insertRow();
    [labels[key], shown(kept.day[key]), shown(inSheet?.[key])].forEach((text) => { tr.insertCell().textContent = text; });
  });

  const actions = document.createElement('div');
  actions.className = 'offline-actions';
  const button = (icon, title, run) => {
    const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn', textContent: icon, title });
    btn.setAttribute('aria-label', title);
    btn.addEventListener('click', () => withButtonBusy(btn, run));
    actions.append(btn);
  };
  button('📱', "Use this device's", async () => {
    try {
      // Only over the version shown here; one changed since is shown instead.
      const result = await sendOfflineDay(kept, inSheet);
      closeOfflineDaysIfDone();
      showToast(result === 'sent' ? `Sent to your sheet: ${kept.date}.` : `${kept.date} changed again. Check it first.`, result !== 'sent');
    } catch (err) {
      showToast(`Couldn't send ${kept.date}: ${err.message}`, true);
    }
  });
  button('☁️', "Keep your sheet's", async () => {
    replaceOfflineDay(kept, null);
    closeOfflineDaysIfDone();
    showUndoToast(`Kept the sheet's ${kept.date}.`, () => replaceOfflineDay(kept, kept));
  });
  card.append(table, actions);
  return card;
}

function closeOfflineDaysIfDone() {
  if (offlineDays().length) openOfflineDays();
  else document.getElementById('offline-modal').hidden = true;
}

function updateOfflineMenu() {
  const btn = document.getElementById('offline-days-btn');
  if (!btn) return;
  document.getElementById('offline-switch').checked = offlineModeOn();
  const days = offlineDays();
  const conflicts = days.filter((d) => d.conflict).length;
  btn.hidden = !days.length;
  btn.textContent = conflicts ? `${dayCountText(conflicts)} to review` : `${dayCountText(days.length)} to send`;
}

// --- The switch --------------------------------------------------------------

async function turnOfflineModeOn() {
  if (!('serviceWorker' in navigator) || !('caches' in window)) throw new Error("this browser doesn't support it");
  if (!await siteReachable()) throw new Error('connect to the internet first');
  localStorage.setItem(OFFLINE_KEY, '1');
  await navigator.serviceWorker.register('sw.js');
  await keepAppFiles();
  // Every tab afresh, whatever an earlier use left.
  await caches.delete(SHEET_CACHE);
  resetSheetReads();
  await completeSheetCopy();
  // Asks the browser not to clear it when space runs low; a no changes nothing here.
  navigator.storage?.persist?.().catch(() => {});
}

// Also on sign-out: nothing of the sheet stays on the device.
async function turnOfflineModeOff() {
  removeStoredKey(localStorage, OFFLINE_KEY);
  removeStoredKey(localStorage, OFFLINE_DAYS_KEY);
  rangesFromCopy.clear();
  startedOffline = false;
  resumeWanted = false;
  updateOfflineMenu();
  if ('serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((reg) => reg.unregister()));
  }
  if ('caches' in window) await Promise.all([APP_CACHE, SHEET_CACHE].map((name) => caches.delete(name)));
}

async function onOfflineSwitch({ target }) {
  target.disabled = true;
  try {
    if (target.checked) {
      showToast('Getting ready to work offline…');
      await turnOfflineModeOn();
      showToast('Works offline is on.');
    } else if (everyOfflineDay().length) {
      showToast(`${dayCountText(everyOfflineDay().length)} must be sent first.`, true);
    } else {
      await turnOfflineModeOff();
      showToast("Works offline is off.");
    }
  } catch (err) {
    await turnOfflineModeOff().catch(() => {});
    showToast(`Couldn't turn on Works offline: ${err.message}.`, true);
  } finally {
    target.disabled = false;
    updateOfflineMenu();
  }
}

// False when the user would rather keep days that haven't been sent.
function confirmLosingOfflineDays() {
  const waiting = everyOfflineDay().length;
  return !waiting || confirm(`Sign out and lose ${dayCountText(waiting)} not sent yet?`);
}

// --- Back online -------------------------------------------------------------

// After every load (loadDashboard): from the sheet, sends what waits and renews both copies.
async function afterOfflineLoad() {
  updateOfflineMenu();
  if (!offlineModeOn()) return;
  if (usingOfflineCopy()) {
    showToast(`You're offline. Sheet from ${localTimestamp(new Date(copyTakenAt))}.`);
    return;
  }
  resumeWanted = false;
  await sendOfflineDays();
  Promise.all([keepAppFiles(), completeSheetCopy()]).catch((err) => console.warn('Renewing the offline copy failed:', err));
}

let resuming = false;

async function resumeOnline() {
  if (!resumeWanted || resuming || !offlineModeOn() || document.hidden || navigator.onLine === false) return;
  // An open form is finished first: signing in again leaves the page, and a row's number
  // may change under it. A Physique day is saved by its date, so its form can stay.
  const leaves = startedOffline || !loadStoredToken();
  if (isFormOpen() && (leaves || document.getElementById('physique-modal').hidden)) return;
  resuming = true;
  try {
    if (!await siteReachable()) return;
    if (!leaves) {
      await loadDashboard(true);
      return;
    }
    if (startedOffline) {
      if (Date.now() - (Number(readStoredJson(sessionStorage, RESUME_RELOAD_KEY)) || 0) < RESUME_RELOAD_GAP_MS) return;
      if (writeStoredJson(sessionStorage, RESUME_RELOAD_KEY, Date.now())) location.reload();
      return;
    }
    if (renewSilently()) return;
    resumeWanted = false;
    handleAuthChange(null);
    if (offlineDays().length) showToast(`Sign in to send ${dayCountText(offlineDays().length)}.`);
  } finally {
    resuming = false;
  }
}

function initOffline() {
  updateOfflineMenu();
  document.getElementById('offline-switch').addEventListener('change', onOfflineSwitch);
  document.getElementById('offline-modal-close-btn').addEventListener('click', () => { document.getElementById('offline-modal').hidden = true; });
  window.addEventListener('offline', () => {
    if (!offlineModeOn()) return;
    resumeWanted = true;
    showToast("You're offline. Days save on this device.");
  });
  window.addEventListener('online', resumeOnline);
  document.addEventListener('visibilitychange', resumeOnline);
  setInterval(resumeOnline, RESUME_CHECK_MS);
}
