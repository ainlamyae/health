// Every page of the app: its address, name, emoji, colour and place. The one list the
// tiles, sidebar and bottom bar (page-nav.js) are built from, and from which
// `node script/page.cjs` writes the page folders, 404.html and app.html's names.
//
//   route     its folder, and its data-route in app.html
//   name      its step in the breadcrumb and the browser tab
//   icon      its tile's emoji
//   tint      its tile's colour (.page-tile[data-kind], style.css); without one, gray
//   children  the pages its own buttons open, one folder deeper; an `icon` for Insight's tiles
//
// An entry with an `href` is a shortcut to a page listed elsewhere, or to one that isn't
// built from app.html (paper/): it gets no folder. `button` is the header button it clicks
// when that is on the page, `tile: false` keeps it to the bottom bar and the sidebar.
// The order here is the order on the screen, until the user picks their own (display.js).
const APP_SECTIONS = {
  health: {
    path: '',
    name: 'Health',
    pages: [
      { route: 'paper', name: 'Paper', icon: '📄', tint: 'chart', href: () => 'paper/' },
      { route: 'chart', name: 'Chart', icon: '📈', tint: 'chart' },
      { route: 'micronutrient', name: 'Micronutrient', icon: '🧬', tint: 'chart' },
      {
        route: 'insight', name: 'Insight', icon: '🤖', tint: 'ai',
        children: [
          { route: 'plan', name: 'Plan', icon: '🎛️' },
          { route: 'wellness', name: 'Wellness', icon: '🧘' },
          { route: 'food', name: 'Food', icon: '🥗' },
          { route: 'micronutrient', name: 'Micronutrient', icon: '🧬' },
          { route: 'activity', name: 'Activity', icon: '💪' },
          { route: 'pattern', name: 'Pattern', icon: '📈' },
        ],
      },
      {
        route: 'activity', name: 'Activity', icon: '💪',
        children: [{ route: 'add', name: 'Add' }],
      },
      { route: 'pantry', name: 'Pantry', icon: '🧺', children: [{ route: 'add', name: 'Add' }] },
      { route: 'meal', name: 'Meal', icon: '🥗', children: [{ route: 'add', name: 'Add' }] },
      { route: 'log', name: 'Log', icon: '📅', children: [{ route: 'add', name: 'Add' }] },
      { route: 'settings', name: 'Setting', icon: '⚙️', tint: 'form', href: () => 'setting/' },
      { route: 'today', name: 'Today', icon: '📍', href: () => `log/${isoFromDate(new Date())}/`, button: 'today-physique-btn', tile: false },
    ],
  },
  // Its own page is a block too (data-solo in app.html), so it has children of its own.
  setting: {
    path: 'setting/',
    name: 'Setting',
    route: 'settings',
    children: [{ route: 'add', name: 'Add' }],
    pages: [
      // Plan in the code and the sheet (health-plan*.js, TUNE_JSON), its name before.
      { route: 'plan', name: 'Plan', icon: '🎛️', tint: 'form' },
      { route: 'dri', name: 'Dietary Reference Intakes', icon: '🎯', tint: 'form' },
      { route: 'activity', name: 'Activity', icon: '💪', children: [{ route: 'add', name: 'Add' }] },
      { route: 'display', name: 'Display', icon: '🖥️', tint: 'form' },
      { route: 'ai', name: 'AI', icon: '🤖', tint: 'ai' },
    ],
  },
};

if (typeof module !== 'undefined') module.exports = { APP_SECTIONS };
