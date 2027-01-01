// Addresses <block>/<button>/ (log/add/) under the app root, from app.html's
// data-route slugs; each is a real stub page, so a reload
// lands on the same block or form. A block or view (data-route-view) rewrites the
// address; a form adds a history step, so Back closes it.
//
// A row's Edit is <block>/<record>/[<view>/]: no stub, so 404.html loads
// the section page and the block's registerRecordRoute opens the row.
// A data-solo section's (Setting) first block is its own page: setting/<button>/, no block
// slug. Its other blocks are pages under it: setting/plan/.
// Forms can stack; history.state.depth counts the ones open at each step.

const routerRoot = new URL('.', document.baseURI).href;
let pendingFormRoute = null; // { panel, steps } from a routed click, claimed by the modal it opens
const routedForms = [];      // [{ modal, panel, steps }] for the open routed forms, innermost last
let initialFormRoute = null; // { panel, button } or { panel, record, sub } waiting for the first data load
const recordRoutes = new Map(); // block slug -> [open(recordSlug, subSlug)]: the row's label, or null if none
let formHandoff = false;     // a form closed to hand its history entry to the next one

// Fills a direct load's breadcrumb until the sheet supplies the real name.
const PENDING_LABEL = '…';
const ISO_DATE_SLUG = /^\d{4}-\d{2}-\d{2}$/;

// A tile's name alone, without its icon or badge.
const buttonName = (button) => (button.querySelector('.page-tile-title') ?? button).textContent.trim();

// A step below the block: { slug, label }. An emoji button (➕) is named by its aria-label.
function buttonStep(button) {
  return { slug: button.dataset.route, label: button.getAttribute('aria-label') || buttonName(button) };
}

// A view button (data-route-view) rewrites the address instead of opening a form.
function isRouteView(button) {
  return 'routeView' in button.dataset;
}

// A row's steps: the row, then its view (…/<row>/duplicate/) when `sub` is given.
function recordSteps(slug, label, sub = null) {
  const steps = [{ slug, label }];
  if (sub) steps.push({ slug: sub, label: subStepLabel(sub) });
  return steps;
}

// Lowercase words joined by hyphens: "Chicken Breast" -> "chicken-breast".
function routeSlug(text) {
  return String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// Several per block; the first to open something wins.
function registerRecordRoute(blockSlug, open) {
  recordRoutes.set(blockSlug, [...(recordRoutes.get(blockSlug) || []), open]);
}

// Routes a block's row Edits as <block>/<row label>/ (repeats get -2, -3… in sheet
// order), `subs` one level down. Returns the click handler (row, subSlug = null).
function routedRowEdit(blockSlug, rows, label, open, subs = {}) {
  let cache = { list: null, slugs: null };
  const slugs = () => {
    const list = rows();
    if (cache.list !== list) {
      const seen = new Map();
      cache = { list, slugs: new Map() };
      list.forEach((row) => {
        const base = routeSlug(label(row)) || 'row';
        const n = (seen.get(base) || 0) + 1;
        seen.set(base, n);
        cache.slugs.set(row, n > 1 ? `${base}-${n}` : base);
      });
    }
    return cache.slugs;
  };
  registerRecordRoute(blockSlug, (slug, sub) => {
    if (sub && !subs[sub]) return null;
    const row = [...slugs()].find(([, s]) => s === slug)?.[0];
    if (!row) return null;
    (sub ? subs[sub] : open)(row);
    return label(row);
  });
  const edit = (row, sub = null) => {
    routeRecordEdit(blockSlug, ...recordSteps(slugs().get(row), label(row), sub));
    (sub ? subs[sub] : open)(row);
  };
  edit.step = (row) => ({ slug: slugs().get(row), label: label(row) });
  return edit;
}

// A block whose views (data-route-view buttons) are pages: how to leave the view.
const viewResets = new Map(); // panel -> reset()

function registerViewReset(panel, reset) {
  viewResets.set(panel, reset);
}

function resetRouteViews() {
  viewResets.forEach((reset) => reset());
}

// The view button the address names, or null.
function currentRouteView(panel) {
  const { panel: at, button } = routeFromLocation();
  return at === panel && button && isRouteView(button) ? button : null;
}

// "bulk-edit" -> "Bulk Edit".
function subStepLabel(slug) {
  return slug.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
}

// A form left open after its save moves to the saved row in place (an Add becomes
// that row's Edit), with no history step.
function stayOnSavedForm(modalId, step) {
  const form = routedForms.find((f) => f.modal.id === modalId);
  if (!form || !step?.slug) return;
  form.steps = [step];
  history.replaceState(history.state, '', routeUrl(form.panel, form.steps));
  document.title = routeTitle(form.panel, form.steps);
  updateFormCrumb(form.panel, form.steps);
}

// Called by a row's Edit (or view) just before it opens its form.
function routeRecordEdit(blockSlug, ...steps) {
  if (!window.healthSectionPage || !steps[0]?.slug) return;
  const panel = routedPanel(blockSlug);
  if (panel) pendingFormRoute = { panel, steps };
}

// Behind sign-in, as a click on the row's own Edit would be (setupAuthGatedActions).
async function openRecordRoute(panel, slug, sub = null) {
  const opens = recordRoutes.get(panel.dataset.route);
  // Not from the tab's copy, whose rows may have moved in the sheet.
  if (tabCopyShown) await sheetChecked;
  if (!opens || !(offlineNow() || await ensureAccessToken())) return;
  const steps = recordSteps(slug, slug, sub);
  pendingFormRoute = { panel, steps };
  // The modal observer runs later, so the step can still be filled in: `open` gives
  // the row's label, or a { slug, label } for an alias (physique's "today").
  let opened = null;
  for (const open of opens) {
    opened = open(slug, sub);
    if (opened) break;
  }
  if (opened && typeof opened === 'object') Object.assign(steps[0], opened);
  else if (opened) steps[0].label = opened;
  else pendingFormRoute = null;
}

function routedSectionId(panel) {
  return panel ? panel.closest('.panel-group').id : window.healthSectionPage.section;
}

// A data-solo section's own page: its first block. Null for any other section.
function soloPanel(sectionId) {
  return document.querySelector(`#${sectionId}[data-solo] > .panel[data-route]`);
}

// A block's filter, kept as its address's #hash (forms and views carry none).
const routeHashes = new Map(); // block slug -> '#…' or ''

function routeHash(blockSlug) {
  return routeHashes.get(blockSlug) || '';
}

function setRouteHash(blockSlug, params) {
  routeHashes.set(blockSlug, params ? `#${params}` : '');
  const panel = window.healthSectionPage && currentRoutedPanel();
  if (panel?.dataset.route === blockSlug && !routedForms.length) history.replaceState(history.state, '', routeUrl(panel));
}

function routeUrl(panel = null, steps = []) {
  const sectionId = routedSectionId(panel);
  const wrapper = document
    .querySelector(`#main-nav a[data-section="${sectionId}"]`)
    .getAttribute('href');
  const block = panel && panel !== soloPanel(sectionId) ? panel.dataset.route : null;
  const parts = [block, ...steps.map((step) => step.slug)]
    .filter(Boolean).map((slug) => `${slug}/`).join('');
  const hash = panel && !steps.length ? routeHash(panel.dataset.route) : '';
  return `${routerRoot}${wrapper}${parts}${hash}`;
}

function routedHeadingText(panel) {
  return [...panel.querySelector('h2').childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent)
    .join('')
    .trim();
}

// "Add — Log — Health": the address, nearest first.
function routeTitle(panel = null, steps = []) {
  const sectionId = routedSectionId(panel);
  const wrapper = sectionId === 'health' ? null : document.querySelector(`#${sectionId} .panel-group-title`);
  const block = panel && panel !== soloPanel(sectionId) ? routedHeadingText(panel) : null;
  return ['Health', wrapper?.textContent.trim(), block, ...steps.map((step) => step.label)]
    .filter(Boolean)
    .reverse()
    .join(' — ');
}

// push: a new form entry; handoff: the closing form's entry becomes this form's.
function setRoute(panel = null, steps = [], { push = false, handoff = false } = {}) {
  document.title = routeTitle(panel, steps);
  const url = routeUrl(panel, steps);
  const formState = { healthForm: true, depth: routedForms.length + 1 };
  if (push) history.pushState(formState, '', url);
  else if (handoff) history.replaceState(formState, '', url);
  else if (url !== location.href) history.replaceState(null, '', url);
}

// A page (block or view) entry: Back returns to the page before it.
function pushPageEntry(url) {
  history.pushState({ healthPage: true }, '', url);
}

function routedSection() {
  return document.getElementById(routedSectionId(null));
}

function routedPanel(slug) {
  return document.querySelector(`#${routedSectionId(null)} .panel[data-route="${slug}"]`);
}

// Only one block is open at a time (setupPanelToggles, app.js).
function currentRoutedPanel() {
  return document.querySelector(`#${routedSectionId(null)} .panel[data-route]:not(.collapsed)`);
}

// The route a click lands on: a block's heading or one of its routed buttons.
function routeHit(element) {
  const button = element.closest('#dashboard .panel[data-route] button[data-route]');
  if (button) return { panel: button.closest('.panel[data-route]'), button };
  const heading = element.closest('#dashboard .panel[data-route] h2');
  const panel = heading?.closest('.panel[data-route]');
  return panel && panel.querySelector('h2') === heading ? { panel, button: null } : null;
}

// --- Hub and pages (section pages only; see page-nav.js) ----------------------
// <html data-page="hub"> shows the glance cards and tiles, "block" one block alone;
// which follows the address. `view`: the view being shown, when known before its
// button runs (Back/Forward).
function showSectionPage(panel, view) {
  if (!window.healthSectionPage) return;
  const section = routedSection();
  const motion = Motion.capturePage(panel, section, view);
  document.documentElement.dataset.page = panel ? 'block' : 'hub';
  document.querySelectorAll(`#${routedSectionId(null)} > .panel[data-route]`).forEach((p) => {
    const active = p === panel;
    p.classList.toggle('page-active', active);
    const heading = p.querySelector('h2');
    if (heading) setPanelCollapsed(p, heading, !active);
  });
  renderMissed(panel);
  updatePageNav(panel);
  Motion.playPage(panel, section, motion);
  runPageShow(panel);
}

// A block's lists and charts are built while its page is open; a hidden page only
// remembers the latest build it missed, and does it when it shows. HOME_PAGE: the home
// page's own cards.
const HOME_PAGE = 'home';
const missedRenders = new Map(); // block slug -> Map(name -> render)

function renderInBlock(blockSlug, name, render) {
  const home = blockSlug === HOME_PAGE;
  const panel = home ? null : blockPanel(blockSlug);
  const showing = home ? window.healthSectionPage?.section === 'health' && !currentRoutedPanel() : !panel || panel === currentRoutedPanel();
  if (showing || !window.healthSectionPage) {
    missedRenders.get(blockSlug)?.delete(name);
    render();
    return;
  }
  if (!missedRenders.has(blockSlug)) missedRenders.set(blockSlug, new Map());
  missedRenders.get(blockSlug).set(name, render);
}

// The panel renderInBlock means by its slug: Setting's Activity has Health's slug, and no such work.
const blockPanel = (blockSlug) => document.querySelector(`.panel[data-route="${blockSlug}"]`);

// One at a time, so a page of charts opens at the tap; the rest wait if it closes.
function renderMissed(panel) {
  const renders = missedRenders.get(panel ? panel.dataset.route : HOME_PAGE);
  if (!renders?.size || panel !== currentRoutedPanel() || (panel && panel !== blockPanel(panel.dataset.route))) return;
  const [name, render] = renders.entries().next().value;
  renders.delete(name);
  setTimeout(() => renderMissed(panel));
  render();
}

// A block's on-open work, run when its page shows, not on load.
const pageShows = new Map(); // block slug -> fn(panel)

function registerPageShow(blockSlug, show) {
  pageShows.set(blockSlug, show);
}

function runPageShow(panel) {
  if (panel && (dashboardDataLoaded || tabCopyShown)) pageShows.get(panel.dataset.route)?.(panel);
}

// A tile, sidebar link or breadcrumb: one history step, no reload.
function navigateSectionPage(panel) {
  pushPageEntry(routeUrl(panel));
  Motion.prepareNavigation(panel, routedSection());
  resetRouteViews();
  showSectionPage(panel);
  document.title = routeTitle(panel);
  window.scrollTo(0, 0);
}

// A routed form is a page too: html[data-form-page] puts the innermost one in the
// page's place under its breadcrumb (updateFormCrumb). Other dialogs stay overlays;
// leaving returns to the page's scroll.
let formPageReturnScroll = 0;

function updateFormPage() {
  if (!window.healthSectionPage) return;
  markSideNav();
  const root = document.documentElement;
  const top = routedForms.at(-1);
  const current = document.querySelector('.modal.form-page');
  if (current && current !== top?.modal) current.classList.remove('form-page');
  // Stacked forms: only the top one is the page; the ones under it stay hidden.
  document.querySelectorAll('.modal.form-page-under').forEach((m) => m.classList.remove('form-page-under'));
  routedForms.slice(0, -1).forEach((form) => form.modal.classList.add('form-page-under'));
  if (!top) {
    if (root.dataset.formPage) {
      delete root.dataset.formPage;
      window.scrollTo(0, formPageReturnScroll);
    }
    updateActionBar();
    return;
  }
  if (!root.dataset.formPage) formPageReturnScroll = window.scrollY;
  root.dataset.formPage = '1';
  clearPendingFormPage();
  if (current !== top.modal) {
    top.modal.classList.add('form-page');
    // The breadcrumb lives inside the form's wrapper, above its card.
    const crumb = document.getElementById('form-crumb');
    if (crumb) top.modal.insertBefore(crumb, top.modal.firstChild);
    window.scrollTo(0, 0);
  }
  updateFormCrumb(top.panel, top.steps);
  updateActionBar();
}

// A directly loaded form address shows this placeholder page while the data loads,
// never the block's page first. The real form replaces it (updateFormPage); if it
// can't open, the block's page shows instead.
function pendingFormPage() {
  let page = document.getElementById('form-pending');
  if (!page) {
    page = document.createElement('div');
    page.id = 'form-pending';
    page.className = 'modal form-page-pending';
    page.hidden = true;
    document.body.insertBefore(page, document.querySelector('body > .modal'));
  }
  return page;
}

// Empty; its breadcrumb shows only when every name is known from the address (a
// date, Log), never a guessed sheet name.
function showPendingFormPage(panel, steps) {
  if (!window.healthSectionPage) return;
  const page = pendingFormPage();
  page.hidden = false;
  page.classList.add('form-page');
  document.documentElement.dataset.formPage = '1';
  const crumb = document.getElementById('form-crumb');
  if (!crumb) return;
  page.insertBefore(crumb, page.firstChild);
  const known = steps.every((step) => step.label !== PENDING_LABEL);
  page.style.visibility = known ? '' : 'hidden';
  if (known) updateFormCrumb(panel, steps);
}

function clearPendingFormPage() {
  const page = document.getElementById('form-pending');
  if (!page || page.hidden) return false;
  page.hidden = true;
  page.style.visibility = '';
  page.classList.remove('form-page');
  return true;
}

// The form a direct load was waiting for didn't open: show its block's page, back
// on the block's own history entry.
function abandonPendingFormPage() {
  if (!clearPendingFormPage() || routedForms.length) return;
  delete document.documentElement.dataset.formPage;
  updateActionBar();
  if ((history.state?.depth || 0) > 0) history.back();
}

// Signed out: the address keeps this page, named from the address, until the
// sign-in's data load opens the form (routerDataLoaded).
function holdPendingFormPage() {
  if (!initialFormRoute) return;
  const { panel, button, record, sub } = initialFormRoute;
  const steps = record ? recordSteps(record, record, sub) : [buttonStep(button)];
  showPendingFormPage(panel, steps);
}

// A breadcrumb level between the block and the form (a row's date over its 🧬 view):
// back to that row's form if open underneath, else close all and open it.
function openFormStep(panel, step) {
  if (routedForms.length > 1) {
    routedForms.at(-1).modal.hidden = true;
    return;
  }
  closeFormPages(panel, () => openRecordRoute(panel, step.slug));
}

// Closes every form page in one history step back, then shows `panel`'s page (hub for null).
function closeFormPages(panel, then = null) {
  const forms = routedForms.splice(0);
  const steps = Math.min(forms.length, history.state?.depth || 0);
  // Emptied first, so routerModalChanged ignores these closes.
  forms.reverse().forEach((form) => { form.modal.hidden = true; });
  updateFormPage();
  const show = () => {
    if (panel === null) navigateSectionPage(null);
    else showSectionPage(currentRoutedPanel() || panel);
    if (then) then();
  };
  if (steps) {
    window.addEventListener('popstate', show, { once: true });
    history.go(-steps);
  } else {
    setRoute(panel);
    show();
  }
}

// Called by setupPanelToggles (app.js) on a user expand/collapse.
function routerPanelToggled(panel) {
  if (!window.healthSectionPage || !panel.dataset.route) return;
  if (!routedForms.length) setRoute(currentRoutedPanel());
}

function routerModalChanged(modal) {
  if (!modal.hidden) {
    if (!pendingFormRoute || routedForms.some((f) => f.modal === modal)) return;
    const { panel, steps } = pendingFormRoute;
    pendingFormRoute = null;
    // A form that closed to open this one hands over its history entry.
    const closing = routedForms.filter((f) => f.modal.hidden);
    const handoff = formHandoff || closing.length > 0;
    formHandoff = false;
    if (closing.length) routedForms.splice(routedForms.indexOf(closing[0]));
    // Forward into an existing form entry reuses it instead of pushing again.
    const sameEntry = history.state?.depth === routedForms.length + 1 && location.href === routeUrl(panel, steps);
    if (sameEntry) document.title = routeTitle(panel, steps);
    else setRoute(panel, steps, handoff ? { handoff: true } : { push: true });
    routedForms.push({ modal, panel, steps });
    updateFormPage();
    return;
  }
  const at = routedForms.findIndex((f) => f.modal === modal);
  if (at === -1) return;
  const closed = routedForms.length - at;
  routedForms.splice(at);
  // The top form closed to open another (pendingFormRoute): that one takes its entry.
  if (pendingFormRoute && closed === 1) {
    formHandoff = true;
    return;
  }
  updateFormPage();
  // Step back over the closed forms' entries; popstate then retitles.
  if ((history.state?.depth || 0) >= closed) history.go(-closed);
  else {
    const top = routedForms.at(-1);
    if (top) setRoute(top.panel, top.steps);
    else setRoute(currentRoutedPanel());
  }
}

function openRoutedForm(panel, button) {
  if (button.disabled) return;
  pendingFormRoute = { panel, steps: [buttonStep(button)] };
  button.click();
}

function routeFromLocation() {
  const parts = location.href.slice(routerRoot.length).split(/[?#]/)[0].split('/');
  const solo = soloPanel(routedSectionId(null));
  // Health's pages sit right under the root, so its address names no section.
  if (!solo) parts.unshift('');
  // An address that names none of a solo section's other blocks is its own page's.
  else if (!parts[1] || !routedPanel(parts[1])) parts.splice(1, 0, solo.dataset.route);
  const [, blockSlug, buttonSlug, subSlug] = parts;
  const panel = blockSlug ? routedPanel(blockSlug) : null;
  const button = panel && buttonSlug ? panel.querySelector(`button[data-route="${buttonSlug}"]`) : null;
  // Any other slug under a block is one of its rows, optionally with a view below it.
  const record = panel && buttonSlug && !button ? decodeURIComponent(buttonSlug) : null;
  const sub = record && subSlug ? decodeURIComponent(subSlug) : null;
  return { panel, button, record, sub };
}

// Called once loadDashboard (app.js) has finished: forms need their data first.
let dashboardDataLoaded = false;

function routerDataLoaded() {
  dashboardDataLoaded = true;
  if (window.healthSectionPage && document.documentElement.dataset.page === 'block') runPageShow(currentRoutedPanel());
  if (!initialFormRoute) return;
  const { panel, button, record, sub } = initialFormRoute;
  initialFormRoute = null;
  if (record) {
    openRecordRoute(panel, record, sub).then(() => {
      if (!routedForms.length && !pendingFormRoute) abandonPendingFormPage();
    });
  } else {
    openRoutedForm(panel, button);
  }
}

// --- Between Health and Setting ------------------------------------------------
// Both are in every page (section-page.js), so one takes the other's place without a page
// load, which would stop the gym music. Each time its sheet reads run again, as on a load.

// The section an address belongs to; null for a page of its own (paper/).
function sectionOfAddress(href) {
  if (!href.startsWith(routerRoot)) return null;
  const [first] = href.slice(routerRoot.length).split(/[?#]/)[0].split('/');
  if (first === 'setting') return first;
  return !first || document.querySelector(`#health > .panel[data-route="${CSS.escape(first)}"]`) ? 'health' : null;
}

// Not before the first load is done, nor signed out: then the address loads as a page.
const canSwitchSection = () => dashboardDataLoaded && (Boolean(getAccessToken()) || usingOfflineCopy());

function openSectionAddress(href) {
  const sectionId = sectionOfAddress(href);
  if (!sectionId || sectionId === window.healthSectionPage.section || !canSwitchSection()) {
    location.href = href;
    return;
  }
  pushPageEntry(href);
  enterSection(sectionId);
}

// A plain click on a link to the other section, or to Paper, Privacy or Copyright
// (plain-frame.js), that nothing else took.
function followSectionLink(event) {
  const link = event.target.closest?.('a[href]');
  if (event.defaultPrevented || !link || link.target || !isPlainClick(event)) return;
  if (isPlainAddress(link.href) && canSwitchSection()) {
    event.preventDefault();
    openPlainPage(link.href);
    return;
  }
  const sectionId = sectionOfAddress(link.href);
  if (!sectionId || sectionId === window.healthSectionPage.section || !canSwitchSection()) return;
  event.preventDefault();
  openSectionAddress(link.href);
}

let sectionVisit = 0;
let sectionLoads = Promise.resolve();

// Shows the address's page, which is in this section, then reads its sheet tabs. `back`: from
// the browser's Back or Forward, whose history entries stay as they are.
function enterSection(sectionId, { back = false } = {}) {
  // Emptied first, so routerModalChanged ignores these closes.
  routedForms.splice(0).reverse().forEach((form) => { form.modal.hidden = true; });
  pendingFormRoute = null;
  initialFormRoute = null;
  clearPendingFormPage();
  updateFormPage();
  const leaving = routedSection();
  const left = currentRoutedPanel();
  window.healthSectionPage.firstReads = null; // the first load's alone (sheet.js)

  // Read as the new section, moved from the old one.
  window.healthSectionPage.section = sectionId;
  const { panel, button, record } = routeFromLocation();
  const toForm = Boolean(record || (button && !isRouteView(button)));
  if (!toForm) Motion.prepareNavigation(panel, leaving);
  if (left) setPanelCollapsed(left, left.querySelector('h2'), true);
  window.healthSectionPage.show(sectionId);
  buildSectionNav(sectionId);
  resetRouteViews();
  showAddress({ back });

  // The form in the address opens after this visit's own load, not one still under way.
  const formRoute = initialFormRoute;
  initialFormRoute = null;
  const visit = ++sectionVisit;
  sectionLoads = sectionLoads.then(() => {
    if (visit !== sectionVisit) return undefined;
    initialFormRoute = formRoute;
    return loadDashboard();
  }).catch((err) => console.error('Loading the section failed:', err));
}

// Pages that have a new address, for links and bookmarks to the old one.
const MOVED_PAGES = { 'setting/tune/': 'setting/plan/' };

function followMovedPage() {
  const [from, to] = Object.entries(MOVED_PAGES).find(([old]) => `${location.href.split(/[?#]/)[0].replace(/\/?$/, '/')}` === routerRoot + old) ?? [];
  if (from) history.replaceState(history.state, '', routerRoot + to);
}

function initRouter() {
  followMovedPage();
  document.addEventListener('click', followSectionLink);
  // Capture on window: runs before the auth gate (document) and the heading's own toggle.
  window.addEventListener('click', (event) => {
    const hit = routeHit(event.target);
    if (hit?.button && isRouteView(hit.button)) {
      pendingFormRoute = null;
      // Its own page over the block's: Back returns to the block.
      const steps = [buttonStep(hit.button)];
      if (location.href !== routeUrl(hit.panel, steps)) pushPageEntry(routeUrl(hit.panel, steps));
      // The view's page grows out of its tile once its click has drawn it.
      Motion.arm();
      const section = routedSection();
      Motion.playPage(hit.panel, section, Motion.capturePage(hit.panel, section, hit.button));
      document.title = routeTitle(hit.panel, steps);
      updatePageNav(hit.panel);
      window.scrollTo(0, 0);
      return;
    }
    pendingFormRoute = hit?.button ? { panel: hit.panel, steps: [buttonStep(hit.button)] } : null;
  }, true);

  document.querySelectorAll('.modal').forEach((modal) => {
    new MutationObserver(() => routerModalChanged(modal))
      .observe(modal, { attributes: true, attributeFilter: ['hidden'] });
  });

  window.addEventListener('popstate', () => {
    if (plainPagePopped()) return;
    const sectionId = sectionOfAddress(location.href);
    if (sectionId && sectionId !== window.healthSectionPage.section) {
      if (canSwitchSection()) enterSection(sectionId, { back: true });
      else location.reload();
      return;
    }
    Motion.arm();
    const depth = history.state?.depth || 0;
    // Back: close the forms above this step, innermost first.
    while (routedForms.length > depth) {
      const { modal } = routedForms.pop();
      modal.hidden = true;
    }
    updateFormPage();
    // Forward into a form step: open it again, over its page.
    if (depth > routedForms.length) {
      const { panel, button, record, sub } = routeFromLocation();
      showSectionPage(panel);
      if (button) openRoutedForm(panel, button);
      else if (record) openRecordRoute(panel, record, sub);
      return;
    }
    const top = routedForms.at(-1);
    if (top) {
      document.title = routeTitle(top.panel, top.steps);
      return;
    }
    const { panel, button } = routeFromLocation();
    const view = button && isRouteView(button) ? button : null;
    if (panel && !button) routeHashes.set(panel.dataset.route, location.hash);
    showSectionPage(panel, view);
    document.title = routeTitle(panel);
    // A view's page reopens its view (the click retitles); the block's resets it.
    if (view) view.click();
    else resetRouteViews();
  });

  showAddress();
}

// The address's page; a form or view in it waits for the data. `back`: its history entry is
// already there, with the block's under it.
function showAddress({ back = false } = {}) {
  const { panel, button, record, sub } = routeFromLocation();
  if (panel && !button && !record) routeHashes.set(panel.dataset.route, location.hash);
  showSectionPage(panel);
  if (!panel) {
    setRoute();
    return;
  }
  if (back && (button || record)) {
    initialFormRoute = record ? { panel, record, sub } : { panel, button };
    if (button && isRouteView(button)) panel.dataset.insightMode = button.dataset.route;
    else showPendingFormPage(panel, record ? recordSteps(record, ISO_DATE_SLUG.test(record) ? record : PENDING_LABEL, sub) : [buttonStep(button)]);
    return;
  }
  // Block entry underneath, so Back from the form lands on the block.
  setRoute(panel);
  if (button) {
    // A view or a form gets a history step over the block's.
    initialFormRoute = { panel, button };
    if (isRouteView(button)) {
      // The view's page now, not the block's tiles until the data loads.
      panel.dataset.insightMode = button.dataset.route;
      const steps = [buttonStep(button)];
      pushPageEntry(routeUrl(panel, steps));
      document.title = routeTitle(panel, steps);
    } else {
      const steps = [buttonStep(button)];
      setRoute(panel, steps, { push: true });
      showPendingFormPage(panel, steps);
    }
  } else if (record) {
    // The form's entry now, claimed when it opens. Until the rows load the address
    // has only the slug ("broccoli"), so the name waits as "…"; a date reads the same.
    const steps = recordSteps(record, ISO_DATE_SLUG.test(record) ? record : PENDING_LABEL, sub);
    setRoute(panel, steps, { push: true });
    initialFormRoute = { panel, record, sub };
    showPendingFormPage(panel, steps);
  }
  window.scrollTo(0, 0);
}
