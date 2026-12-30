// Every page of the app is a stub that loads this file, which fetches app.html (the
// only copy of the markup), rebuilds it here and shows one section: Health, whose hub
// is the app root and whose pages sit right under it (log/, activity/), or Setting
// (setting/).

(function () {
  // Pinned absolute, so the router's pushState can't shift relative URLs.
  const base = document.querySelector('base');
  base.href = base.href;

  // Path below the app root: "<block>/<button>", or "setting/<button>" (see router.js).
  const PARTS = location.pathname
    .slice(new URL(base.href).pathname.length)
    .split('/')
    .filter((part) => part && part !== 'index.html');
  const SLUG = PARTS[0] === 'setting' ? PARTS.shift() : '';
  const ROUTE = PARTS;

  // Start-up steps, registered instead of window.load (long past by the time the
  // scripts arrive), once the app's own have loaded. Route steps run first, so the page
  // shows the right view straight away. Google's script may still be coming (allScripts).
  const bootSteps = [];
  const routeSteps = [];

  window.healthSectionPage = {
    slug: SLUG,
    route: ROUTE,
    section: null,
    onBoot(step) {
      bootSteps.push(step);
    },
    onRoute(step) {
      routeSteps.push(step);
    },
  };

  // Content stays hidden until the route steps have run (style.css).
  document.documentElement.dataset.routing = '';

  // The sheet requests this section opens with, as sheet.js noted them last time, sent now
  // so Google answers while the scripts load. sheet.js takes each answer, or asks itself.
  const FIRST_READS_KEY = `health_first_reads_${SLUG}`;
  const earlyReads = new Map(); // url -> Promise<Response>
  window.healthSectionPage.firstReads = { key: FIRST_READS_KEY, early: earlyReads };
  try {
    const { token, expiresAt } = JSON.parse(localStorage.getItem('health_token')) ?? {};
    const noted = JSON.parse(localStorage.getItem(FIRST_READS_KEY)) ?? {};
    const mine = noted.sheet && noted.sheet === localStorage.getItem('health_spreadsheet_id');
    if (mine && expiresAt - Date.now() > 60000 && localStorage.getItem('health_offline') !== '1') {
      noted.urls.forEach((url) => {
        const answer = fetch(url, { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
        answer.catch(() => {});
        earlyReads.set(url, answer);
      });
    }
  } catch { /* nothing noted, or storage is blocked: sheet.js asks as usual */ }

  // Raw attribute values only: the parsed document's base is this page's URL, so
  // its resolved node.src would point inside this section's directory.
  function reviveScript(node) {
    const script = document.createElement('script');
    for (const { name, value } of node.attributes) script.setAttribute(name, value);
    script.textContent = node.textContent;
    // A created script defaults to async; app.html's order is load-bearing, so
    // only the ones marked async stay that way.
    if (!node.hasAttribute('async')) script.async = false;
    return script;
  }

  // `ordered` collects the in-order scripts alone: the app's own, not Google's async ones.
  function appendScript(node, parent, pending, ordered) {
    const script = reviveScript(node);
    if (script.src) {
      const loaded = new Promise((resolve) => {
        // error resolves too: a 404 leaves the page half-built,
        // rather than hanging before the boot steps.
        script.addEventListener('load', resolve, { once: true });
        script.addEventListener('error', resolve, { once: true });
      });
      pending.push(loaded);
      if (!script.async) ordered.push(loaded);
    }
    parent.appendChild(script);
  }

  function adoptHead(source, pending, ordered) {
    const stylesheets = new Set(
      [...document.head.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute('href')),
    );

    [...source.head.children].forEach((node) => {
      // The stub's own <base>, <title> and stylesheet (fetched alongside app.html) stay.
      if (node.tagName === 'BASE' || node.tagName === 'TITLE') return;
      if (node.tagName === 'LINK' && stylesheets.has(node.getAttribute('href'))) return;
      if (node.tagName === 'SCRIPT') {
        // The stub's own head already ran it (motion.js, theme-boot.js).
        if (node.getAttribute('src') && document.head.querySelector(`script[src="${node.getAttribute('src')}"]`)) return;
        appendScript(node, document.head, pending, ordered);
        return;
      }
      document.head.appendChild(document.importNode(node, true));
    });
  }

  // Everything but the scripts, which must be recreated to run and go in last, after
  // showOnly, so no renderer sees the other sections visible.
  function adoptBody(source) {
    const scripts = [];
    [...source.body.childNodes].forEach((node) => {
      if (node.tagName === 'SCRIPT') {
        scripts.push(node);
        return;
      }
      document.body.appendChild(document.importNode(node, true));
    });
    return scripts;
  }

  // Hidden, not removed: loadDashboard still renders into every wrapper, and the router
  // shows another section in this one's place (enterSection).
  function showOnly(sectionId) {
    document.documentElement.dataset.section = sectionId;
    window.healthSectionPage.section = sectionId;

    document.querySelectorAll('#dashboard .panel-group').forEach((group) => {
      group.hidden = group.id !== sectionId;
    });
    // The wrapper's own address, even on a deeper block/button page.
    const path = document.querySelector(`#main-nav a[data-section="${sectionId}"]`).getAttribute('href');
    const url = new URL(path || '.', base.href).href;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = url;
    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.content = url;
  }

  window.healthSectionPage.show = showOnly;

  function showLoadError(message) {
    document.body.innerHTML = '';
    const note = document.createElement('p');
    note.className = 'status status-error page-note';
    note.textContent = `Couldn't load this page: ${message}. `;
    const home = document.createElement('a');
    home.href = '.';
    home.textContent = 'Open Health';
    note.appendChild(home);
    document.body.appendChild(note);
  }

  async function build() {
    // Relative to the stub's <base>, so this is the one app.html at the root.
    // Always checked with the server, but sent again only if it changed.
    const response = await fetch('app.html', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`app.html returned ${response.status}`);
    const source = new DOMParser().parseFromString(await response.text(), 'text/html');

    const link = [...source.querySelectorAll('#main-nav a[data-section]')]
      .find((a) => a.getAttribute('href').replace(/\/+$/, '') === SLUG);
    if (!link) throw new Error(`"${SLUG}" isn't one of the app's sections`);

    // Adds the rest of app.html's head (page-boot.js runs before the body's scripts).
    const pending = [];
    const ordered = [];
    adoptHead(source, pending, ordered);

    if (document.readyState === 'loading') {
      await new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
    }

    const scripts = adoptBody(source);
    showOnly(link.dataset.section);
    scripts.forEach((node) => appendScript(node, document.body, pending, ordered));

    await Promise.all(ordered);
    routeSteps.forEach((step) => step());
    delete document.documentElement.dataset.routing;
    // Its cards come in the way the load went (motion.js).
    window.Motion?.enterPage();

    window.healthSectionPage.allScripts = Promise.all(pending);
    bootSteps.forEach((step) => step());
  }

  build().catch((err) => {
    delete document.documentElement.dataset.routing;
    console.error('Section page failed to load:', err);
    showLoadError(err.message);
  });
}());
