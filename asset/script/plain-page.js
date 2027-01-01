// Paper, Privacy and Copyright: pages of their own, not built from app.html. Runs right after
// their <header>, so the account circle is there from the first paint, as the breadcrumb
// and the bottom bar in their markup are. Needs config.js and auth.js before it.

// A button that opens and closes something; Esc or a click elsewhere closes it.
function setupPopup(button, popup, isOpen, show) {
  const setOpen = (open) => {
    show(open);
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => setOpen(!isOpen()));
  document.addEventListener('click', (event) => {
    if (isOpen() && !popup.contains(event.target) && !button.contains(event.target)) setOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) setOpen(false);
  });
  return setOpen;
}

// The app's sign-in key and account menu (app.html), with the items that need no sheet loaded.
function buildAccount() {
  const actions = document.createElement('div');
  actions.className = 'header-actions';
  actions.innerHTML = `
    <button type="button" id="signin-btn" class="btn" title="Sign in" aria-label="Sign in">🔑</button>
    <div id="account-menu" class="account-menu" hidden>
      <button type="button" id="account-menu-btn" class="account-avatar-btn" aria-haspopup="true" aria-expanded="false" aria-label="Account menu">
        <img id="account-avatar-img" class="account-avatar" alt="" hidden>
        <span id="account-avatar-fallback" class="account-avatar account-avatar-fallback"></span>
      </button>
      <div id="account-menu-dropdown" class="account-menu-dropdown" hidden>
        <div class="account-menu-info">
          <div id="account-menu-name" class="account-menu-name"></div>
          <div id="account-menu-email" class="account-menu-email"></div>
        </div>
        <button type="button" id="open-sheet-btn" class="account-menu-item">Open in Google Sheets</button>
        <button type="button" id="signout-btn" class="account-menu-item account-menu-item-divider">Sign out</button>
      </div>
    </div>`;
  document.querySelector('header').append(actions);
}

// The picture and name, once Google answers; until then the email's initial.
async function showAccountDetails() {
  const email = localStorage.getItem(ACCOUNT_HINT_STORAGE_KEY) || '';
  const fallback = document.getElementById('account-avatar-fallback');
  fallback.textContent = (email || '?').charAt(0).toUpperCase();
  document.getElementById('account-menu-email').textContent = email;
  const info = await fetchUserInfo().catch(() => null);
  if (!info || !isSignedIn()) return;
  document.getElementById('account-menu-name').textContent = info.name || '';
  document.getElementById('account-menu-email').textContent = info.email || '';
  fallback.textContent = (info.name || info.email || '?').charAt(0).toUpperCase();
  if (!info.picture) return;
  const img = document.getElementById('account-avatar-img');
  img.src = info.picture;
  img.hidden = false;
  fallback.hidden = true;
}

// Signed in here means signed in in the app: both read the same stored token.
function showAccount() {
  accessToken = loadStoredToken()?.token || null;
  document.getElementById('signin-btn').hidden = isSignedIn();
  document.getElementById('account-menu').hidden = !isSignedIn();
  if (!isSignedIn()) return;
  showAccountDetails();
  // signOut withdraws the token through Google's own script.
  if (!document.querySelector('script[src^="https://accounts.google.com/gsi/client"]')) {
    document.head.append(Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true }));
  }
}

function initPlainPage() {
  buildAccount();
  authChangeHandler = showAccount; // signOut reports here
  showAccount();
  window.addEventListener('storage', (event) => { if (event.key === TOKEN_STORAGE_KEY) showAccount(); });

  // In this window, by way of the app's root, which brings the reader back here.
  document.getElementById('signin-btn').addEventListener('click', () => {
    if (!redirectForToken({ silent: false })) location.href = APP_ROOT_URL;
  });

  const dropdown = document.getElementById('account-menu-dropdown');
  const openSheet = document.getElementById('open-sheet-btn');
  const setMenuOpen = setupPopup(document.getElementById('account-menu-btn'), dropdown, () => !dropdown.hidden, (open) => {
    openSheet.hidden = !getActiveSpreadsheetId();
    dropdown.hidden = !open;
  });
  openSheet.addEventListener('click', () => {
    setMenuOpen(false);
    window.open(`https://docs.google.com/spreadsheets/d/${getActiveSpreadsheetId()}/edit`, '_blank');
  });
  document.getElementById('signout-btn').addEventListener('click', () => {
    setMenuOpen(false);
    signOut();
    // Framed in the app: the app behind is still signed in until it loads again.
    if (window.frameElement) window.top.location.reload();
  });

  Motion.heartbeat(() => isSignedIn() && navigator.onLine);
}

initPlainPage();
