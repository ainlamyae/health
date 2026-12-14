const SETTINGS_RANGE = sheetRange(CONFIG.SHEETS.SETTINGS, 'A2:C');

// The switches' last values (0/1), so they work before sign-in; Settings replaces
// them on load.
const SWITCHES_KEY = 'health_switches';

function readCachedSwitches() {
  try {
    return JSON.parse(localStorage.getItem(SWITCHES_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function cacheSwitches() {
  try {
    localStorage.setItem(SWITCHES_KEY, JSON.stringify(
      Object.fromEntries(VISIBILITY_SWITCHES.map((s) => [s.key, s.isOn() ? 1 : 0]))
    ));
  } catch {}
}

// Best-effort save to Settings; signed out it stays in this browser.
function saveSwitchSetting(values) {
  cacheSwitches();
  if (!isSignedIn() || !getActiveSpreadsheetId()) return;
  saveSettingValues(values).catch((err) => {
    console.error(`Failed to save ${Object.keys(values).join(', ')} setting:`, err);
  });
}

// Figures show unless SHOW_AMOUNTS is 0.
let privacyMode = readCachedSwitches().SHOW_AMOUNTS === 0;

// Keeps the symbol, sign and separators: "$1,234.56" -> "$*,***.**".
function maskDigits(str) {
  return String(str).replace(/[0-9]/g, '*');
}

// For free text, where masking digits alone would leave every word readable.
function maskText(str) {
  return String(str).replace(/\S/g, '*');
}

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
  document.getElementById('undo-toast-message').textContent = message;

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

const SHORTCUT_MODAL_IDS = ['nutrition-modal', 'shortcuts-modal'];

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
  onMenuItem('open-sheet-btn', () => {
    window.open(`https://docs.google.com/spreadsheets/d/${getActiveSpreadsheetId()}/edit`, '_blank');
  });

  onMenuItem('switch-sheet-btn', async () => {
    try {
      await pickAndLoadSpreadsheet();
    } catch (err) {
      if (err.message !== 'cancelled') alert(`Couldn't switch spreadsheet: ${err.message}`);
    }
  });

  onMenuItem('rename-sheet-btn', async () => {
    try {
      const currentName = await getActiveSpreadsheetName();
      const newName = prompt('Rename your Health spreadsheet', currentName);
      if (!newName || newName === currentName) return;
      await renameActiveSpreadsheet(newName);
    } catch (err) {
      alert(`Couldn't rename the spreadsheet: ${err.message}`);
    }
  });
}

let currentSettings = {};

// Last good Settings read, so a failed refresh doesn't wipe it.
let lastLoadedSettings = null;

// The Settings tab is optional, so a failure never fails the dashboard. A failed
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
function parseSettings(settingsRows) {
  const settings = {};
  settingsRows.forEach((row) => { if (row[0]) settings[row[0]] = row[1]; });
  return settings;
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

// First of `keys` that's set: a renamed setting's current name, then its old ones.
function getSettingStringAny(keys, fallback) {
  for (const key of keys) {
    const value = getSettingString(key, null);
    if (value !== null) return value;
  }
  return fallback;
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
  document.getElementById('last-updated').textContent = `Updated ${new Date().toLocaleTimeString('en-GB', { hour12: false })}`;
}

async function loadDashboard(forceRefresh = false) {
  clearDashboardError();
  // Refresh re-reads everything, the tab list included (sheets.js shares one per load).
  if (forceRefresh) resetSheetReads();
  const requestsBefore = sheetsRequestCount;
  // When this load's data reading started, after the page and sign-in were ready.
  const dataStart = performance.now();

  // Wrapped whole: no caller catches, so a throw would leave placeholders up silently.
  try {
    // Never throws; only what reads currentSettings waits on it.
    const settingsPromise = loadSettings().then((settings) => {
      currentSettings = settings;
      // Each switch is on unless its setting is 0.
      VISIBILITY_SWITCHES.forEach((s) => {
        s.set(getSetting(s.key, 1) !== 0);
        syncSwitch(s);
        s.apply?.();
      });
      cacheSwitches();
      renderInsightAgeBadges();
    });

    const section = window.healthSectionPage.section;
    const onHealth = section === 'health';
    const done = Promise.resolve();

    // Activities lands BEFORE Physique, which memoizes each workout's category
    // from it. allSettled: a bad Activities tab costs that split, not Physique.
    const activitiesPromise = onHealth ? initActivities(forceRefresh) : done;
    const physiquePromise = onHealth
      ? Promise.allSettled([settingsPromise, activitiesPromise]).then(() => initPhysique(forceRefresh))
      : done;
    const nutritionPromise = onHealth ? initNutrition(forceRefresh) : done;
    const detailPromises = [
      ...(onHealth ? [
        nutritionPromise,
        // Once, if missing: the glycogen swing as a saved setting from now on.
        physiquePromise.then(() => seedGlycogenSwingSetting()).catch((err) => console.error('Saving GLYCOGEN_SWING_KG failed:', err)),
        // Protein Rotation needs Physique (servings), Nutrition (per serving) and settings.
        Promise.all([physiquePromise, nutritionPromise]).then(() => {
          renderProteinRotationChart(healthDateRange());
          renderProteinRotationChart(healthDateRange(), 'nutrition', PROTEIN_ROTATION_NUTRITION_IDS);
          // Needs both tabs: the grams come from each food's Nutrition row.
          convertPhysiqueBreakdownAmountsToGrams().then(fillPhysiqueMissingTef);
        }),
        // Activity Rotation needs Physique (Workout notes) and Activities (Group, Weekly Desired).
        Promise.all([physiquePromise, activitiesPromise]).then(() => {
          renderActivityRotationChart(healthDateRange());
          // The GYM and Activity modals' copies rendered at boot, before this data.
          renderActivityRotationChart(healthDateRange(), 'gym', ACTIVITY_ROTATION_GYM_IDS);
          renderActivityRotationChart(healthDateRange(), 'activity', ACTIVITY_ROTATION_ACTIVITY_IDS);
          renderActivityPlanTables();
          renderInstructionList();
        }),
      ] : []),
      // Settings (saving a setting from anywhere loads it on its own).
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
    }
  } catch (err) {
    console.error('Failed to load dashboard:', err);
    showDashboardError(err.message);
  }
  // A Tune opened before the data arrived was seeded from nothing; reseed it.
  if (!document.getElementById('health-tune-panel').classList.contains('collapsed')) openFormulaPlayground();
  routerDataLoaded();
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

function setupThemeToggle() {
  const toggle = document.getElementById('theme-toggle');
  toggle.checked = document.documentElement.dataset.theme === 'dark';

  toggle.addEventListener('change', () => {
    if (toggle.checked) {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('health_theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
      localStorage.removeItem('health_theme');
    }

    applyChartTheme();

    if (!document.getElementById('dashboard').hidden) loadDashboard(false);
  });
}

// The account menu's switches, each saved to its Setting key.
const VISIBILITY_SWITCHES = [
  { id: 'privacy-toggle', key: 'SHOW_AMOUNTS', isOn: () => !privacyMode, set: (on) => { privacyMode = !on; }, remasks: true },
];

function syncSwitch(s) {
  document.getElementById(s.id).checked = s.isOn();
}

function setupVisibilitySwitches() {
  VISIBILITY_SWITCHES.forEach((s) => {
    syncSwitch(s);
    document.getElementById(s.id).addEventListener('change', (e) => {
      s.set(e.target.checked);
      syncSwitch(s);
      s.apply?.();
      // Re-render masked or not; signed out there are no amounts yet.
      if (s.remasks && isSignedIn() && !document.getElementById('dashboard').hidden) loadDashboard(false);
      saveSwitchSetting({ [s.key]: s.isOn() ? 1 : 0 });
    });
  });
}

// Anything that opens a form or edits the sheet. Read-only actions are left
// out: a sign-in popup just to look something up would be worse.
const AUTH_GATED_SELECTOR = [
  '.panel-header-btn',            // every panel's Log / Add
  '.row-action-btn',              // ✏️ / 📋 / 🗑️ on every table row
  '#physique-bulk-calc-btn',
  '#nutrition-bulk-merge-btn',
  '#formula-save-btn',            // Tune's Save
].join(', ');

// Reads but never writes: the Instruction modal is the Activities tab already in memory.
const AUTH_GATE_EXEMPT_IDS = ['activity-instruction-btn'];

// Gets a live token BEFORE a form opens, so an expired one can't fail a filled-in
// Save. A capture-phase listener stops the click, awaits the token, then
// re-dispatches it; matching on class covers rows rendered later.
function setupAuthGatedActions() {
  document.addEventListener('click', (event) => {
    const btn = event.target.closest(AUTH_GATED_SELECTOR);
    if (!btn || AUTH_GATE_EXEMPT_IDS.includes(btn.id) || btn.dataset.noAuth === '1') return;
    // authChecked marks the re-dispatched click; authPending swallows the impatient
    // second click while the first one's token request is still open.
    if (btn.dataset.authChecked === '1' || btn.dataset.authPending === '1' || btn.disabled) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    // Not withButtonBusy: row actions wrap their own handlers in it, and it
    // would drop the re-dispatched click.
    btn.dataset.authPending = '1';
    ensureAccessToken().then((token) => {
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
  initCsvControls();
  initInsightPanel();
  initFormulaPlayground();
  initBmrCalibration();
  // Before the panel below it: this fills the From/To pair every Health Chart
  // chart reads, and its first render is one of the readers.
  initHealthRangeControl();
  initPageScreenshots();
  initProteinRotationPanel();
  initActivityRotationPanel();
  initWorkoutPlan();
  setupThemeToggle();
  setupVisibilitySwitches();
  setupNotificationsButton();
  setupKeyboardShortcuts();
  applyChartTheme();

  document.getElementById('footer-year').textContent = new Date().getFullYear();
  // Stamped by scripts/version.cjs (post-commit hook).
  if (typeof APP_VERSION !== 'undefined') document.getElementById('footer-version').textContent = `v${APP_VERSION}`;
}

// The page is built after its own load (section-page.js), which runs these.
window.healthSectionPage.onRoute(routeDashboard);
window.healthSectionPage.onBoot(bootDashboard);
