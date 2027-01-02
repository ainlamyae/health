// motion.js — every animation in Health, in one place: the timing, the CSS
// motion rules, and the code that plays them. Loaded in <head> (index.html and
// every section stub) so its rules and the cross-page transition are in before
// the first paint. Other files only call window.Motion; none animates itself.
//
//   1. Timing         springs and curves
//   2. Stylesheet     transitions, keyframes, view transitions
//   3. Page loads     down, up or sideways between pages
//   4. Moving content shared by forms and pages
//   5. Forms          opening is down, closing up
//   6. Toast
//   7. Pages          hub, page and view (router.js): down, up or sideways
//   8. Feedback       busy icons, panel entry, confetti, row highlight
//   9. Heartbeat      a pulse along the breadcrumb while the app is connected
//
// Two motions only: down/up a level (by the breadcrumb) and sideways on the
// same level. Only content moves; the background, bars and breadcrumb stay still.

(function () {
  'use strict';

  const html = document.documentElement;
  const APP_ROOT = new URL('../../', document.currentScript.src).pathname;

  // ── 1. Timing ─────────────────────────────────────────────────────────────

  // A SwiftUI-style spring (response s, bounce 0-1, launch velocity) as a CSS
  // linear() easing plus the time it takes to settle.
  function spring(response, bounce = 0, v0 = 0) {
    const w0 = (2 * Math.PI) / response;
    const z = 1 - bounce;
    const x = (t) => {
      if (z >= 1) return 1 - Math.exp(-w0 * t) * (1 + (w0 - v0) * t);
      const wd = w0 * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0 - v0) / wd) * Math.sin(wd * t));
    };
    let end = response * 0.5;
    while (end < 3 && [0, 0.02, 0.05, 0.1].some((d) => Math.abs(x(end + d) - 1) > 0.002)) end += 0.01;
    const points = [];
    for (let i = 0; i < 40; i++) points.push(+x((end * i) / 40).toFixed(3));
    return { duration: Math.round(end * 1000), easing: `linear(${points.join(', ')}, 1)` };
  }

  const EASE = 'cubic-bezier(.2, .8, .2, 1)'; // quick start, soft settle
  const EASE_BOUNCE = 'cubic-bezier(.3, 1.3, .5, 1)'; // springs back past rest
  const EASE_AWAY = 'cubic-bezier(.4, 0, 1, 1)'; // speeds up as it leaves

  // Every move (down, up, sideways): what leaves accelerates away and is gone first,
  // so what arrives (slowing as it lands) never overlaps its content.
  const SWIPE_IN = { duration: 550, easing: EASE };
  const SWIPE_OUT = { duration: 350, easing: EASE_AWAY };
  // Sideways crosses the screen's width, so on a wide screen it gets up to 30% longer
  // to look as fast as down and up; never shorter.
  const SIDEWAYS_MAX_SCALE = 1.3;
  const moveScale = (move) => (move === 'sideways'
    ? Math.min(SIDEWAYS_MAX_SCALE, Math.max(1, Math.sqrt(innerWidth / innerHeight)))
    : 1);
  const swipe = (timing, move) => ({ ...timing, duration: Math.round(timing.duration * moveScale(move)) });

  const POP = spring(0.38, 0.28); // toast in
  const SINK = { duration: 260, easing: EASE_AWAY }; // toast out

  // Pages on one level, left to right: Paper leads the tiles, Setting ends them, Privacy
  // and Copyright end the footer; the rest lie between. Listed here because a page has no nav yet when
  // it's revealed.
  const PAGE_RANK = { paper: 0, setting: 2, privacy: 3, copyright: 4 };
  const OTHER_PAGE_RANK = 1;

  // ── 2. Stylesheet ─────────────────────────────────────────────────────────

  // Held still while the page moves: [selector, view-transition name].
  const HELD = [
    ['#app-backdrop', 'app-backdrop'],
    ['header h1', 'app-logo'], // the logo row on a wide screen, with the sidebar's toggle
    ['.nav', 'app-nav'],
    ['.side-nav', 'app-side-nav'],
    ['.header-actions', 'app-account'],
    ['.page-crumb', 'app-crumb'],
    ['.action-bar', 'app-action-bar'],
    ['.site-footer', 'app-footer'],
  ];

  const CSS = `
:root {
  --ease-spring: ${EASE};
  --ease-ios-bounce: ${EASE_BOUNCE};
  --transition-colors: background-color .2s ${EASE}, color .2s ${EASE}, border-color .2s ${EASE};
}

/* Colour changes */
body, .card, .modal-card, .side-nav-toggle, .account-avatar-btn { transition: var(--transition-colors); }
.nav a { transition: color .2s ${EASE}; }
.body-mass-progress-meter-callout { transition: background .3s ${EASE}; }
.body-mass-progress-meter-fill { transition: width .3s ${EASE}; }
.side-nav { transition: transform .2s ease, visibility .2s; }

/* Press: gives under the finger, springs back on release */
.btn { transition: var(--transition-colors), transform .3s ${EASE_BOUNCE}; }
.btn:active:not(:disabled) {
  transform: scale(.94);
  transition: var(--transition-colors), transform .1s ease-out;
}
.page-tile { transition: transform .2s ${EASE}, box-shadow .2s ${EASE}, opacity .2s ${EASE}; }
.page-tile:active { opacity: .6; transform: scale(.97); }

/* Hover lift */
.panel { transition: var(--transition-colors), transform .2s ${EASE}, box-shadow .2s ${EASE}; }
.panel:hover, .page-tile:hover, .page-tile:focus-visible { transform: translateY(-2px); }

/* Fold and unfold */
.panel-toggle-icon { transition: transform .2s ${EASE}; }
.panel > *:not(h2):not(.panel-header) {
  transition: max-height .3s ${EASE}, opacity .2s ${EASE}, margin .3s ${EASE},
    padding .3s ${EASE}, border-width .3s ${EASE};
}

/* On a page of its own nothing folds: the other panels shut at once, or the page
   would arrive too tall and show a scrollbar while they shrink. */
html.section-pages .panel > *:not(h2):not(.panel-header) { transition: none; }

/* Panels fade in one after another (enterPanel) */
.panel.panel-enter {
  animation: panel-enter .3s ${EASE} both;
  animation-delay: calc(var(--enter-index, 0) * 70ms);
}
@keyframes panel-enter {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}

/* The open page sits still: a transform would pin its fixed bottom bar to it. */
html.section-pages .panel.page-active,
html.section-pages .panel.page-active:hover {
  animation: none;
  transform: none;
  transition: none;
}

/* Busy emoji button: bounces and glows like the sign-in key (signin-glow, style.css),
   then settles (iconBusy/iconSettle) */
.btn.icon-busy {
  animation: signin-glow 1.1s ease-in-out infinite;
}
.btn.icon-settle {
  animation: icon-busy-settle .4s cubic-bezier(.34, 1.56, .64, 1);
}
/* Round, as the key is, and in front of its neighbours while enlarged. */
.btn:is(.icon-busy, .icon-settle) {
  border-radius: 50%;
  position: relative;
  z-index: 5;
}
@keyframes icon-busy-settle {
  0% { transform: scale(1.4); } 45% { transform: scale(.85); }
  72% { transform: scale(1.15); } 100% { transform: scale(1); }
}

/* Confetti, over everything; clicks pass through */
.confetti-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 120;
}

/* A table row pointed out: a soft tint that fades (highlightRow) */
.row-highlight > td { animation: row-highlight 1.8s ease-out; }
.heartbeat {
  position: absolute;
  height: 48px;
  overflow: hidden;
  contain: strict;
  pointer-events: none;
}
.heartbeat > * { position: absolute; top: 0; left: 0; }
.heartbeat-lit {
  height: 100%;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(90deg, transparent, rgba(0, 0, 0, .25) 50%, #000);
  mask-image: linear-gradient(90deg, transparent, rgba(0, 0, 0, .25) 50%, #000);
}
.heartbeat-lit canvas { display: block; }
/* The dot in its glow: faint rings, as a blur costs far more. */
.heartbeat-dot {
  width: 6px;
  height: 6px;
  margin: -3px;
  border-radius: 50%;
  background: var(--color-danger);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-danger) 34%, transparent), 0 0 0 4px color-mix(in srgb, var(--color-danger) 12%, transparent);
}
@media print { .heartbeat { display: none; } }
@keyframes row-highlight { 0%, 30% { background-color: rgba(255, 149, 0, .3); } }

/* Page loads, by html[data-move] (set below): down, up or sideways (--move-side
   1 to the right, -1 to the left). The HELD parts are named out and stay still. */
@view-transition { navigation: auto; }
${HELD.map(([selector, name]) => `
${selector} { view-transition-name: ${name}; }
::view-transition-group(${name}) { animation: none; }
::view-transition-old(${name}), ::view-transition-new(${name}) { animation: none; mix-blend-mode: normal; }`).join('')}
/* The background never moves. What moves is the page's content alone (body, named
   app-page while moving, see-through), never the whole page: a whole-page image
   carries the canvas colour with it. Both pages are marked while moving (the
   leaving one data-move-out, from pageswap), at once (a colour transition would
   leave it solid when captured). */
html:is([data-move], [data-move-out]) { view-transition-name: none; background: transparent; }
html:is([data-move], [data-move-out]) body { view-transition-name: app-page; background: transparent; transition: none; }
html:is([data-move], [data-move-out]) body::before { visibility: hidden; }
::view-transition-group(app-page) { animation: none; }
/* The leaving page where it was scrolled to (--move-old-y). */
::view-transition-old(app-page) { inset-block-start: calc(var(--move-old-y, 0) * -1px); }
/* Held parts are drawn over the moving page, so the full-screen backdrop goes under it. */
::view-transition-group(app-backdrop) { z-index: -1; }
/* The arriving page's own held parts and background stay hidden while it moves in,
   so they never ride along (a section page builds them after the move has begun);
   the leaving page's, held still, show until it lands. */
html[data-move] :is(${HELD.map(([selector]) => selector).join(', ')}) { visibility: hidden; }
::view-transition-old(app-page), ::view-transition-new(app-page) {
  animation-fill-mode: both;
  mix-blend-mode: normal;
}
/* --move-scale lengthens a sideways move on a wide screen (moveScale). */
::view-transition-old(app-page) { animation-duration: calc(${SWIPE_OUT.duration}ms * var(--move-scale, 1)); animation-timing-function: ${SWIPE_OUT.easing}; }
::view-transition-new(app-page) { animation-duration: calc(${SWIPE_IN.duration}ms * var(--move-scale, 1)); animation-timing-function: ${SWIPE_IN.easing}; }
html[data-move="down"]::view-transition-old(app-page) { animation-name: down-out; }
html[data-move="down"]::view-transition-new(app-page) { animation-name: down-in; }
html[data-move="up"]::view-transition-old(app-page) { animation-name: up-out; z-index: 1; }
html[data-move="up"]::view-transition-new(app-page) { animation-name: up-in; }
html[data-move="sideways"]::view-transition-old(app-page) { animation-name: sideways-out; }
html[data-move="sideways"]::view-transition-new(app-page) { animation-name: sideways-in; }
/* A section page still building when revealed: both pages hold until it's built (enterPage). */
html[data-move-wait]::view-transition-old(app-page), html[data-move-wait]::view-transition-new(app-page) { animation-play-state: paused; }
/* By the screen, not the page image (as tall as the page). */
@keyframes down-in { from { transform: translateY(100vh); } }
@keyframes down-out { to { transform: translateY(-100vh); } }
@keyframes up-in { from { transform: translateY(-100vh); } }
@keyframes up-out { to { transform: translateY(100vh); } }
@keyframes sideways-in { from { transform: translateX(calc(var(--move-side) * 100vw)); } }
@keyframes sideways-out { to { transform: translateX(calc(var(--move-side) * -100vw)); } }
`;

  function installStyles() {
    if (document.getElementById('motion-styles')) return;
    const style = document.createElement('style');
    style.id = 'motion-styles';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  // ── 3. Page loads ─────────────────────────────────────────────────────────
  // Each page notes its address as it leaves; the next reads it to know which
  // way it came. No Navigation API needed, so Safari moves too.

  const FROM_KEY = 'health_motion_from';
  const FROM_MAX_AGE_MS = 10000; // an older note is a stale visit, not this load's origin
  const MOVE_WAIT_MAX_MS = 3000; // longest a building page holds both pages still
  const MOVE_CLEAR_FAILSAFE_MS = SWIPE_IN.duration * SIDEWAYS_MAX_SCALE + 4000;

  // Address parts under the app root: ['health', 'physique'], [] for home.
  function addressParts(url) {
    const path = new URL(url, location.href).pathname;
    return (path.startsWith(APP_ROOT) ? path.slice(APP_ROOT.length) : path).split('/').filter(Boolean);
  }

  // The move between two addresses: sideways between two pages under the home page (menu
  // order), else down to a deeper address or up to a shorter one.
  function moveBetween(fromUrl, toUrl) {
    const from = addressParts(fromUrl);
    const to = addressParts(toUrl);
    const rank = ([page]) => PAGE_RANK[page] ?? OTHER_PAGE_RANK;
    if (from.length && to.length && from[0] !== to[0]) return { move: 'sideways', side: rank(to) >= rank(from) ? 1 : -1 };
    return { move: to.length < from.length ? 'up' : 'down', side: 1 };
  }

  function noteLeaving() {
    try { sessionStorage.setItem(FROM_KEY, JSON.stringify({ url: location.href, y: Math.round(scrollY), at: Date.now() })); } catch { /* no storage: no motion */ }
  }

  // Where this load came from (a reload, or nothing recent: no motion).
  function arrivedFrom() {
    try {
      const note = JSON.parse(sessionStorage.getItem(FROM_KEY) || 'null');
      sessionStorage.removeItem(FROM_KEY);
      if (!note || Date.now() - note.at > FROM_MAX_AGE_MS || note.url === location.href) return null;
      return note;
    } catch {
      return null;
    }
  }

  const cameFrom = arrivedFrom();
  let loadMove = cameFrom && moveBetween(cameFrom.url, location.href);
  let leftAtY = cameFrom?.y || 0;
  // Every page but Privacy and Copyright builds itself after load, before or after the reveal, and says
  // when it's done (enterPage): the app's from app.html, the paper from its text.
  const buildsItself = !['privacy', 'copyright'].includes(addressParts(location.href)[0]);
  let pendingMove = loadMove && buildsItself ? loadMove : null;
  let revealed = !('onpagereveal' in window); // no reveal event coming: act on build
  let built = false;
  let viewMoving = false; // a page transition is carrying this load

  const MOVE_PROPS = ['--move-side', '--move-old-y', '--move-scale'];

  function markMove(m) {
    html.dataset.move = m.move;
    html.style.setProperty('--move-side', m.side);
    html.style.setProperty('--move-old-y', leftAtY);
    html.style.setProperty('--move-scale', moveScale(m.move));
  }

  function clearMove() {
    delete html.dataset.move;
    delete html.dataset.moveWait;
    MOVE_PROPS.forEach((prop) => html.style.removeProperty(prop));
  }

  // Only where a page transition will read it; cleared when it ends (failsafe).
  if (loadMove && !revealed) {
    markMove(loadMove);
    setTimeout(clearMove, MOVE_CLEAR_FAILSAFE_MS);
  }

  // The transition moves old and new together; a page still building holds
  // both where they are until it's built, so the new one never comes in blank.
  function onPageReveal(event) {
    revealed = true;
    viewMoving = false;
    // Shown again from the back/forward cache: its own load ran long ago, so
    // the way it came is read now (a fresh load already took the note).
    const again = arrivedFrom();
    if (again) {
      loadMove = moveBetween(again.url, location.href);
      leftAtY = again.y || 0;
      markMove(loadMove);
      built = true;
      pendingMove = null;
    }
    const vt = event.viewTransition;
    if (!vt) clearMove();
    else if (!loadMove) vt.skipTransition();
    else {
      viewMoving = true;
      pendingMove = null;
      if (buildsItself && !built) {
        html.dataset.moveWait = '';
        setTimeout(() => delete html.dataset.moveWait, MOVE_WAIT_MAX_MS);
      }
      vt.finished.then(clearMove, clearMove);
    }
    if (built) moveBuiltPage();
  }

  // Called by section-page.js and the paper's script.js once the page is built.
  function enterPage() {
    built = true;
    delete html.dataset.moveWait;
    if (revealed) moveBuiltPage();
  }

  // No page transition (an older browser): the new page's cards move in on their own.
  function moveBuiltPage() {
    const m = pendingMove;
    pendingMove = null;
    const screen = !viewMoving && m && currentScreen();
    if (screen) moveIn(screen.matches('.modal') ? screen.querySelector('.modal-card') || screen : screen, m.move, m.side);
  }

  // ── 4. Moving content ─────────────────────────────────────────────────────
  // Down a level the new screen rises from the bottom as the old one goes off the
  // top; up a level the reverse. Sideways, the new one sweeps in from the right
  // (going on) or the left (going back), the old one out the other side. Only
  // cards and fields move: the breadcrumb, bars and background stay put, on top.

  function currentSection() {
    return window.healthSectionPage && typeof routedSectionId === 'function' ? document.getElementById(routedSectionId(null)) : null;
  }

  const whenDone = (anim, fn) => anim.finished.then(fn, fn);
  const removeOnFinish = (anim, el) => whenDone(anim, () => el.remove());

  // A copy of el for an exit animation: no ids to clash with the live one, unfocusable.
  function inertCopy(el) {
    const copy = el.cloneNode(true);
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach((child) => child.removeAttribute('id'));
    copy.inert = true;
    copy.setAttribute('aria-hidden', 'true');
    return copy;
  }

  const STILL = '.page-crumb, .action-bar';
  const GHOST_Z = '5'; // over the page, under the breadcrumb (6), sidebar (7) and bars (9+)

  // What moves in root: everything but STILL. Ancestors of a STILL element are
  // split into their children, so no transform ever carries the fixed bar.
  function movers(root) {
    const out = [];
    [...root.children].forEach((el) => {
      if (!el.getClientRects().length || el.matches(STILL)) return;
      if (el.querySelector(STILL)) out.push(...movers(el));
      else out.push(el);
    });
    return out;
  }

  // Script animations only; CSS ones (busy icons, hover) are left alone.
  function stopMoves(root) {
    root.getAnimations({ subtree: true })
      .filter((a) => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition))
      .forEach((a) => a.cancel());
  }

  // Where new content starts, just off screen: down from the bottom edge, up
  // from the top edge, sideways from the right (side 1) or left (side -1) edge.
  function startOffset(move, side, rect) {
    if (move === 'down') return { axis: 'Y', d: innerHeight - Math.max(rect.top, 0) };
    if (move === 'up') return { axis: 'Y', d: -Math.max(rect.bottom, 0) };
    return { axis: 'X', d: side > 0 ? innerWidth - Math.max(rect.left, 0) : -Math.max(rect.right, 0) };
  }

  // Content still below the window makes the page taller than it will be: no scrollbar for
  // that, unless the page at rest needs one. Called before the move starts.
  let scrollHolds = 0;
  function scrollHold() {
    if (!scrollHolds && html.scrollHeight > innerHeight) return () => {};
    scrollHolds++;
    html.style.overflow = 'hidden';
    return () => { if (!--scrollHolds) html.style.overflow = ''; };
  }

  // New content in. A form card moves by top/left, not transform, so its fixed bar stays.
  function moveIn(root, move, side = 1) {
    const release = scrollHold();
    const { axis, d } = startOffset(move, side, root.getBoundingClientRect());
    if (root.matches('.modal-card')) {
      const prop = axis === 'Y' ? 'top' : 'left';
      const cs = getComputedStyle(root);
      const base = parseFloat(cs[prop]) || 0;
      const wasStatic = cs.position === 'static';
      if (wasStatic) root.style.position = 'relative';
      const anim = root.animate([{ [prop]: `${base + d}px` }, { [prop]: `${base}px` }], swipe(SWIPE_IN, move));
      whenDone(anim, () => { if (wasStatic) root.style.position = ''; release(); });
      return;
    }
    const frames = [{ transform: `translate${axis}(${d}px)` }, { transform: 'none' }];
    Promise.allSettled(movers(root).map((el) => el.animate(frames, swipe(SWIPE_IN, move)).finished)).then(release);
  }

  // The old screen's copy out: down, off the top under the new one; up, off the
  // bottom over it; sideways, off the other side.
  function moveOut(snap, move, side = 1) {
    document.body.appendChild(snap.wrap);
    snap.wrap.style.zIndex = move === 'up' ? GHOST_Z : '-1';
    const to = move === 'down' ? `translateY(${-innerHeight}px)`
      : move === 'up' ? `translateY(${innerHeight}px)`
        : `translateX(${-side * innerWidth}px)`;
    const anim = snap.wrap.animate([{ transform: 'none' }, { transform: to }], { ...swipe(SWIPE_OUT, move), fill: 'forwards' });
    removeOnFinish(anim, snap.wrap);
    return anim;
  }

  // In a copy the breadcrumb and action bar keep their room (none, if fixed) unseen.
  function hideStill(copy, live) {
    const pick = (root) => [root, ...root.querySelectorAll(STILL)].filter((el) => el.matches(STILL));
    const lives = pick(live);
    pick(copy).forEach((el, i) => {
      const fixed = lives[i] && getComputedStyle(lives[i]).position === 'fixed';
      el.classList.remove('action-bar');
      if (fixed) el.style.display = 'none';
      else el.style.visibility = 'hidden';
    });
  }

  // A copy outside the form page loses its rules, so what they hid is hidden again.
  function hideLikeLive(copy, live) {
    const copies = copy.querySelectorAll('*');
    live.querySelectorAll('*').forEach((el, i) => {
      if (copies[i] && getComputedStyle(el).display === 'none') copies[i].style.display = 'none';
    });
  }

  // What's on screen: the open form page, else the section page.
  function currentScreen() {
    const form = document.querySelector('html[data-form-page] .modal.form-page:not([hidden])');
    if (form) return form;
    const section = currentSection();
    return section && section.getClientRects().length ? section : null;
  }

  // What's on screen in section now, as a fixed copy (canvases redrawn).
  function snapshot(section) {
    const r = section.getBoundingClientRect();
    const cs = getComputedStyle(section);
    const wrap = document.createElement('div');
    wrap.inert = true;
    wrap.setAttribute('aria-hidden', 'true');
    Object.assign(wrap.style, {
      position: 'fixed', left: `${r.left}px`, top: '0', width: `${r.width}px`, height: `${innerHeight}px`,
      overflow: 'hidden', pointerEvents: 'none', zIndex: GHOST_Z,
    });
    const inner = wrap.appendChild(document.createElement('div'));
    Object.assign(inner.style, { display: cs.display, flexDirection: cs.flexDirection, gap: cs.gap, transform: `translateY(${r.top}px)` });
    [...section.children].filter((el) => el.getClientRects().length).forEach((el) => {
      const copy = inner.appendChild(el.cloneNode(true));
      hideStill(copy, el);
      const from = el.querySelectorAll('canvas');
      copy.querySelectorAll('canvas').forEach((c, i) => {
        try { c.width = from[i].width; c.height = from[i].height; c.getContext('2d').drawImage(from[i], 0, 0); } catch { /* blank is fine */ }
      });
    });
    return { wrap };
  }

  // ── 5. Forms and dialogs ──────────────────────────────────────────────────

  const ghosts = new Map(); // modal -> its closing copy

  // An overlay's backdrop fades with its card.
  function fadeBackdrop(el, show, timing) {
    const cs = getComputedStyle(el);
    const frames = [
      { backgroundColor: 'rgba(0, 0, 0, 0)' },
      { backgroundColor: cs.backgroundColor },
    ];
    return el.animate(show ? frames : frames.reverse(), { ...timing, fill: show ? 'none' : 'forwards' });
  }

  // A form is a level down: its card rises as the screen under it goes off the top.
  function openCard(modal, behind) {
    const card = modal.querySelector('.modal-card');
    if (!card || modal.hidden) return behind?.wrap.remove();
    stopMoves(card);
    if (modal.classList.contains('form-page') && behind) moveOut(behind, 'down');
    else {
      behind?.wrap.remove();
      fadeBackdrop(modal, true, SWIPE_IN);
    }
    moveIn(card, 'down');
  }

  // A copy of the card left where it was, since the real one is gone at once.
  function ghostOf(modal) {
    const card = modal.querySelector('.modal-card');
    const r = card && card.getBoundingClientRect();
    if (!r?.width || !r.height) return null;
    const cs = getComputedStyle(card);
    const ghost = inertCopy(card);
    hideLikeLive(ghost, card);
    hideStill(ghost, card);
    const page = modal.classList.contains('form-page');
    Object.assign(ghost.style, {
      position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`,
      maxWidth: 'none', maxHeight: 'none', margin: '0', overflow: 'hidden', pointerEvents: 'none',
      // A form page's copy stays under the bars; an overlay's over its backdrop.
      zIndex: page ? GHOST_Z : '1000',
      background: cs.background, borderRadius: cs.borderRadius, boxShadow: cs.boxShadow, padding: cs.padding,
      color: cs.color, font: cs.font,
    });
    let backdrop = null;
    if (!page) {
      const ms = getComputedStyle(modal);
      backdrop = document.createElement('div');
      Object.assign(backdrop.style, {
        position: 'fixed', inset: '0', zIndex: '999', pointerEvents: 'none',
        backgroundColor: ms.backgroundColor,
      });
      document.body.appendChild(backdrop);
    }
    document.body.appendChild(ghost);
    return { ghost, backdrop, page, top: r.top, started: false };
  }

  function dropGhost(modal) {
    const g = ghosts.get(modal);
    if (!g) return;
    ghosts.delete(modal);
    g.ghost.remove();
    g.backdrop?.remove();
  }

  // Closing is a level up: the card goes off the bottom as its parent (page or form) comes down.
  function closeCard(modal, g) {
    if (ghosts.get(modal) !== g) return;
    g.started = true;
    if (g.backdrop) fadeBackdrop(g.backdrop, false, SWIPE_OUT);
    const screen = g.page && currentScreen();
    if (screen) {
      const root = screen.matches('.modal') ? screen.querySelector('.modal-card') : screen;
      stopMoves(root);
      moveIn(root, 'up');
    }
    const anim = g.ghost.animate([{ transform: 'none' }, { transform: `translateY(${innerHeight - Math.max(g.top, 0)}px)` }],
      { ...SWIPE_OUT, fill: 'forwards' });
    whenDone(anim, () => { if (ghosts.get(modal) === g) dropGhost(modal); });
  }

  function beforeOpen(modal) {
    // Closed and reopened in one go (a save): no animation either way.
    const pending = ghosts.get(modal);
    dropGhost(modal);
    if (pending && !pending.started) return null;
    const screen = currentScreen();
    const behind = screen ? snapshot(screen) : null;
    return () => openCard(modal, behind);
  }

  function beforeClose(modal) {
    dropGhost(modal);
    modal.querySelector('.modal-card')?.getAnimations().forEach((a) => a.cancel());
    const g = ghostOf(modal);
    if (!g) return null;
    ghosts.set(modal, g);
    return () => closeCard(modal, g);
  }

  // ── 6. Toast: springs down from under the breadcrumb, rises away ──────────────────────

  function beforeToast(toast, show) {
    if (show) {
      return () => toast.animate([
        { transform: 'translate(-50%, -140%) scale(.9)', opacity: 0 },
        { opacity: 1, offset: .3 },
        { transform: 'translate(-50%, 0) scale(1)', opacity: 1 },
      ], POP);
    }
    if (!toast.getBoundingClientRect().width) return null;
    const ghost = inertCopy(toast);
    ghost.hidden = false;
    Object.assign(ghost.style, { pointerEvents: 'none', top: getComputedStyle(toast).top });
    document.body.appendChild(ghost);
    return () => removeOnFinish(ghost.animate([
      { transform: 'translate(-50%, 0) scale(1)', opacity: 1 },
      { transform: 'translate(-50%, -60%) scale(.94)', opacity: 0 },
    ], { ...SINK, fill: 'forwards' }), ghost);
  }

  // Every open and close goes through each modal's (and the toast's) `hidden`,
  // wherever it's set; the write itself always happens synchronously.
  let ready = false;

  function init() {
    if (ready || typeof Element.prototype.animate !== 'function') return;
    ready = true;
    const native = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'hidden');
    const hook = (el, before, onError) => Object.defineProperty(el, 'hidden', {
      configurable: true,
      get() { return native.get.call(this); },
      set(value) {
        const changed = !!value !== native.get.call(this);
        let after = null;
        try { if (changed) after = before(this, value); } catch { after = null; }
        native.set.call(this, value);
        if (after) requestAnimationFrame(() => { try { after(); } catch { onError(this); } });
      },
    });
    document.querySelectorAll('.modal').forEach((modal) => {
      hook(modal, (m, value) => (value ? beforeClose(m) : beforeOpen(m)), dropGhost);
    });
    document.querySelectorAll('.toast').forEach((toast) => hook(toast, (t, value) => beforeToast(t, !value), () => {}));
  }

  // ── 7. Pages ──────────────────────────────────────────────────────────────
  // Hub, page and view, by the breadcrumb: hub → page and page → view are down,
  // the reverse up; two pages, or two views, on the same level go sideways in
  // their order on screen.

  let armed = false; // the router's next swap moves (never a first show)
  let lastPage; // { panel, view } shown last; panel null = hub
  let prepared = null; // taken before a view resets, used by the next capture
  let pageGhost = null;

  // 1 when b comes after a on screen, -1 before.
  function sideOf(a, b) {
    return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1;
  }

  // From a to b on one level (null is the level above): down into it, up out of it, or sideways.
  function levelMove(a, b) {
    if (!a) return { move: 'down', side: 1 };
    if (!b) return { move: 'up', side: 1 };
    return { move: 'sideways', side: sideOf(a, b) };
  }

  function pageMove(from, to) {
    // Setting's own page is the level above its other pages, as the hub is.
    const below = (panel) => (panel && soloPanel(routedSectionId(panel)) === panel ? null : panel);
    if (from.panel && !below(from.panel) && !to.panel) return { move: 'up', side: 1 }; // Setting to the hub
    if (from.panel !== to.panel) return levelMove(below(from.panel), below(to.panel));
    if (from.view === to.view) return null;
    return levelMove(from.view, to.view);
  }

  // Before the router swaps pages (or a view opens): what to move from.
  // view: the view button being opened (null for the page itself).
  function capturePage(panel, section, view = panel ? currentRouteView(panel) : null) {
    if (prepared) {
      const m = prepared;
      prepared = null;
      return m;
    }
    const go = armed;
    armed = false;
    const from = lastPage;
    lastPage = { panel, view: view || null };
    const m = go && from && section && ready && pageMove(from, lastPage);
    if (!m) return null;
    pageGhost?.wrap.remove();
    pageGhost = null;
    stopMoves(section);
    return { ...m, snap: snapshot(section) };
  }

  // A tile, sidebar link or breadcrumb: captured before the views reset.
  function prepareNavigation(panel, section) {
    armed = true;
    prepared = capturePage(panel, section, null);
  }

  // After the swap (router's showSectionPage, or a view's click).
  function playPage(panel, section, m) {
    if (!m) return;
    requestAnimationFrame(() => {
      try {
        const anim = moveOut(m.snap, m.move, m.side);
        moveIn(section, m.move, m.side);
        pageGhost = m.snap;
        whenDone(anim, () => { if (pageGhost === m.snap) pageGhost = null; });
      } catch {
        m.snap?.wrap.remove();
      }
    });
  }

  // ── 8. Feedback ───────────────────────────────────────────────────────────

  // Restarts a one-shot animation class on el and clears it when it ends.
  function playClass(el, name) {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
    el.addEventListener('animationend', () => el.classList.remove(name), { once: true });
  }

  // An emoji button bounces in a round glow while its action runs, then settles. Its bar or
  // table would clip that, so an emoji-only copy does it over the page: the button stays
  // put with its own emoji hidden.
  const iconFloats = new WeakMap();
  const FLOAT_STYLE = ['box-sizing', 'display', 'align-items', 'justify-content', 'padding',
    'font-family', 'font-size', 'font-weight', 'line-height', 'color', 'border-width', 'opacity'];

  // When each busy button started: a quick action still shows one whole bounce.
  const busySince = new WeakMap();
  const BOUNCE_MS = 1100;

  const isIconButton = (btn) => !/[a-z]/i.test(btn.textContent);

  function iconBusy(btn) {
    busySince.set(btn, performance.now());
    dropIconFloat(btn);
    const target = floatIcon(btn);
    target.classList.remove('icon-settle');
    target.classList.add('icon-busy');
  }

  // The settle keyframes run .4s; past this the copy goes even if no animation event
  // came (a copy that stopped rendering, a skipped event), so the real emoji can't
  // stay hidden.
  const SETTLE_FALLBACK_MS = 700;

  function iconSettle(btn) {
    const since = busySince.get(btn);
    const left = since + BOUNCE_MS - performance.now();
    // Gone with its form or page: nothing left to bounce.
    if (left > 0 && btn.checkVisibility()) {
      setTimeout(() => { if (busySince.get(btn) === since) iconSettle(btn); }, left);
      return;
    }
    busySince.delete(btn);
    const target = iconFloats.get(btn) || btn;
    target.classList.remove('icon-busy');
    playClass(target, 'icon-settle');
    if (target === btn) return;
    // Only this copy's own end: a late event or timer from an earlier press must not
    // drop the copy of a newer one still running.
    const drop = () => {
      if (iconFloats.get(btn) === target) dropIconFloat(btn);
    };
    // The settle's own end, not the busy pulse it replaces (cancelled at once).
    const onSettleEnd = (event) => {
      if (event.animationName === 'icon-busy-settle') drop();
    };
    target.addEventListener('animationend', onSettleEnd);
    target.addEventListener('animationcancel', onSettleEnd);
    setTimeout(drop, SETTLE_FALLBACK_MS);
  }

  // Every other emoji button bounces once when pressed. After its own handlers, which
  // may have started it already.
  document.addEventListener('click', (event) => {
    const btn = event.target.closest?.('button.btn');
    if (!btn || !isIconButton(btn)) return;
    setTimeout(() => {
      if (busySince.has(btn) || !btn.checkVisibility()) return;
      iconBusy(btn);
      iconSettle(btn);
    });
  }, true);

  // One above each layer the button is in.
  function layers(btn) {
    const above = [];
    for (let el = btn; el; el = el.parentElement) above.push((Number(getComputedStyle(el).zIndex) || 0) + 1);
    return above;
  }

  function floatIcon(btn) {
    const cs = getComputedStyle(btn);
    const copy = btn.cloneNode(true);
    copy.removeAttribute('id');
    copy.inert = true;
    copy.setAttribute('aria-hidden', 'true');
    FLOAT_STYLE.forEach((prop) => copy.style.setProperty(prop, cs.getPropertyValue(prop)));
    Object.assign(copy.style, {
      position: 'fixed', margin: '0', minWidth: '0', minHeight: '0', pointerEvents: 'none',
      // Over the page, or over the dialog the button is in.
      zIndex: String(Math.max(21, ...layers(btn))),
      background: 'none', borderColor: 'transparent', boxShadow: 'none',
      backdropFilter: 'none', webkitBackdropFilter: 'none',
    });
    document.body.appendChild(copy);
    // Not `color`: .btn fades that, leaving the button blank once the copy goes.
    btn.style.webkitTextFillColor = 'transparent';
    iconFloats.set(btn, copy);
    // On the button's middle wherever it scrolls to, as wide as tall.
    const follow = () => {
      if (iconFloats.get(btn) !== copy) return;
      const r = btn.getBoundingClientRect();
      const size = Math.max(r.width, r.height);
      if (size) {
        Object.assign(copy.style, {
          left: `${r.left + (r.width - size) / 2}px`, top: `${r.top + (r.height - size) / 2}px`,
          width: `${size}px`, height: `${size}px`,
        });
      }
      requestAnimationFrame(follow);
    };
    follow();
    return copy;
  }

  // Always gives the button its emoji back, copy or not, so the next press also
  // repairs one left hidden.
  function dropIconFloat(btn) {
    const copy = iconFloats.get(btn);
    if (copy) {
      copy.remove();
      iconFloats.delete(btn);
    }
    btn.style.removeProperty('-webkit-text-fill-color');
  }

  // Staggered fade/slide-in, the index-th block after the first.
  function enterPanel(panel, index) {
    // Arrived by a page move: the page sweeps in whole, its blocks already shown.
    if (loadMove) return;
    panel.style.setProperty('--enter-index', index);
    panel.classList.add('panel-enter');
  }

  // Confetti burst, like iMessage's celebration. Colours are the chart tokens.
  const CONFETTI_COLOURS = ['--chart-good', '--chart-blue', '--chart-purple', '--chart-warn', '--chart-cyan', '--chart-indigo', '--chart-bad'];
  const CONFETTI_COUNT = 160;
  const CONFETTI_MS = 3000;

  function confetti() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.querySelector('.confetti-canvas')?.remove();
    const canvas = document.createElement('canvas');
    canvas.className = 'confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    const colours = CONFETTI_COLOURS.map((name) => chartColor(name)).filter(Boolean);
    // Pieces start above the top edge and drift down, swaying and spinning.
    const pieces = Array.from({ length: CONFETTI_COUNT }, () => ({
      x: Math.random() * w,
      y: -20 - Math.random() * h * 0.5,
      vx: (Math.random() - 0.5) * 2,
      vy: 2 + Math.random() * 3,
      size: 6 + Math.random() * 6,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      sway: Math.random() * Math.PI * 2,
      colour: colours[Math.floor(Math.random() * colours.length)],
    }));
    const start = performance.now();
    function frame(now) {
      const t = now - start;
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = Math.min(1, (CONFETTI_MS - t) / 500); // fades over the last half second
      pieces.forEach((p) => {
        p.sway += 0.05;
        p.x += p.vx + Math.sin(p.sway);
        p.y += p.vy;
        p.angle += p.spin;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.colour;
        // cos(sway) flattens the piece, so it looks like it's flipping.
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, (p.size / 2) * Math.abs(Math.cos(p.sway)));
        ctx.restore();
      });
      if (t < CONFETTI_MS) requestAnimationFrame(frame);
      else canvas.remove();
    }
    requestAnimationFrame(frame);
  }

  // Tints a table row for a moment, so the eye finds it.
  function highlightRow(row) {
    if (row) playClass(row, 'row-highlight');
  }

  // ── 9. Heartbeat ──────────────────────────────────────────────────────────
  // While `connected()`, a red dot sweeps a heart monitor's trace along the breadcrumb's
  // own line, from where its text ends, over and over; the health icon beats with each pulse.

  // The trace is drawn once and only transforms run, so the page's own thread is free. The
  // screen is still redrawn at every step, which over hours drains a battery: untouched for
  // BEAT_REST_MS, it holds still until the next touch, key or scroll.

  const BEAT_MS = 1200; // from one pulse to the next: 50 a minute
  const BEAT_PX = 190; // about how far apart they are; a line holds whole beats
  const BEAT_GAP_PX = 30; // cleared ahead of the dot
  const BEAT_TRAIL_PX = 130; // behind the dot, where the trace is gone
  const BEAT_START_PX = 8; // after the breadcrumb's text, and before Setting's icon
  const BEAT_SHORTEST_PX = 60; // less room than this shows none
  const BEAT_MIDDLE_PX = 24; // .heartbeat's half height
  const BEAT_PLACE_MS = 500; // how often the breadcrumb is looked at
  const BEAT_REST_MS = 10 * 1000;
  // One pulse, P to T: px along the line, px above it.
  const PULSE = [[0, 0], [6, 2.5], [12, 0], [18, 0], [21, -3], [27, 14], [33, -7], [37, 0], [47, 0], [55, 4], [63, 0]];
  const PULSE_PX = 63;
  const PULSE_PEAK_PX = 27;

  // The trace's corners over a line `width` px long, each beat's pulse in its middle.
  function tracePoints(width, beats) {
    const beat = width / beats;
    // Squeezed into a short line: the peak is in the middle, and the longer side after it has to fit.
    const scale = Math.min(1, beat / (2 * (PULSE_PX - PULSE_PEAK_PX) + 4));
    const points = [[0, 0]];
    for (let i = 0; i < beats; i++) {
      const at = (i + .5) * beat - PULSE_PEAK_PX * scale;
      PULSE.forEach(([x, y]) => points.push([at + x * scale, y]));
    }
    return [...points, [width, 0]].map(([x, y]) => [x, BEAT_MIDDLE_PX - y]);
  }

  function drawTrace(canvas, points, width, colour) {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = BEAT_MIDDLE_PX * 2 * dpr;
    Object.assign(canvas.style, { width: `${width}px`, height: `${BEAT_MIDDLE_PX * 2}px` });
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((point) => ctx.lineTo(...point));
    ctx.stroke();
  }

  function heartbeat(connected) {
    const line = document.createElement('div');
    line.className = 'heartbeat';
    line.setAttribute('aria-hidden', 'true');
    let shown = ''; // what the running trace was made for
    let running = [];
    let usedAt = performance.now();
    let resting = false;

    // Where it goes: on the open form's breadcrumb, else the page's; null if none has room.
    function place() {
      const crumb = [...document.querySelectorAll('.page-crumb')].reverse().find((el) => el.checkVisibility());
      if (!crumb) return null;
      const box = crumb.getBoundingClientRect();
      const parts = [...crumb.children].filter((el) => el !== line && !el.matches('.page-crumb-setting')).map((el) => el.getBoundingClientRect()).filter((r) => r.width);
      if (!parts.length) return null;
      // A long breadcrumb wraps: its last line.
      const lowest = parts.reduce((a, b) => (b.top + b.height / 2 > a.bottom || (b.bottom > a.top && b.right > a.right) ? b : a));
      const left = Math.ceil(lowest.right - box.left + BEAT_START_PX);
      // Up to Setting's icon, when that is on the same line.
      const setting = crumb.querySelector('.page-crumb-setting')?.getBoundingClientRect();
      const end = setting && setting.top < lowest.bottom ? setting.left - box.left - BEAT_START_PX : box.width;
      const width = Math.floor(end) - left;
      return width >= BEAT_SHORTEST_PX
        ? { crumb, left, width, top: Math.round(lowest.top + lowest.height / 2 - box.top - BEAT_MIDDLE_PX) } : null;
    }

    function stop() {
      running.forEach((animation) => animation.cancel());
      running = [];
      line.remove();
      shown = '';
      resting = false;
    }

    function start({ crumb, left, width, top }, colour) {
      stop();
      const beats = Math.max(1, Math.round(width / BEAT_PX));
      const sweep = { duration: beats * BEAT_MS, iterations: Infinity };
      const points = tracePoints(width, beats);
      const trail = Math.min(width - BEAT_GAP_PX, BEAT_TRAIL_PX);
      Object.assign(line.style, { left: `${left}px`, top: `${top}px`, width: `${width}px` });
      line.replaceChildren();
      crumb.append(line);
      const slide = (el, from) => running.push(el.animate(
        [{ transform: `translateX(${from}px)` }, { transform: `translateX(${from + width}px)` }], sweep));
      // A fading window sweeps along with the dot at its right edge, the trace inside it held
      // still by the opposite move; a second one is a line ahead, for the trail left at the end.
      [-trail, width - trail].forEach((from) => {
        const lit = document.createElement('div');
        const trace = document.createElement('canvas');
        lit.className = 'heartbeat-lit';
        lit.style.width = `${trail}px`;
        drawTrace(trace, points, width, colour);
        lit.append(trace);
        line.append(lit);
        slide(lit, from);
        running.push(trace.animate(
          [{ transform: `translateX(${-from}px)` }, { transform: `translateX(${-from - width}px)` }], sweep));
      });
      const dot = document.createElement('div');
      dot.className = 'heartbeat-dot';
      line.append(dot);
      running.push(dot.animate(points.map(([x, y]) => ({ offset: x / width, transform: `translate(${x}px, ${y}px)` })), sweep));
      // Lub-dub, from each pulse's peak.
      const icon = crumb.querySelector('.page-crumb-icon img');
      if (icon) {
        running.push(icon.animate([
          { scale: 1, offset: 0 }, { scale: 1.25, offset: .08 }, { scale: 1, offset: .19 }, { scale: 1.15, offset: .27 }, { scale: 1, offset: .42 }, { scale: 1, offset: 1 },
        ], { duration: BEAT_MS, iterations: Infinity, delay: BEAT_MS / 2 }));
      }
    }

    function wake() {
      usedAt = performance.now();
      if (!resting) return;
      resting = false;
      running.forEach((animation) => animation.play());
    }

    function look() {
      if (document.hidden) return;
      const at = connected() ? place() : null;
      if (!at) {
        if (shown) stop();
        return;
      }
      const colour = getComputedStyle(html).getPropertyValue('--color-danger');
      const now = [at.left, at.top, at.width, colour, window.devicePixelRatio].join();
      if (now === shown && line.parentElement === at.crumb) {
        if (!resting && performance.now() - usedAt > BEAT_REST_MS) {
          resting = true;
          running.forEach((animation) => animation.pause());
        }
        return;
      }
      start(at, colour);
      shown = now;
      usedAt = performance.now();
    }
    ['pointerdown', 'keydown', 'scroll'].forEach((type) => addEventListener(type, wake, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', wake);
    look();
    setInterval(look, BEAT_PLACE_MS);
  }

  // ── Start ─────────────────────────────────────────────────────────────────

  installStyles();
  window.addEventListener('pagereveal', onPageReveal);
  // Also on a link's click: the next page may start before pagehide fires.
  window.addEventListener('pagehide', noteLeaving);
  // Leaving with a page transition: see-through before it's captured.
  window.addEventListener('pageswap', (event) => {
    if (event.viewTransition) html.dataset.moveOut = '';
  });
  // Back from the back/forward cache: no longer leaving.
  window.addEventListener('pageshow', () => delete html.dataset.moveOut);
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href]');
    if (link && link.origin === location.origin) noteLeaving();
  });

  window.Motion = Object.freeze({
    init,
    capturePage,
    prepareNavigation,
    playPage,
    enterPage,
    arm() { armed = true; },
    moveIn,
    isIconButton,
    iconBusy,
    iconSettle,
    enterPanel,
    confetti,
    highlightRow,
    heartbeat,
  });
})();
