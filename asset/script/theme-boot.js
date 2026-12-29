// Before first paint, on every page, the paper's too: light or dark, as picked on Display
// (display.js) or else as the system has it, and the saved sidebar state.
// A file, not inline, so the Content-Security-Policy can refuse inline scripts.
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
// 'light' or 'dark' from the device's copy of DISPLAY_JSON; 'system' for anything else.
function pickedTheme(text) {
    try {
        const { theme } = JSON.parse(text ?? localStorage.getItem('health_display')) ?? {};
        return ['light', 'dark'].includes(theme) ? theme : 'system';
    } catch (e) {
        return 'system';
    }
}
function applyTheme(text) {
    const theme = pickedTheme(text);
    if (theme === 'dark' || (theme === 'system' && systemDark.matches)) document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
}
applyTheme();
systemDark.addEventListener('change', () => applyTheme());
try {
    if (localStorage.getItem('health_side_nav') === 'closed') {
        document.documentElement.dataset.sideNav = 'closed';
    }
} catch (e) {}
