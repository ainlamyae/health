// A hub and pages: the app root shows the glance cards and one tile per block,
// physique/ that block alone under a breadcrumb. Moving between them rewrites the
// address (router.js owns history). A wide screen gets a sidebar of every page; a
// phone the tiles.

function pageNavSections() {
  return [...document.querySelectorAll('#main-nav a[data-section]')].map((link) => ({
    id: link.dataset.section,
    label: link.textContent.trim(),
    href: link.getAttribute('href'),
    panels: [...document.querySelectorAll(`#${link.dataset.section} > .panel[data-route]`)],
    // A hidden nav entry (Settings) gets no tiles of its own; Health's Settings tile leads to it.
    inMenu: link.hidden,
  }));
}

function navSection(id) {
  return pageNavSections().find((s) => s.id === id);
}

function pageHref(section, panel) {
  return panel === soloPanel(section.id) ? section.href : `${section.href}${blockPath(panel)}/`;
}

// A tile or sidebar link to a block's page.
function setPageLink(el, section, panel) {
  el.href = pageHref(section, panel);
  el.dataset.section = section.id;
  el.dataset.route = panel.dataset.route;
}

function tileGrid(section) {
  return document.querySelector(`#${section.id} > .card > .page-tiles`);
}

// A plain left click; a modified one (new tab, window) is left to the browser.
function isPlainClick(event) {
  return !(event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0);
}

// Same section: switch in place. Another section is another page load.
function onPageLinkClick(event, sectionId, panel) {
  if (!window.healthSectionPage || window.healthSectionPage.section !== sectionId) return;
  if (!isPlainClick(event)) return;
  event.preventDefault();
  // Close an open form page first or the page stays hidden under it.
  if (routedForms.length) closeFormPages(panel, panel ? () => navigateSectionPage(panel) : null);
  else navigateSectionPage(panel);
}

// Quick-action tiles: on the section page each clicks its header button; from
// home it goes to the form's address.
const QUICK_ACTIONS = {
  health: [
    { key: 'today', label: 'Today', buttonId: 'today-physique-btn', href: () => `physique/${isoFromDate(new Date())}/` },
    { key: 'workouts', label: 'Workouts', buttonId: 'activity-instruction-btn', href: () => 'activity/workouts/' },
    { key: 'settings', label: 'Settings', href: () => 'setting/' },
    // The model behind the app: a page of its own, open without signing in.
    { key: 'paper', label: 'Paper', href: () => 'paper/', kind: 'chart' },
  ],
};

// A hub's tile order, by page route or quick action key; unlisted tiles go last.
const TILE_ORDER = {
  health: ['paper', 'physique', 'chart', 'micronutrients', 'insight', 'activity', 'nutrition', 'settings', 'workouts', 'today'],
  setting: ['tune', 'dri', 'ai'],
};

// Tile colour (.page-tile[data-kind]); unlisted stay gray. Quick actions default to form.
const TILE_KINDS = {
  'health/chart': 'chart',
  'health/micronutrients': 'chart',
  'health/insight': 'ai',
  'setting/tune': 'form',
  'setting/dri': 'form',
  'setting/ai': 'ai',
};

// Each tile's emoji, by the same keys; Today, Workouts and Insight take the
// ones their own buttons use.
const TILE_ICONS = {
  health: {
    paper: '📄', chart: '📈', micronutrients: '🧬', activity: '🗂️', physique: '🧍', nutrition: '🥗',
    workouts: '💪', settings: '⚙️', today: '📍', insight: '🤖',
  },
  setting: { tune: '🎛️', dri: '🎯', ai: '🤖' },
};

// In the hub's bottom bar and the sidebar only: no tile.
const NO_TILE_KEYS = { health: ['workouts', 'today'] };

// The hub's bottom bar: what has no tile on the page above it, by emoji alone.
const HUB_BAR_KEYS = NO_TILE_KEYS;

function buildHubBar(section) {
  const keys = HUB_BAR_KEYS[section.id];
  if (!keys) return;
  const bar = document.createElement('div');
  bar.className = 'panel-actions hub-actions';
  const entries = sectionEntries(section);
  keys.map((key) => entries.find((entry) => entry.key === key)).forEach((entry) => {
    const link = Object.assign(document.createElement('a'), { className: 'btn btn-icon', textContent: TILE_ICONS[section.id][entry.key] });
    setEntryLink(link, section, entry);
    link.title = entry.label;
    link.setAttribute('aria-label', entry.label);
    bar.appendChild(link);
  });
  document.getElementById(section.id).appendChild(bar);
}

// A tile link; `setup` sets its attributes before the title goes in.
function createTile(className, label, setup) {
  const tile = document.createElement('a');
  tile.className = className;
  setup(tile);
  const title = document.createElement('span');
  title.className = 'page-tile-title';
  title.textContent = label;
  tile.appendChild(title);
  return tile;
}

// A section's tiles and sidebar links alike: pages and quick actions, in TILE_ORDER. A page
// with a long heading gives a short name for them (data-tile-label).
function sectionEntries(section) {
  const pages = section.panels.filter((panel) => panel !== soloPanel(section.id))
    .map((panel) => ({ key: panel.dataset.route, label: panel.dataset.tileLabel || routedHeadingText(panel), panel }));
  const quick = (QUICK_ACTIONS[section.id] || []).map((action) => ({ key: action.key, label: action.label, action }));
  const order = TILE_ORDER[section.id] || [];
  const rank = (e) => (order.includes(e.key) ? order.indexOf(e.key) : order.length);
  return [...pages, ...quick].sort((a, b) => rank(a) - rank(b));
}

// Sets an entry's link attributes and click handling on `el`.
function setEntryLink(el, section, entry) {
  if (entry.panel) {
    setPageLink(el, section, entry.panel);
    el.addEventListener('click', (event) => onPageLinkClick(event, section.id, entry.panel));
    return;
  }
  // A quick action clicks its header button on its own section page.
  const source = document.getElementById(entry.action.buttonId);
  el.dataset.quick = entry.key;
  if (source?.title) el.title = source.title;
  el.href = `${section.href}${entry.action.href()}`;
  el.addEventListener('click', (event) => {
    if (window.healthSectionPage?.section !== section.id || !source) return;
    if (!isPlainClick(event)) return;
    event.preventDefault();
    source.click();
  });
}

function buildPageTiles(section) {
  const group = document.getElementById(section.id);
  const grid = document.createElement('nav');
  grid.className = 'page-tiles';
  grid.setAttribute('aria-label', `${section.label} pages`);
  sectionEntries(section).filter((entry) => !NO_TILE_KEYS[section.id]?.includes(entry.key)).forEach((entry) => {
    const tile = createTile(entry.panel ? 'page-tile' : 'page-tile quick-tile', entry.label, (el) => {
      const kind = entry.panel ? TILE_KINDS[`${section.id}/${entry.key}`] : (entry.action.kind || 'form');
      if (kind) el.dataset.kind = kind;
    });
    const icon = TILE_ICONS[section.id]?.[entry.key];
    if (icon) {
      const span = Object.assign(document.createElement('span'), { className: 'page-tile-icon', textContent: icon });
      span.setAttribute('aria-hidden', 'true');
      tile.prepend(span);
      tile.classList.add('icon-tile');
      grid.classList.add('icon-tiles');
    }
    setEntryLink(tile, section, entry);
    grid.appendChild(tile);
  });
  // One untitled card, above the section's own.
  const card = document.createElement('div');
  card.className = 'card';
  card.append(grid);
  // In Settings' own page, so its other pages don't show it.
  const solo = soloPanel(section.id);
  if (solo) solo.querySelector(':scope > .panel-header').after(card);
  else group.insertBefore(card, group.querySelector(':scope > :is(.card, .cards)') || section.panels[0] || null);
  renderPageBadges();
}

// --- Badges ("A<T $13", "28d", "Log") on a tile's corner and after its breadcrumb.
// `badge` is { text, title, record? } (record: the row it opens), or null to clear.
const pageBadges = new Map(); // "<section id>/<block slug>" -> badge

function setPageBadge(sectionId, route, badge) {
  if (badge) pageBadges.set(`${sectionId}/${route}`, badge);
  else pageBadges.delete(`${sectionId}/${route}`);
  renderPageBadges();
}

function placeBadge(parent, sectionId, route) {
  parent.querySelector(':scope > .page-badge')?.remove();
  const badge = pageBadges.get(`${sectionId}/${route}`);
  if (!badge) return;
  const el = document.createElement('span');
  el.className = 'page-badge';
  el.textContent = badge.text;
  el.title = badge.title;
  if (badge.record) {
    el.classList.add('page-badge-action');
    el.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openBadgeRecord(sectionId, route, badge.record);
    });
  }
  parent.appendChild(el);
}

// Today's day as a page: in place on its own section's pages, else by its address.
function openBadgeRecord(sectionId, route, record) {
  const panel = document.querySelector(`#${sectionId} > .panel[data-route="${route}"]`);
  if (window.healthSectionPage?.section === sectionId) openRecordRoute(panel, record);
  else location.href = routeUrl(panel, [{ slug: record }]);
}

function renderPageBadges() {
  document.querySelectorAll('.page-tile[data-route]').forEach((tile) => {
    placeBadge(tile, tile.dataset.section, tile.dataset.route);
  });
  // The loop above clears Insight's tiles too; their age badges go back on.
  renderInsightAgeBadges();
  const sectionId = window.healthSectionPage?.section;
  const crumb = sectionId && document.querySelector(`#${sectionId} > .page-crumb`);
  if (!crumb) return;
  const panel = document.documentElement.dataset.page === 'block' ? currentRoutedPanel() : null;
  if (panel) placeBadge(crumb, sectionId, panel.dataset.route);
  else crumb.querySelector(':scope > .page-badge')?.remove();
}

// "Health / Physique": every level above the current one links back.
function createCrumb(className, id = null) {
  const crumb = document.createElement('nav');
  if (id) crumb.id = id;
  crumb.className = className;
  crumb.setAttribute('aria-label', 'Breadcrumb');
  return crumb;
}

function crumbIcon() {
  const link = document.createElement('a');
  link.className = 'page-crumb-icon';
  link.href = routerRoot;
  const icon = document.createElement('img');
  icon.src = 'favicon.svg';
  icon.alt = '';
  icon.width = 20;
  icon.height = 20;
  link.appendChild(icon);
  setupCrumbIcon(link, (event) => onPageLinkClick(event, 'health', null));
  return link;
}

function crumbHomeLink() {
  const home = document.createElement('a');
  home.href = routerRoot;
  home.textContent = 'Health';
  return home;
}

function crumbSeparator(className = '') {
  const span = document.createElement('span');
  if (className) span.className = className;
  span.textContent = '/';
  return span;
}

function buildPageCrumb(section) {
  const group = document.getElementById(section.id);
  const crumb = createCrumb('page-crumb');
  // On the hub the section is the current level, so its link and separator hide.
  const back = document.createElement('a');
  back.className = 'page-crumb-back';
  back.href = section.href;
  back.textContent = section.label;
  back.addEventListener('click', (event) => onPageLinkClick(event, section.id, null));
  const current = document.createElement('span');
  current.className = 'page-crumb-current';
  // A solo section's own page is the section, so it isn't named twice.
  if (group.hasAttribute('data-solo')) crumb.append(crumbHomeLink(), crumbSeparator(), current);
  else crumb.append(back, crumbSeparator('page-crumb-back'), current);
  crumb.prepend(crumbIcon());
  group.insertBefore(crumb, group.firstChild);
}

// A block's pages that its own buttons open: Log or Add.
function buttonEntries(section, panel) {
  const quick = (QUICK_ACTIONS[section.id] || []).map((action) => action.buttonId);
  return [...(panel?.querySelectorAll('button[data-route]:not([hidden])') ?? [])]
    .filter((button) => !quick.includes(button.id))
    .map((button) => ({ label: buttonStep(button).label, panel, button }));
}

function setButtonLink(link, section, { panel, button }) {
  link.href = `${pageHref(section, panel)}${button.dataset.route}/`;
  link.dataset.button = `${panel.dataset.route}/${button.dataset.route}`;
  link.addEventListener('click', (event) => {
    if (window.healthSectionPage?.section !== section.id || !isPlainClick(event)) return;
    event.preventDefault();
    if (routedForms.length) closeFormPages(panel, () => button.click());
    else button.click();
  });
}

function buildSideNav(sections) {
  const aside = document.createElement('aside');
  aside.id = 'side-nav';
  aside.className = 'side-nav';
  aside.setAttribute('aria-label', 'Pages');
  // The links scroll inside the sidebar.
  const links = document.createElement('div');
  links.className = 'side-nav-links';
  aside.appendChild(links);
  const add = (section, entry, depth) => {
    const link = document.createElement('a');
    link.className = depth ? 'side-nav-page side-nav-child' : 'side-nav-page';
    link.style.setProperty('--depth', depth);
    if (entry.button) setButtonLink(link, section, entry);
    else setEntryLink(link, section, entry);
    link.textContent = entry.label;
    links.appendChild(link);
  };
  // Same order as the section's tiles, each main page's own pages indented under it, one
  // level only: what its buttons open (Log, Add), then the pages below it in the address.
  const parentKey = (entry) => (entry.panel ? blockPath(entry.panel) : entry.action.href()).split('/').filter(Boolean).at(-2);
  const addUnder = (section, key, depth) => {
    sectionEntries(section).filter((entry) => parentKey(entry) === key)
      .sort((a, b) => (depth ? Boolean(a.panel) - Boolean(b.panel) : 0))
      .forEach((entry) => {
        add(section, entry, depth);
        if (depth) return;
        buttonEntries(section, entry.panel).forEach((child) => add(section, child, depth + 1));
        addUnder(section, entry.key, depth + 1);
        if (entry.key === 'settings') sectionEntries(navSection('setting')).forEach((child) => add(navSection('setting'), child, depth + 1));
      });
  };
  sections.filter((s) => !s.inMenu).forEach((section) => addUnder(section, undefined, 0));
  document.body.appendChild(aside);
  document.body.classList.add('with-side-nav');
  initSideNavToggle();
}

// The block a page closes to: a view's own, the one it sits under (Chart's Physique), or a
// solo section's page for its other blocks.
// Null: the hub, or home for a solo section's page.
function parentPanel(panel) {
  if (!panel) return null;
  if (currentRouteView(panel)) return panel;
  if (parentBlock(panel)) return parentBlock(panel);
  const solo = soloPanel(routedSectionId(panel));
  return solo !== panel ? solo : null;
}

// Lights the sidebar's deepest page on the address, as the breadcrumb reads it: a day of
// Physique lights Physique, a Workouts group lights Workouts.
function markSideNav() {
  const links = [...document.querySelectorAll('#side-nav a')];
  const here = links.filter((link) => location.pathname.startsWith(link.pathname))
    .sort((a, b) => b.pathname.length - a.pathname.length)[0];
  links.forEach((link) => {
    link.classList.toggle('active', link === here);
    if (link === here) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

// Marks the current page in the sidebar and fills the breadcrumb.
function updatePageNav(panel) {
  const sectionId = window.healthSectionPage?.section ?? null;
  markSideNav();
  updateActionBar();
  if (sectionId) {
    const section = navSection(sectionId);
    const view = panel && currentRouteView(panel);
    // The pages above this one, each a link, between the section's and its own name.
    const crumb = document.querySelector(`#${sectionId} > .page-crumb`);
    crumb.querySelectorAll('.page-crumb-block').forEach((el) => el.remove());
    const above = parentPanel(panel);
    [parentBlock(above), above].filter(Boolean).forEach((block) => {
      const link = Object.assign(document.createElement('a'), { className: 'page-crumb-block', href: pageHref(section, block), textContent: routedHeadingText(block) });
      link.addEventListener('click', (event) => onPageLinkClick(event, section.id, block));
      crumb.querySelector('.page-crumb-current').before(link, crumbSeparator('page-crumb-block'));
    });
    document.querySelector(`#${sectionId} .page-crumb-current`).textContent = view
      ? view.textContent.trim()
      : (panel ? routedHeadingText(panel) : section.label);
  }
  renderPageBadges();
}

// Runs once, before the router reads the address (bootDashboard, app.js).
function initPageNav() {
  initActionBars();
  liftFormActions();
  const sections = pageNavSections();
  buildSideNav(sections);
  const section = sections.find((s) => s.id === window.healthSectionPage.section);
  if (!section) return;
  document.documentElement.classList.add('section-pages');
  section.panels.forEach(groupHeaderActions);
  section.panels.forEach(liftPageActions);
  section.panels.forEach(liftSelectionBar);
  buildPageTiles(section);
  buildHubBar(section);
  buildPageCrumb(section);
  // The form pages' crumb; updateFormPage moves it into the open form.
  document.body.appendChild(createCrumb('page-crumb form-crumb', 'form-crumb'));
}

// A form crumb link: a plain click runs onClick in place.
function formCrumbLink(text, href, onClick) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  a.addEventListener('click', (event) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    onClick();
  });
  return a;
}

// "Health / Physique / Log" over a form page; its links close the form.
function updateFormCrumb(panel, steps) {
  const crumb = document.getElementById('form-crumb');
  const section = navSection(window.healthSectionPage?.section);
  if (!crumb || !section) return;
  crumb.textContent = '';
  crumb.append(crumbIcon());
  if (section.id !== 'health') crumb.append(crumbHomeLink(), crumbSeparator());
  crumb.append(formCrumbLink(section.label, section.href, () => closeFormPages(null)));
  const blockHref = panel && pageHref(section, panel);
  // The block, under its parent's (Physique / Micronutrients); the form may be over another page.
  [parentBlock(panel), panel].filter(Boolean).forEach((block) => {
    const close = () => closeFormPages(block, block === currentRoutedPanel() ? null : () => navigateSectionPage(block));
    crumb.append(crumbSeparator(), formCrumbLink(routedHeadingText(block), pageHref(section, block), close));
  });
  // Levels between the block and the current one link too.
  steps.forEach((step, i) => {
    if (i < steps.length - 1 && panel) {
      const href = `${blockHref}${steps.slice(0, i + 1).map((s) => `${s.slug}/`).join('')}`;
      // A form's own top level (Workouts) goes back to it in place.
      const onClick = step.view
        ? () => formSubViews.get(step.slug)?.show(null)
        : () => openFormStep(panel, step);
      crumb.append(crumbSeparator(), formCrumbLink(step.label, href, onClick));
      return;
    }
    const current = document.createElement('span');
    current.className = 'page-crumb-current';
    current.textContent = step.label;
    crumb.append(crumbSeparator(), current);
  });
}

// --- One bottom bar, replacing the phone's tab bar. First match: an open form's
// actions, the hub's own bar, an unlifted visible selection bar, page actions, header group.
const SELECTION_BAR_IDS = ['physique-bulk-actions', 'nutrition-bulk-actions'];
const SELECTION_BAR_SELECTOR = SELECTION_BAR_IDS.map((id) => `#${id}`).join(', ');
const VISIBLE_SELECTION_BAR_SELECTOR = SELECTION_BAR_IDS.map((id) => `#${id}:not([hidden])`).join(', ');
const HEADER_ACTIONS_SELECTOR = ':scope > .panel-header > .panel-header-actions';

// Groups a block's header buttons, ending in ❌; wraps a bare <h2> in a .panel-header.
function groupHeaderActions(panel) {
  let header = panel.querySelector(':scope > .panel-header');
  if (!header) {
    const heading = panel.querySelector(':scope > h2');
    if (!heading) return;
    header = document.createElement('div');
    header.className = 'panel-header';
    heading.before(header);
    header.appendChild(heading);
  }
  const buttons = [...header.querySelectorAll(':scope > button')];
  const group = document.createElement('div');
  group.className = 'panel-header-actions';
  if (buttons.length) buttons[0].before(group);
  else header.appendChild(group);
  group.append(...buttons);
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn modal-close page-action-close header-action-close';
  close.title = 'Close';
  close.setAttribute('aria-label', 'Close');
  close.textContent = '❌';
  group.appendChild(close);
}

// A block's action row (Tune's ♻️ 🔄 💾) joins its header group before ❌.
function liftPageActions(panel) {
  const row = panel.querySelector('.panel-actions[data-page-actions]');
  const group = panel.querySelector(HEADER_ACTIONS_SELECTOR);
  if (!row || !group) return;
  const close = group.querySelector('.header-action-close');
  [...row.children]
    .filter((el) => !el.classList.contains('page-action-close'))
    .forEach((el) => group.insertBefore(el, close));
  row.remove();
}

// A selection bar's buttons lead the header's while rows are ticked.
function liftSelectionBar(panel) {
  const bar = panel.querySelector(SELECTION_BAR_SELECTOR);
  const group = panel.querySelector(HEADER_ACTIONS_SELECTOR);
  if (bar && group) group.prepend(bar);
}

// Each form's actions move to the form's top.
function liftFormActions() {
  document.querySelectorAll('.modal .modal-actions').forEach((bar) => {
    bar.classList.add('modal-actions-top');
    bar.parentElement.prepend(bar);
  });
}

function currentActionBar() {
  if (!window.healthSectionPage) return null;
  const formBar = document.querySelector('html[data-form-page] .modal.form-page .modal-actions');
  if (formBar) return formBar;
  const panel = document.querySelector(`#${window.healthSectionPage.section} > .panel.page-active`);
  if (!panel) return document.querySelector(`#${window.healthSectionPage.section} > .hub-actions`);
  // A selection bar lifted into the header group shows inside that group's bar.
  const selectionBar = panel.querySelector(VISIBLE_SELECTION_BAR_SELECTOR);
  if (selectionBar && !selectionBar.closest('.panel-header-actions')) return selectionBar;
  return panel.querySelector('.panel-actions[data-page-actions]')
    || panel.querySelector(HEADER_ACTIONS_SELECTOR);
}

// Puts className on el (if any) and off every other element.
function markOnly(className, el) {
  document.querySelectorAll(`.${className}`).forEach((other) => {
    if (other !== el) other.classList.remove(className);
  });
  el?.classList.add(className);
}

function updateActionBar() {
  const bar = currentActionBar();
  markOnly('action-bar', bar);
  // A view hub (Insight before a mode is picked) shows only ❌.
  const panel = bar?.closest('.panel');
  const onHub = !!panel && !!panel.querySelector('[data-route-view]') && !currentRouteView(panel)
    && !bar.closest(SELECTION_BAR_SELECTOR);
  markOnly('action-bar-hub', onHub ? bar : null);
  if (bar) document.documentElement.dataset.actionBar = '1';
  else delete document.documentElement.dataset.actionBar;
}

// ❌ on a selection bar clears it; elsewhere it leaves the page. (A form's ❌ is its Cancel.)
function onPageActionClose(event) {
  const close = event.target.closest('.page-action-close');
  if (!close) return;
  const selectionBar = close.closest(SELECTION_BAR_SELECTOR);
  if (selectionBar) {
    const panel = selectionBar.closest('.panel');
    const selectAll = panel.querySelector('thead input[type="checkbox"]:checked');
    if (selectAll) selectAll.click();
    panel.querySelectorAll('tbody input[type="checkbox"]:checked').forEach((box) => box.click());
    return;
  }
  if (!window.healthSectionPage) return;
  const parent = parentPanel(currentRoutedPanel());
  if (!parent && soloPanel(window.healthSectionPage.section)) {
    location.href = routerRoot;
    return;
  }
  navigateSectionPage(parent);
}

function initActionBars() {
  document.addEventListener('click', onPageActionClose);
  SELECTION_BAR_IDS.forEach((id) => {
    const bar = document.getElementById(id);
    if (bar) new MutationObserver(updateActionBar).observe(bar, { attributes: true, attributeFilter: ['hidden'] });
  });
}
