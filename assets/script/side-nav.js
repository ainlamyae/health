// The logo row's toggle, remembered in this browser (theme-boot.js reads it too).
const SIDE_NAV_KEY = 'health_side_nav';
// The width from which there is a sidebar (styles.css).
const SIDE_NAV_WIDE_QUERY = '(min-width: 1180px)';

function setSideNavOpen(open) {
  const toggle = document.getElementById('side-nav-toggle');
  if (open) delete document.documentElement.dataset.sideNav;
  else document.documentElement.dataset.sideNav = 'closed';
  const label = open ? 'Hide sidebar' : 'Show sidebar';
  toggle.title = label;
  toggle.setAttribute('aria-label', label);
  toggle.setAttribute('aria-expanded', String(open));
  try {
    if (open) localStorage.removeItem(SIDE_NAV_KEY);
    else localStorage.setItem(SIDE_NAV_KEY, 'closed');
  } catch (e) {}
}

function initSideNavToggle() {
  const toggle = document.getElementById('side-nav-toggle');
  if (!toggle) return;
  setSideNavOpen(document.documentElement.dataset.sideNav !== 'closed');
  toggle.addEventListener('click', () => {
    setSideNavOpen(document.documentElement.dataset.sideNav === 'closed');
  });
  // Ctrl+. (⌘. on a Mac).
  document.addEventListener('keydown', (event) => {
    if (event.key !== '.' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    if (!window.matchMedia(SIDE_NAV_WIDE_QUERY).matches) return;
    event.preventDefault();
    toggle.click();
  });
}

// The app icon leading a breadcrumb: with a sidebar (wide screens) it opens or closes it;
// without one it is a link to the main page, which `goHome` may handle in place.
function setupCrumbIcon(link, goHome = null) {
  const wide = window.matchMedia(SIDE_NAV_WIDE_QUERY);
  const label = () => {
    link.title = wide.matches ? 'Show or hide the sidebar' : 'Health';
    link.setAttribute('aria-label', link.title);
  };
  label();
  wide.addEventListener('change', label);
  link.addEventListener('click', (event) => {
    if (!wide.matches) {
      goHome?.(event);
      return;
    }
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    document.getElementById('side-nav-toggle').click();
  });
}
