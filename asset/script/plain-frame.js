// Paper, Privacy and Copyright opened from inside the app. They are pages of their own
// (plain-page.js), and Paper's calculators reuse the app's ids, so each is shown in a frame over
// the app, at its own address: the app stays loaded, and the gym music and rest timer go on.
// Opened directly, reloaded or signed out, they load as ordinary pages.

const PLAIN_PAGES = ['paper', 'privacy', 'copyright'];

let plainFrame = null;
let plainUnder = null; // the address the frame was opened over; null when Forward opened it
let plainUnderTitle = '';

function isPlainAddress(href) {
  return href.startsWith(routerRoot) && PLAIN_PAGES.includes(href.slice(routerRoot.length).split(/[/?#]/)[0]);
}

// The bottom bar on screen: the frame's while it has one.
function shownActionBar() {
  return plainFrame?.contentDocument?.querySelector('.action-bar') ?? document.querySelector('.action-bar');
}

function openPlainPage(href, { push = true } = {}) {
  if (!plainFrame) {
    plainUnder = push ? location.href : null;
    plainUnderTitle = document.title;
  }
  if (push) pushPageEntry(href);
  // A new frame each time: a move inside one would be a step in the browser's history. The last
  // one stays on screen until this one has loaded.
  plainFrame = document.createElement('iframe');
  plainFrame.className = 'plain-frame';
  plainFrame.addEventListener('load', onPlainPageLoad);
  plainFrame.src = href;
  document.body.append(plainFrame);
}

function onPlainPageLoad({ target }) {
  if (target !== plainFrame) return; // left or passed by meanwhile
  const page = plainFrame.contentDocument;
  if (!page?.querySelector('.action-bar')) {
    closePlainFrame();
    history.back();
    showToast("Couldn't open the page; check your connection", true);
    return;
  }
  // The app waits behind it, out of sight and of the Tab key's reach.
  document.documentElement.dataset.plainPage = '';
  document.title = plainFrame.title = page.title;
  page.addEventListener('click', followPlainPageLink);
  page.addEventListener('keydown', printPlainPage);
  plainFrame.contentWindow.focus();
  takePlainButtons(shownActionBar());
  document.querySelectorAll('.plain-frame').forEach((frame) => { if (frame !== plainFrame) frame.remove(); });
}

// Its links move the app, not the frame.
function followPlainPageLink(event) {
  const link = event.target.closest?.('a[href]');
  if (event.defaultPrevented || !link || link.target || !isPlainClick(event) || !link.href.startsWith(routerRoot)) return;
  event.preventDefault();
  const page = plainFrame.contentWindow.location;
  if (link.hash && link.href.split('#')[0] === page.href.split('#')[0]) {
    page.replace(link.href); // whole: a bare #hash would be read against the app's address
    history.replaceState(history.state, '', link.href);
  } else if (isPlainAddress(link.href)) {
    if (link.href !== page.href) openPlainPage(link.href);
  } else {
    leavePlainPage(link.href);
  }
}

// Ctrl+P would print the app behind it.
function printPlainPage(event) {
  if (event.key.toLowerCase() !== 'p' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
  event.preventDefault();
  plainFrame.contentWindow.print();
}

// The music and rest buttons move to `bar` before the frame they are in goes.
function takePlainButtons(bar) {
  const close = bar?.querySelector(':scope > .modal-close');
  document.querySelectorAll('.plain-frame').forEach((frame) => {
    const buttons = frame.contentDocument?.querySelectorAll('.gym-music, .rest-timer') ?? [];
    if (frame.contentDocument === bar?.ownerDocument) return;
    if (close) close.before(...buttons);
    else bar?.append(...buttons);
  });
  placeMusicButton();
}

function closePlainFrame() {
  plainFrame = null;
  takePlainButtons(document.querySelector('.action-bar'));
  document.querySelectorAll('.plain-frame').forEach((frame) => frame.remove());
  delete document.documentElement.dataset.plainPage;
  document.title = plainUnderTitle;
}

function leavePlainPage(href) {
  const sectionId = sectionOfAddress(href);
  if (!sectionId || !canSwitchSection()) {
    location.href = href;
    return;
  }
  closePlainFrame();
  pushPageEntry(href);
  enterSection(sectionId);
}

// Back or Forward to or from one of these pages; false when the router has the rest to do.
function plainPagePopped() {
  if (isPlainAddress(location.href)) {
    if (canSwitchSection()) openPlainPage(location.href, { push: false });
    else location.reload();
    return true;
  }
  if (!plainFrame) return false;
  closePlainFrame();
  // Nothing moved under it: the page, its scroll and any open form are as they were.
  return location.href === plainUnder;
}
