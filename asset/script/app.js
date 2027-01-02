const SETTINGS_RANGE = sheetRange(CONFIG.SHEETS.SETTINGS, 'A2:C');

// A table's "no rows to show" row, so an empty table isn't just blank.
function renderEmptyRow(colspan, message) {
  const tr = document.createElement('tr');
  const td = document.createElement('td');
  td.colSpan = colspan;
  td.className = 'empty-state';
  td.textContent = message;
  tr.appendChild(td);
  return tr;
}

const UNDO_TOAST_MS = 6000;
const TOAST_BASE_MS = 2000;
const TOAST_MS_PER_CHAR = 50;
const TOAST_MIN_MS = 3000;
const ERROR_TOAST_MIN_MS = 6000;
const TOAST_MAX_MS = 12000;

let undoToastTimer = null;

// A new toast clears the old timer so it can't dismiss the new one early. `actionLabel`
// replaces ↩️ for an action that isn't an undo.
function showUndoToast(message, onUndo, error = false, actionLabel = null) {
  clearTimeout(undoToastTimer);

  const toast = document.getElementById('undo-toast');
  toast.classList.toggle('toast-error', error);
  document.getElementById('undo-toast-message').textContent = withCommas(message);

  // A fresh button drops the previous toast's Undo listener.
  const oldBtn = document.getElementById('undo-toast-btn');
  const btn = oldBtn.cloneNode(true);
  oldBtn.replaceWith(btn);
  btn.textContent = actionLabel ?? '↩️';
  btn.title = actionLabel ?? 'Undo';
  btn.setAttribute('aria-label', actionLabel ?? 'Undo');
  btn.hidden = !onUndo;
  btn.addEventListener('click', () => {
    clearTimeout(undoToastTimer);
    toast.hidden = true;
    onUndo();
  });

  toast.hidden = false;
  // Longer messages stay longer: 3s to 12s without Undo, errors 6s or more.
  const minMs = error ? ERROR_TOAST_MIN_MS : TOAST_MIN_MS;
  const ms = onUndo
    ? UNDO_TOAST_MS
    : Math.min(Math.max(TOAST_BASE_MS + message.length * TOAST_MS_PER_CHAR, minMs), TOAST_MAX_MS);
  undoToastTimer = setTimeout(() => { toast.hidden = true; }, ms);
}

// The same box with no Undo: results, progress and (red) errors.
function showToast(message, error = false) {
  showUndoToast(message, null, error);
}

const SHORTCUT_MODAL_IDS = ['nutrition-modal', 'shortcuts-modal', 'offline-modal'];

function toggleShortcutsHelp() {
  const modal = document.getElementById('shortcuts-modal');
  modal.hidden = !modal.hidden;
}

function getOpenModal() {
  return SHORTCUT_MODAL_IDS.map((id) => document.getElementById(id)).find((m) => m && !m.hidden);
}

function focusableElements(container) {
  return [...container.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )].filter((el) => el.offsetParent !== null);
}

// Watches each modal's `hidden` so focus returns to whatever opened it on
// close. Focus is left alone on open: focusing a field pops the mobile
// keyboard or a native picker.
function setupModalFocusManagement() {
  SHORTCUT_MODAL_IDS.forEach((id) => {
    const modal = document.getElementById(id);
    if (!modal) return;

    let lastFocused = null;
    new MutationObserver(() => {
      if (!modal.hidden) {
        lastFocused = document.activeElement;
        document.body.classList.add('modal-open');
      } else {
        if (lastFocused) {
          lastFocused.focus();
          lastFocused = null;
        }
        if (!getOpenModal()) document.body.classList.remove('modal-open');
      }
    }).observe(modal, { attributes: true, attributeFilter: ['hidden'] });
  });
}

// Escape works even inside a field; the single-letter shortcuts don't fire
// while focus is in something that takes typing.
function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const openModal = getOpenModal();
      if (openModal) openModal.hidden = true;
      return;
    }

    // Keep Tab/Shift+Tab inside the open modal.
    if (e.key === 'Tab') {
      const openModal = getOpenModal();
      if (!openModal) return;
      const focusable = focusableElements(openModal);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }

    const focused = document.activeElement;
    const isTyping = focused && (['INPUT', 'TEXTAREA', 'SELECT'].includes(focused.tagName) || focused.isContentEditable);
    if (isTyping) return;

    if (e.key === 'n') {
      // Via the button, so it passes the same auth gate a click does.
      document.getElementById('today-physique-btn').click();
    } else if (e.key === '?') {
      toggleShortcutsHelp();
    }
  });

  document.getElementById('shortcuts-close-btn').addEventListener('click', toggleShortcutsHelp);
  setupModalFocusManagement();
}

// A reminder's Chrome notification, at most once a day per `key` (localStorage).
function notifyOncePerDay(key, today, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    if (localStorage.getItem(key) === today) return;
    localStorage.setItem(key, today);
  } catch (e) {
    return;
  }
  new Notification('Health', { body });
}

// Chrome only lets a click ask for notifications, so the account menu offers it
// until it has been answered; notifyOncePerDay's reminders then use it.
function setupNotificationsButton() {
  const btn = document.getElementById('notifications-btn');
  const sync = () => { btn.hidden = !('Notification' in window) || Notification.permission !== 'default'; };
  sync();
  btn.addEventListener('click', async () => {
    await Notification.requestPermission();
    sync();
  });
}

function setupAccountMenu() {
  const menu = document.getElementById('account-menu');
  const btn = document.getElementById('account-menu-btn');
  const dropdown = document.getElementById('account-menu-dropdown');

  const closeMenu = () => {
    dropdown.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  };
  // A menu item closes the menu, then does its job.
  const onMenuItem = (id, action) => {
    document.getElementById(id).addEventListener('click', () => {
      closeMenu();
      action();
    });
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = !dropdown.hidden;
    dropdown.hidden = isOpen;
    btn.setAttribute('aria-expanded', String(!isOpen));
  });

  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target)) closeMenu();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });

  // Sign-out itself is bootDashboard's listener.
  onMenuItem('signout-btn', () => {});
  onMenuItem('refresh-btn', () => loadDashboard(true));
  onMenuItem('clear-cache-btn', clearCacheAndReload);
  onMenuItem('offline-days-btn', () => openOfflineDays());
  onMenuItem('open-sheet-btn', () => {
    window.open(`https://docs.google.com/spreadsheets/d/${getActiveSpreadsheetId()}/edit`, '_blank');
  });

  onMenuItem('switch-sheet-btn', async () => {
    try {
      await pickAndLoadSpreadsheet();
    } catch (err) {
      if (err.message !== 'cancelled') showToast(`Couldn't switch spreadsheet: ${err.message}`, true);
    }
  });

  onMenuItem('rename-sheet-btn', async () => {
    try {
      const currentName = await getActiveSpreadsheetName();
      const newName = prompt('Rename your Health spreadsheet', currentName);
      if (!newName || newName === currentName) return;
      await renameActiveSpreadsheet(newName);
    } catch (err) {
      showToast(`Couldn't rename the spreadsheet: ${err.message}`, true);
    }
  });
}

let currentSettings = {};

// Last good Setting read, so a failed refresh doesn't wipe it.
let lastLoadedSettings = null;

// The Setting tab is optional, so a failure never fails the dashboard. A failed
// read keeps the last good copy rather than wiping every setting in memory.
async function loadSettings() {
  try {
    const resp = await getValues(SETTINGS_RANGE, VALUE_PARAMS);
    lastLoadedSettings = parseSettings(resp.values || []);
    return lastLoadedSettings;
  } catch (err) {
    console.error(`Failed to read the "${CONFIG.SHEETS.SETTINGS}" tab — keeping the previously loaded settings:`, err);
    return lastLoadedSettings ?? {};
  }
}

// Column A is the key, B its value; C (Notes) is never read. A later duplicate wins.
// Plan's and DRI's JSON rows are spread over their keys (setting-group.js).
function parseSettings(settingsRows) {
  const settings = {};
  settingsRows.forEach((row) => { if (row[0]) settings[row[0]] = row[1]; });
  return expandSettingGroups(settings);
}

// A numeric setting, or `fallback` if it's missing, blank or not a number.
function getSetting(key, fallback) {
  const raw = currentSettings[key];
  const num = Number(raw);
  return raw !== undefined && raw !== '' && !Number.isNaN(num) ? num : fallback;
}

// Same as getSetting(), but for non-numeric values (e.g. BIRTH_DATE).
function getSettingString(key, fallback) {
  const raw = currentSettings[key];
  return raw !== undefined && raw !== '' ? raw : fallback;
}

function clearDashboardError() {
  document.getElementById('dashboard-error')?.remove();
}

function showDashboardError(message) {
  clearDashboardError();

  const dashboard = document.getElementById('dashboard');
  const banner = document.createElement('div');
  banner.id = 'dashboard-error';
  banner.className = 'status error-banner';

  const text = document.createElement('span');
  text.textContent = `Failed to load data: ${message}`;

  const retryBtn = document.createElement('button');
  retryBtn.className = 'btn';
  retryBtn.textContent = 'Retry';
  retryBtn.addEventListener('click', () => loadDashboard(true));

  banner.append(text, retryBtn);
  dashboard.prepend(banner);
}

function setLastUpdated() {
  document.getElementById('last-updated').textContent = usingOfflineCopy()
    ? `Offline copy of ${localTimestamp(new Date(copyTakenAt))}`
    : `Updated ${new Date().toLocaleTimeString('en-GB', { hour12: false })}`;
}

// Runs when the page has nothing more urgent to do.
const whenIdle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 2000 }) : (fn) => setTimeout(fn, 200);

// The one-off fills, for rows just read from the sheet.
function repairSheet() {
  backfillPhysiqueDerivedFigures();
  fillBreakdowns();
  seedGlycogenSwingSetting().catch((err) => console.error('Saving GLYCOGEN_SWING_KG failed:', err));
}

// Needs both tabs: the grams come from each food's Nutrition row.
function fillBreakdowns() {
  whenIdle(() => convertPhysiqueBreakdownAmountsToGrams().then(fillPhysiqueMissingTef));
}

// Draws the page from the tab's copy, then checks it against the sheet. True when the
// sheet says the same, so the page stands as it is.
async function loadFromTabCopy(copy) {
  const ranges = offlineRanges();
  const reads = Promise.all(ranges.map((range) => getValues(range, VALUE_PARAMS)));
  reads.catch(() => {});
  let answer;
  sheetChecked = new Promise((resolve) => { answer = resolve; });
  tabCopyShown = true;
  readyReads = new Map([...copy].map(([range, text]) => [range, { values: JSON.parse(text) }]));
  await loadSheet();
  runPageShow(currentRoutedPanel());

  const live = await reads.catch(() => null);
  const same = Boolean(live) && ranges.every((range, i) => tabCopyText(range, live[i]) === copy.get(range));
  readyReads = null;
  if (same) {
    // The copy has no API keys.
    lastLoadedSettings = parseSettings(live[ranges.indexOf(SETTINGS_RANGE)].values || []);
    currentSettings = lastLoadedSettings;
    tabCopyShown = false;
    setLastUpdated();
    repairSheet();
  } else if (live) {
    tabCopyShown = false;
    readyReads = new Map(ranges.map((range, i) => [range, live[i]]));
  }
  answer(same ? 'same' : live ? 'changed' : 'failed');
  return same;
}

async function loadDashboard(forceRefresh = false) {
  const copy = forceRefresh || dashboardDataLoaded || offlineModeOn() || window.healthSectionPage.section !== 'health' ? null : readTabCopy();
  if (!copy || !await loadFromTabCopy(copy)) await loadSheet(forceRefresh);
  await afterOfflineLoad();
  // A Plan opened before the data arrived was seeded from nothing; reseed it.
  if (!document.getElementById('health-plan-panel').classList.contains('collapsed')) openFormulaPlayground();
  renderSleepPagePlan();
  if (!document.getElementById('reference-intakes-panel').classList.contains('collapsed')) openReferenceIntakes();
  routerDataLoaded();
}

async function loadSheet(forceRefresh = false) {
  clearDashboardError();
  // Refresh re-reads everything, the tab list included (sheet.js shares one per load).
  if (forceRefresh) resetSheetReads();
  const requestsBefore = sheetsRequestCount;
  // When this load's data reading started, after the page and sign-in were ready.
  const dataStart = performance.now();

  // Wrapped whole: no caller catches, so a throw would leave placeholders up silently.
  try {
    // Never throws; only what reads currentSettings waits on it.
    const settingsPromise = loadSettings().then((settings) => {
      currentSettings = settings;
      applySavedDisplay();
      renderInsightAgeBadges();
    });

    const section = window.healthSectionPage.section;
    const onHealth = section === 'health';
    // Setting's Plan and DRI pages work from the log too.
    const readsLog = onHealth || section === 'setting';
    const done = Promise.resolve();

    // Asked for now, so it shares the others' request rather than following it.
    const physiqueRead = readsLog ? readPhysique() : null;

    // Activities lands BEFORE Physique, which memoizes each workout's category
    // from it. allSettled: a bad Activities tab costs that split, not Physique.
    const activitiesPromise = readsLog ? initActivities(forceRefresh) : done;
    const physiquePromise = readsLog
      ? Promise.allSettled([settingsPromise, activitiesPromise]).then(() => initPhysique(forceRefresh, physiqueRead))
      : done;
    const nutritionPromise = onHealth ? initNutrition(forceRefresh) : done;
    const detailPromises = [
      ...(onHealth ? [
        nutritionPromise,
        // Once, if missing: the glycogen swing as a saved setting from now on.
        physiquePromise.then(() => (rowsMayBeOld() ? undefined : seedGlycogenSwingSetting())).catch((err) => console.error('Saving GLYCOGEN_SWING_KG failed:', err)),
        // Protein Rotation needs Physique (servings), Nutrition (per serving) and settings.
        Promise.all([physiquePromise, nutritionPromise]).then(() => {
          renderProteinRotations();
          if (!rowsMayBeOld()) fillBreakdowns();
        }),
        // Activity Rotation needs Physique (Workout notes) and Activities (Group, Weekly Desired).
        Promise.all([physiquePromise, activitiesPromise]).then(() => {
          renderActivityRotations();
          renderInstructionList();
        }),
      ] : []),
      // Setting (saving a setting from anywhere loads it on its own).
      ...(section === 'setting' ? [initSettingsPanel(forceRefresh)] : []),
    ];

    const results = await Promise.allSettled([
      settingsPromise,
      activitiesPromise,
      physiquePromise,
      ...detailPromises,
    ]);

    setLastUpdated();
    console.info(`[sheets] ${section} load: ${sheetsRequestCount - requestsBefore} requests`);
    // Splits a slow sign-in from slow Sheets reads.
    console.info(`[load] ${section}: page + sign-in ${Math.round(dataStart)} ms, data ${Math.round(performance.now() - dataStart)} ms, total ${Math.round(performance.now())} ms`);
    const errors = results.filter((r) => r.status === 'rejected').map((r) => r.reason.message);
    if (errors.length) {
      console.error('Failed to load dashboard data:', errors);
      showDashboardError(errors.join('; '));
    // Read from the sheet at last, after a check that failed.
    } else if (!readyReads) tabCopyShown = false;
  } catch (err) {
    console.error('Failed to load dashboard:', err);
    showDashboardError(err.message);
  }
}

// `inert`, not just the CSS collapse, so a folded panel's content also leaves
// the accessibility tree, tab order and find-in-page.
function setPanelCollapsed(panel, heading, collapsed) {
  panel.classList.toggle('collapsed', collapsed);
  heading.setAttribute('aria-expanded', String(!collapsed));
  [...panel.children].forEach((child) => {
    if (child === heading || child.classList.contains('panel-header')) return;
    if (collapsed) child.setAttribute('inert', '');
    else child.removeAttribute('inert');
  });
}

// Each panel's <h2> toggles its own content.
function setupPanelToggles() {
  const panels = [...document.querySelectorAll('#dashboard .panel')];

  panels.forEach((panel, i) => {
    const heading = panel.querySelector('h2');
    if (!heading) return;

    const icon = document.createElement('span');
    icon.className = 'panel-toggle-icon';
    icon.textContent = '▾';
    heading.prepend(icon);

    // Staggered fade/slide-in the first time the dashboard becomes visible.
    Motion.enterPanel(panel, i);

    heading.setAttribute('role', 'button');
    heading.setAttribute('tabindex', '0');
    setPanelCollapsed(panel, heading, true);

    // One block open at a time, so the address names the open one. On a section
    // page a block is a page of its own (page-nav.js), so its heading doesn't fold it.
    const toggle = () => {
      if (window.healthSectionPage) return;
      const expanding = panel.classList.contains('collapsed');
      if (expanding) {
        panels.forEach((other) => {
          const otherHeading = other.querySelector('h2');
          if (other !== panel && otherHeading && !other.classList.contains('collapsed')) {
            setPanelCollapsed(other, otherHeading, true);
          }
        });
      }
      setPanelCollapsed(panel, heading, !expanding);
      routerPanelToggled(panel);
    };

    heading.addEventListener('click', () => {
      // A click ending a text selection on the heading isn't a toggle.
      if (window.getSelection().toString()) return;
      toggle();
    });
    heading.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  });
}

// The page's colours change by themselves (theme-boot.js); charts are drawn with theirs.
// Only the charts, so nothing typed in a form is lost.
function redrawForTheme() {
  applyChartTheme();
  redrawHealthCharts();
}

function setupThemeChange() {
  systemDark.addEventListener('change', redrawForTheme);
}

// Anything that opens a form or edits the sheet. Read-only actions are left
// out: a sign-in popup just to look something up would be worse.
const AUTH_GATED_SELECTOR = [
  '.panel-header-btn',            // every panel's Log / Add
  '.row-action-btn',              // ✏️ / 📋 / 🗑️ on every table row
  '#physique-bulk-calc-btn',
  '#nutrition-bulk-merge-btn',
  '#formula-save-btn',            // Plan's Save
  '#reference-save-btn',          // DRI's Save
].join(', ');

// Gets a live token BEFORE a form opens, so an expired one can't fail a filled-in
// Save. A capture-phase listener stops the click, awaits the token, then
// re-dispatches it; matching on class covers rows rendered later.
function setupAuthGatedActions() {
  document.addEventListener('click', (event) => {
    // Works offline: forms open on the device's copy.
    if (offlineNow()) return;
    const btn = event.target.closest(tabCopyShown ? `${AUTH_GATED_SELECTOR}, #guide-log-btn` : AUTH_GATED_SELECTOR);
    if (!btn || btn.dataset.noAuth === '1') return;
    // authChecked marks the re-dispatched click; authPending swallows the impatient
    // second click while the first one's token request is still open.
    if (btn.dataset.authChecked === '1' || btn.dataset.authPending === '1' || btn.disabled) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    // Not withButtonBusy: row actions wrap their own handlers in it, and it
    // would drop the re-dispatched click.
    btn.dataset.authPending = '1';
    // Nothing is edited from the tab's copy: the sheet's answer first.
    (tabCopyShown ? sheetChecked : Promise.resolve()).then(() => ensureAccessToken()).then((token) => {
      delete btn.dataset.authPending;
      // No token: handleAuthChange has already shown the sign-out.
      if (!token) return;

      // The flag lets the same click through once; the next real click is gated again.
      btn.dataset.authChecked = '1';
      btn.click();
      delete btn.dataset.authChecked;
    });
  }, true);
}

// The view the address names: block toggles, then the tiles and breadcrumb the
// hub/page views show (page-nav.js), then the router reading the address.
function routeDashboard() {
  Motion.init();
  setupPanelToggles();
  initPageNav();
  initRouter();
}

function bootDashboard() {
  // With the head script's scrollRestoration = 'manual': every load starts at the top.
  window.scrollTo(0, 0);

  initGate();

  document.getElementById('signout-btn').addEventListener('click', signOut);

  setupAccountMenu();
  setupAuthGatedActions();
  initInsightPanel();
  initFormulaPlayground();
  initBmrCalibration();
  initReferenceIntakes();
  // Before the panel below it: this fills the From/To pair every Health Chart
  // chart reads, and its first render is one of the readers.
  initHealthRangeControl();
  initProteinRotationPanel();
  initActivityRotationPanel();
  initWorkoutPlan();
  setupThemeChange();
  setupNotificationsButton();
  initOffline();
  // Signed in, loaded from the sheet, and not working offline.
  Motion.heartbeat(() => dashboardDataLoaded && Boolean(getAccessToken()) && navigator.onLine && !offlineModeOn());
  setupKeyboardShortcuts();
  applyChartTheme();
  // A canvas keeps the font it was drawn with, so charts drawn before Inter arrived are drawn again.
  document.fonts?.addEventListener('loadingdone', () => { if (dashboardDataLoaded) redrawHealthCharts(); });

  document.getElementById('footer-year').textContent = new Date().getFullYear();
  // Stamped by script/version.cjs (post-commit hook).
  if (typeof APP_VERSION !== 'undefined') document.getElementById('footer-version').textContent = `v${APP_VERSION}`;
}

// The page is built after its own load (section-page.js), which runs these.
window.healthSectionPage.onRoute(routeDashboard);
window.healthSectionPage.onBoot(bootDashboard);
