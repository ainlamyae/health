// app.html's start-up, before first paint (after theme-boot.js).

// Always start at the top: panels re-render fresh on every load.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

// The hub/page layout before first paint; page-nav.js and router.js fill in the rest.
document.documentElement.classList.add('section-pages');
document.documentElement.dataset.page = window.healthSectionPage.route.length ? 'block' : 'hub';

// No service worker any more: remove one a browser still has, with its cache,
// and reload once so the page comes straight from the server (sw.js does the same).
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(async (registrations) => {
        if (!registrations.length) return;
        await Promise.all(registrations.map((reg) => reg.unregister()));
        if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((key) => caches.delete(key)));
        }
        window.location.reload();
    }).catch(() => {});
}
