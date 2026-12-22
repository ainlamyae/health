/* Drives the app in headless Chrome as a new user would, against tests/fake-google.js,
   so no Google account or sheet is touched.

     node tests/app.mjs             every group, side by side
     node tests/app.mjs newuser     only the groups named

   Needs Node.js 22+, Chrome or Edge, and Internet for
   Chart.js. CHROME: the browser's path; SHOTS: a folder to keep pictures in. */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FAKE = readFileSync(join(ROOT, 'tests/fake-google.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Static files, with 404.html for the rest, as GitHub Pages answers.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif' };
const serveFile = (req, res) => {
  let file = join(ROOT, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (file.endsWith(sep)) file += 'index.html';
  const found = file.startsWith(ROOT) && existsSync(file) && statSync(file).isFile();
  res.writeHead(found ? 200 : 404, { 'Content-Type': found ? TYPES[extname(file)] || 'text/plain' : 'text/html' });
  res.end(readFileSync(found ? file : join(ROOT, '404.html')));
};
const server = createServer(serveFile);
await new Promise((r) => { server.listen(0, 'localhost', r); });
const SITE = `http://localhost:${server.address().port}/`;
const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
const profile = mkdtempSync(join(tmpdir(), 'health-test-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1400,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const endpoint = await new Promise((resolve) => {
  let log = '';
  chrome.stderr.on('data', (d) => { const m = (log += d).match(/listening on (ws:\S+)/); if (m) resolve(m[1]); });
});
const ws = new WebSocket(endpoint);
await new Promise((r) => { ws.onopen = r; });
let lastId = 0;
const waiting = new Map();
const listeners = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id); } else listeners.get(m.sessionId)?.(m);
};
const command = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++lastId;
  waiting.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});

let passed = 0;
let failed = 0;
async function tab(group) {
  const { browserContextId } = await command('Target.createBrowserContext');
  const { targetId } = await command('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
  const cdp = (method, params) => command(method, params, sessionId);
  const errors = [];
  listeners.set(sessionId, (m) => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/ERR_BLOCKED_BY_CLIENT/.test(m.params.entry.text)) errors.push(`${m.params.entry.text} ${m.params.entry.url || ''}`);
    if (m.method === 'Page.javascriptDialogOpening') { errors.push(`dialog: ${m.params.message}`); cdp('Page.handleJavaScriptDialog', { accept: true }); }
  });
  await Promise.all(['Page', 'Runtime', 'Log', 'Network'].map((d) => cdp(`${d}.enable`)));
  await cdp('Network.setBlockedURLs', { urls: ['*accounts.google.com*', '*apis.google.com*'] });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: FAKE });
  const t = {
    cdp, errors,
    check(name, ok) { if (ok) passed++; else failed++; console.log(`${ok ? '  ok  ' : '  FAIL'} ${group}: ${name}`); },
    async eval(expression) {
      const r = await cdp('Runtime.evaluate', { expression: `(() => { const $ = (s) => document.querySelector(s); const shown = (s) => !!$(s)?.checkVisibility(); return (${expression}); })()`, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(`${expression}: ${r.exceptionDetails.exception?.description}`);
      return r.result.value;
    },
    async until(expression, ms = 15000) {
      for (const end = Date.now() + ms; ; await sleep(80)) {
        if (errors.some((e) => /^(Section page|The calculators) failed/.test(e))) throw new Error(errors.join('\n'));
        try { if (await t.eval(expression)) return; } catch (e) { if (Date.now() > end) throw e; }
        if (Date.now() > end) throw new Error(`timed out: ${expression}\n${errors.join('\n')}`);
      }
    },
    async open(path) {
      await cdp('Page.navigate', { url: SITE + path });
      await t.until(`location.href.startsWith(${JSON.stringify(SITE + path.split(/[?#]/)[0])}) && document.readyState === 'complete' && !!$('#dashboard') && !('routing' in document.documentElement.dataset) && typeof tokenClient !== 'undefined' && !!tokenClient`);
    },
    loaded: () => t.until('dashboardDataLoaded'),
    click: (s) => t.eval(`($(${JSON.stringify(s)}).click(), true)`),
    set: (s, v) => t.eval(`(() => { const e = $(${JSON.stringify(s)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`),
    async newUser() {
      await t.open('');
      await t.click('#signin-btn');
      await t.until(`shown('#create-sheet-btn')`);
      await t.click('#create-sheet-btn');
      await t.until(`!shown('#file-gate') && dashboardDataLoaded`);
    },
    async phone() { await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); },
    async shot(name) {
      if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, `${name}.png`), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
    },
  };
  return t;
}

const PAGES = ['', 'physique/', 'physique/log/', 'physique/micronutrients/', 'nutrition/', 'nutrition/add/', 'nutrition/onion/', 'activity/', 'activity/add/', 'activity/workouts/', 'activity/workouts/leg-day/',
  'chart/', 'insight/', 'insight/plan/', 'insight/food/', 'insight/wellness/', 'insight/micronutrient/', 'insight/activity/', 'insight/protein/', 'insight/pattern/', 'tune/', 'setting/', 'setting/ai/', 'setting/height_cm/'];
const sheet = (tab) => `JSON.parse(localStorage.__fake_sheet).sheets.find((s) => s.title === '${tab}').rows`;

const GROUPS = {
  async signedout(t) {
    await t.open('');
    const sizes = [];
    for (let i = 0; i < 12; i++) { sizes.push(await t.eval(`$('#signin-btn').getBoundingClientRect().width`)); await sleep(100); }
    t.check('signed out, the key zooms in and out', Math.max(...sizes) > 1.4 * Math.min(...sizes));
    const paperGlow = `getComputedStyle($('.page-tile[data-quick="paper"] .page-tile-icon')).animationName`;
    t.check('and Paper glows with it', await t.eval(paperGlow) === 'paper-glow');
    t.check('a tile leads to every page and the paper', await t.eval(`[...document.querySelectorAll('.page-tile-title')].filter((e) => e.checkVisibility()).map((e) => e.textContent).join()`) === 'Paper,Chart,Micronutrients,Insight,Activity,Physique,Nutrition,Tune,Workouts,Today,Settings');
    t.check('the footer links reach real pages', await t.eval(`Promise.all([...document.querySelectorAll('.site-footer a[href$="/"]')].map((e) => fetch(e.href))).then((r) => r.length >= 2 && r.every((x) => x.ok))`));
    t.check('the footer reads name, version, then links', await t.eval(`/^© \\d{4} ALI — Health v[\\d.]+ — Paper — Privacy$/.test($('.site-footer').innerText.replace(/\\s+/g, ' ').trim())`));
    t.check('the footer shows the version', await t.eval(`/^v\\d+\\.\\d+\\.\\d+$/.test($('#footer-version').textContent)`));
    t.check('nothing of Finance or Track is left', await t.eval(`!/finance|transaction|leetcode|ledger/i.test(document.body.innerText)`));
    await t.shot('signedout');
    t.check('Settings is green, as Tune', await t.eval(`getComputedStyle($('.page-tile[data-quick="settings"]')).getPropertyValue('--tile-tint') === '#34c759' && getComputedStyle($('.page-tile[data-route="tune"]')).getPropertyValue('--tile-tint') === '#34c759'`));
    t.check('Settings opens from its tile and the sidebar', await t.eval(`['.page-tile', '#side-nav a'].every((q) => new URL($(q + '[data-quick="settings"]').href).pathname === '/setting/')`));
    await t.click('.page-tile[data-route="physique"]');
    t.check('a tile opens its page in place', await t.eval(`location.pathname === '/physique/' && shown('#physique-table') && document.title === 'Physique — Health'`));
    await t.eval('(history.back(), true)');
    await t.until(`location.pathname === '/' && shown('.page-tile')`);
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async newuser(t) {
    await t.newUser();
    t.check('signed in, the key is gone, and Paper is still', await t.eval(`!shown('#signin-btn') && getComputedStyle($('.page-tile[data-quick="paper"] .page-tile-icon')).animationName === 'none'`));
    t.check('one click makes the four tabs with starter rows', await t.eval(`JSON.parse(localStorage.__fake_sheet).sheets.map((s) => s.title).join() === 'Physique,Nutrition,Activity,Setting' && ${sheet('Nutrition')}.length > 80 && ${sheet('Activity')}.length > 30`));
    t.check('its keys are its own, apart from the ledger', await t.eval(`Object.keys(localStorage).every((k) => !k.startsWith('ledger'))`));
    await t.open('nutrition/'); await t.loaded();
    t.check('Nutrition lists the starter foods', await t.eval(`$('#nutrition-table').innerText.includes('Soya Chunk')`));
    await t.open('activity/'); await t.loaded();
    t.check('Activity lists the starter exercises', await t.eval(`document.querySelector('#health .panel.page-active').innerText.includes('Leg Press')`));
    for (const [key, value] of [['height_cm', '175'], ['birth_date', '1990-05-01'], ['sex', 'male'], ['body_mass_healthy_kg', '72']]) {
      await t.open(`setting/${key}/`); await t.loaded();
      await t.until(`shown('#setting-value')`);
      await t.set('#setting-value', value);
      await t.click('#setting-form button[type="submit"]');
      await t.until(`${sheet('Setting')}.some((r) => r[0] === '${key.toUpperCase()}' && String(r[1]) === '${value}')`);
    }
    t.check('the profile is saved to the sheet', true);
    await t.open('physique/log/'); await t.loaded();
    await t.until(`shown('#physique-form')`);
    await t.set('#physique-body-mass', '82.4');
    await t.set('#physique-bedtime', '23:00');
    await t.set('#physique-wake-time', '07:00');
    await t.set('#physique-consumption', '100g Chicken Breast\n50g Almond');
    await t.set('#physique-workout', '30x Leg Press');
    await t.click('#physique-calc-btn');
    await t.until(`!$('#physique-calc-btn').disabled && Number($('#physique-calories-in').value) > 0`);
    t.check('foods from the sheet are priced with no AI key', await t.eval(`Math.abs(Number($('#physique-calories-in').value) - (120 + 571 / 2)) < 2`));
    const gaps = `$('#physique-micro-gaps').innerText`;
    t.check('its Micronutrient Gaps follow the Summary', await t.eval(`$('#physique-derived').nextElementSibling.contains($('#physique-micro-gaps')) && shown('#physique-micro-gaps') && ${gaps}.includes('Calcium')`));
    await t.shot('log');
    await t.eval(`($('#physique-micro-gaps').scrollIntoView({ block: 'center' }), true)`); await sleep(300);
    await t.shot('log-gaps');
    await t.click('#physique-form button[type="submit"]');
    await t.until(`${sheet('Physique')}.length > 1`);
    const row = await t.eval(`${sheet('Physique')}[1]`);
    t.check('a day is logged to the sheet, with its sleep and BMR', row[1] === 82.4 && Number(row[5]) === 8 && /BMR_mif/.test(row[2]));
    await t.open(''); await t.loaded();
    t.check('the home page shows it', await t.eval(`$('#today-status-m-value').textContent.includes('82.4') && $('#today-status-bmr-value')?.textContent !== '—'`));
    await t.shot('home');
    const homeGaps = await t.eval(`$('#today-micro-gaps').innerText`);
    await t.eval(`(location.href = '/physique/' + isoFromDate(new Date()) + '/', true)`); await sleep(500); await t.loaded();
    await t.until(`shown('#physique-form')`);
    t.check('a saved day shows its own gaps, the same as home when it is the only day', await t.eval(gaps) === homeGaps);
    await t.open('insight/food/'); await t.loaded();
    const foodText = await t.eval(`(renderFoodInsightPreview([{ name: 'Milk', group: 'Dairy', calories: 16470, protein: 1234.5, amountLabel: formatAggregatedAmount(27000, 0) }], '2026-01-01', '2026-01-31'), $('#insight-food-body').innerText)`);
    t.check('Food insight separates thousands', ['27,000g', '16,470 kcal', '1,234.5'].every((text) => foodText.includes(text)) && !/\d{4}/.test(foodText) || console.log(foodText));
    await t.shot('insight-food');
    await t.open('insight/plan/'); await t.loaded();
    await t.shot('insight');
    const errors = t.errors.filter((e) => !/404/.test(e)); // a row's address arrives through 404.html
    t.check('no script errors', !errors.length || console.log(errors));
  },
  async pages(t) {
    await t.newUser();
    for (const path of PAGES) {
      t.errors.length = 0;
      await t.open(path); await t.loaded(); await sleep(250);
      const wide = await t.eval(`document.documentElement.scrollWidth <= innerWidth + 1`);
      // The browser reports the 404 that brings a row's address here; that one is expected.
      const errors = t.errors.filter((e) => !(/404/.test(e) && e.includes(SITE + path)));
      const ok = wide && !errors.length && await t.eval(`location.pathname === '/${path}' && !$('#dashboard-error')`);
      if (!ok) console.log(path, await t.eval(`location.pathname + ' ' + ($('#dashboard-error')?.textContent || '')`), 'fits:', wide, errors);
      t.check(`/${path} opens`, ok);
      if (['tune/', 'chart/', 'nutrition/'].includes(path)) await t.shot(path.replace(/\W/g, ''));
    }
  },
  async phone(t) {
    await t.phone();
    await t.newUser();
    await sleep(500);
    for (const path of ['', 'physique/', 'nutrition/', 'activity/workouts/', 'chart/', 'tune/', 'insight/']) {
      await t.open(path); await t.loaded(); await sleep(250);
      t.check(`/${path} fits a phone`, await t.eval(`document.documentElement.scrollWidth <= innerWidth + 1`));
      await t.shot(`phone-${path.replace(/\W/g, '') || 'home'}`);
    }
    await t.open(''); await t.loaded(); await sleep(250);
    t.check('the footer is wholly on a phone screen', await t.eval(`(() => { const r = $('.site-footer').getBoundingClientRect(); return shown('.site-footer') && r.bottom <= innerHeight + .5 && [...$('.site-footer').querySelectorAll('a')].every((a) => { const b = a.getBoundingClientRect(); return b.top >= r.top - .5 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth; }); })()`));
    t.check('the icons are four a row, their names whole', await t.eval(`(() => { const tiles = [...document.querySelectorAll('.icon-tile')]; tiles[0].scrollIntoView({ block: 'center' }); const top = tiles[0].getBoundingClientRect().top; return tiles.filter((e) => Math.abs(e.getBoundingClientRect().top - top) < 1).length === 4 && tiles.every((e) => { const n = e.querySelector('.page-tile-title'); return n.offsetWidth <= e.clientWidth + 1 && n.offsetHeight < 24; }); })()`));
    await t.shot('phone-icons');
    await t.eval(`(document.documentElement.dataset.theme = 'dark', true)`); await sleep(300);
    await t.shot('phone-icons-dark');
    await t.open('tune/'); await t.loaded();
    await t.click('#health > .page-crumb .page-crumb-icon');
    t.check('the breadcrumb icon goes to the main page', await t.eval(`location.pathname === '/' && shown('.page-tile')`));
    t.check('no section bar on a phone', await t.eval(`!shown('#main-nav')`));
  },
  async paper(t) {
    await t.cdp('Page.navigate', { url: `${SITE}paper/` });
    await t.until(`document.querySelectorAll('.toc a').length > 20 && Number($('#formula-ein')?.value) > 1000`);
    t.check('its contents fill the app sidebar', await t.eval(`shown('#side-nav') && $('.toc a').classList.contains('side-nav-page') && getComputedStyle($('#side-nav')).position === 'fixed'`));
    t.check('one appendix, part of the page', await t.eval(`document.querySelectorAll('.appendix-heading').length === 1 && !$('iframe') && !!$('#sheet-root #formula-ein')`));
    await t.shot('paper');
    const before = await t.eval(`Number($('#formula-ein').value)`);
    await t.click('input[name="formula-solve-for"][value="EIN"]');
    await t.set('#formula-weekly-loss', '0.1');
    t.check('the plan recalculates: a slower loss, more to eat', await t.eval(`Number($('#formula-ein').value) > ${before}`));
    await t.until(`Number($('#physique-calories-in').value) > 500 && !$('#physique-activity-breakdown').hidden`);
    t.check('the day adds up its foods and exercises', true);
    t.check('nothing goes to Google or into the browser', await t.eval(`!window.__requests.length && !Object.keys(localStorage).length`));
    for (const [selector, name] of [['.appendix-heading', 'plan'], ['#physique-form', 'day'], ['#fig_casebodymass', 'case'], ['#fig_casemacronutrients', 'case-macros']]) {
      await t.eval(`($('${selector}').scrollIntoView(), true)`);
      await sleep(400);
      await t.shot(`paper-${name}`);
    }
    await t.eval(`(document.documentElement.dataset.theme = 'dark', document.querySelector('.mtc-figure').scrollIntoView(), true)`);
    await sleep(300);
    await t.shot('paper-dark');
    await t.phone();
    await t.eval(`(scrollTo(0, 0), $('#contents-btn').click(), true)`);
    await sleep(300);
    t.check('a phone opens the contents in the page, and fits', await t.eval(`shown('.toc a') && document.documentElement.scrollWidth <= innerWidth + 1`));
    await t.shot('paper-phone');
    await t.cdp('Page.navigate', { url: `${SITE}gym/?group=leg-day` });
    await t.until(`location.pathname === '/paper/gym/' && location.search === '?group=leg-day' && document.querySelectorAll('.instruction-activities li').length === 6`);
    t.check('the old Gym address still opens', true);
    await t.shot('gym-phone');
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async crumb(t) {
    await t.newUser();
    t.check('Progress follows Micronutrient Gaps', await t.eval(`$('.micro-gaps-card').nextElementSibling.id === 'body-mass-progress-meter' && shown('#body-mass-progress-meter')`));
    t.check('the app icon leads the breadcrumb', await t.eval(`$('#health > .page-crumb').firstElementChild.matches('.page-crumb-icon') && $('.page-crumb-icon img').naturalWidth > 0`));
    const open = `$('.side-nav').getBoundingClientRect().right > 0 && getComputedStyle($('.side-nav')).visibility === 'visible'`;
    await t.click('#side-nav-toggle'); await sleep(400);
    t.check('the sidebar is closed', !await t.eval(open));
    await t.click('#health > .page-crumb .page-crumb-icon'); await sleep(400);
    t.check('the breadcrumb icon opens it on a wide screen', await t.eval(`${open} && location.pathname === '/'`));
    await t.open('physique/log/'); await t.loaded();
    t.check('a form page has the icon too', await t.eval(`shown('#form-crumb .page-crumb-icon')`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  // The ledger was served on this address before: its files, still in the browser under the
  // same names, must not run here.
  async stale(t) {
    const names = ['script/section-page.js', 'script/app.js', 'script/theme-boot.js', 'style/styles.css'];
    let old = true;
    const mixed = createServer((req, res) => {
      if (old) { res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'max-age=9999' }); res.end(req.url === '/before/' ? names.map((n) => `<script src="/assets/${n}"></script>`).join('') : 'window.STALE = true;'); return; }
      serveFile(req, res);
    });
    await new Promise((r) => { mixed.listen(0, 'localhost', r); });
    const site = `http://localhost:${mixed.address().port}/`;
    await t.cdp('Page.navigate', { url: `${site}before/` });
    await t.until('window.STALE === true');
    old = false;
    t.errors.length = 0;
    await t.cdp('Page.navigate', { url: site });
    await t.until(`shown('#signin-btn') && typeof loadDashboard === 'function'`);
    t.check("another project's cached files are never used", await t.eval('window.STALE === undefined') && (!t.errors.length || console.log(t.errors)));
    mixed.close();
  },
  async heatmap(t) {
    await t.newUser();
    await t.eval(`(() => { const book = JSON.parse(localStorage.__fake_sheet); const row = (i) => { const d = new Date(); d.setDate(d.getDate() - i); return [isoFromDate(d), 82 - i / 100, '', '23:00', '07:00', 8, '', '100g Almond', '', 1500 + (i * 97) % 900, 100, 25, 60, 200, 200, '30x Leg Press', 30, 200]; };
      const rows = (tab) => book.sheets.find((s) => s.title === tab).rows;
      for (let i = 100; i >= 0; i--) rows('Physique').push(row(i));
      rows('Setting').forEach((r) => { const v = { HEIGHT_CM: 175, BIRTH_DATE: '1990-05-01', SEX: 'male' }[r[0]]; if (v) r[1] = v; });
      localStorage.__fake_sheet = JSON.stringify(book); return true; })()`);
    await t.open('chart/'); await t.loaded(); await sleep(600);
    await t.eval(`([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '3m' && b.checkVisibility()).click(), true)`); await sleep(500);
    const gaps = await t.eval(`(() => { const x = [...new Set([...document.querySelectorAll('#health-heatmap > span')].map((e) => Math.round(e.getBoundingClientRect().left)))].sort((a, b) => a - b); return x.slice(1).map((v, i) => v - x[i]); })()`);
    t.check('Daily Progress: months are no further apart than weeks', gaps.length > 3 && Math.max(...gaps) - Math.min(...gaps) <= 1);
    t.check('each month is a block of its own', await t.eval(`(() => { const cells = [...document.querySelectorAll('#health-heatmap > span')]; const at = cells.findIndex((e, i) => i && e.textContent === '1'); return parseInt(cells[at].style.gridColumn) === parseInt(cells[at - 1].style.gridColumn) + 1; })()`));
    t.check('every day has a square of its own', await t.eval(`new Set([...document.querySelectorAll('#health-heatmap > span')].map((e) => e.style.gridArea || e.style.gridColumn + e.style.gridRow)).size === document.querySelectorAll('#health-heatmap > span').length`));
    await t.eval(`($('#health-heatmap').scrollIntoView({ block: 'center' }), true)`); await sleep(300);
    await t.shot('heatmap');
  },
  async layout(t) {
    await t.newUser();
    const size = (width) => t.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    const box = (s) => t.eval(`(() => { const e = [...document.querySelectorAll('${s}')].filter((x) => x.checkVisibility()); const r = e.map((x) => x.getBoundingClientRect()); return [Math.round(Math.min(...r.map((x) => x.left))), Math.round(Math.max(...r.map((x) => x.right)))]; })()`);
    const pages = [['nutrition/', '#dashboard .card'], ['physique/log/', '.modal.form-page .card'], ['tune/', '#dashboard .card']];
    for (const [path, cards] of pages) {
      await size(1500); await t.open(path); await t.loaded(); await sleep(500);
      const at = {};
      for (const width of [1920, 1500, 1390, 1200, 1000]) {
        await size(width); await sleep(150);
        const open = await box(cards); const bar = await box('.action-bar');
        t.check(`${path} at ${width}: the bottom bar is as wide as the cards (${bar} / ${open})`, Math.abs(bar[0] - open[0]) <= 1 && Math.abs(bar[1] - open[1]) <= 1);
        t.check(`${path} at ${width}: no sideways scroll`, await t.eval('document.documentElement.scrollWidth <= innerWidth'));
        if (width < 1180) continue;
        if (width === 1500) await t.shot(`layout-${path.replace(/\W/g, '')}-open`);
        t.check(`${path} at ${width}: the sidebar covers no card`, open[0] >= await t.eval(`Math.round($('.side-nav').getBoundingClientRect().right)`));
        await t.click('#side-nav-toggle'); await sleep(350);
        at[width] = await box(cards);
        if (width === 1500) await t.shot(`layout-${path.replace(/\W/g, '')}-closed`);
        await t.click('#side-nav-toggle'); await sleep(350);
        if (width >= 1390) t.check(`${path} at ${width}: opening the sidebar moves nothing`, String(open) === String(at[width]));
      }
    }
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async menu(t) {
    await t.newUser();
    await t.click('#account-menu-btn');
    t.check('the Figures switch is gone', await t.eval(`!$('#privacy-toggle') && !/Figures/.test($('#account-menu-dropdown').innerText)`));
    // An old choice to hide figures, in the browser and the sheet, hides nothing.
    await t.eval(`(() => { const b = JSON.parse(localStorage.__fake_sheet); b.sheets.find((s) => s.title === 'Setting').rows.push(['SHOW_AMOUNTS', 0, '']); localStorage.__fake_sheet = JSON.stringify(b); localStorage.health_switches = '{"SHOW_AMOUNTS":0}'; return true; })()`);
    await t.open(''); await t.loaded(); await sleep(400);
    t.check('figures always show', await t.eval(`!/\\*/.test($('#dashboard').innerText) && /2000 kcal/.test($('#dashboard').innerText)`));
    await t.click('#account-menu-btn'); await t.shot('menu');
    for (const path of ['setting/health/', 'setting/all/']) {
      await t.open(path); await t.loaded(); await t.until(`$('#settings-body').rows.length > 0`);
      t.check(`${path} lists no unused display switch, and has no Display tab`, await t.eval(`!/SHOW_|Display/.test($('#dashboard').innerText) && $('#settings-body').rows.length > 1`));
    }
    await t.cdp('Page.navigate', { url: `${SITE}setting/display/` });
    await sleep(300); await t.until(`document.readyState === 'complete' && typeof dashboardDataLoaded !== 'undefined' && dashboardDataLoaded && shown('#settings-table')`);
    t.check('the old Display address opens Settings', await t.eval(`location.pathname === '/setting/' && !/SHOW_/.test($('#dashboard').innerText)`));
    t.errors.length = 0; // that address's own 404
    t.check('the sheet keeps the row', await t.eval(`${sheet('Setting')}.some((r) => r[0] === 'SHOW_AMOUNTS')`));
    await t.shot('settings');
    await t.open(''); await t.loaded(); await t.click('#account-menu-btn');
    t.check('Settings is not in the account menu', await t.eval(`!$('#account-menu-dropdown a[href="setting/"]')`));
    t.check('the account menu opens, with Clear cache and Sign out', await t.eval(`shown('#clear-cache-btn') && shown('#refresh-btn') && shown('#signout-btn')`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
};

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(GROUPS);
await Promise.all(names.map(async (name) => {
  try { await GROUPS[name](await tab(name)); } catch (e) { failed++; console.log(`  FAIL ${name}: ${e.message}`); }
}));
console.log(`${passed} passed, ${failed} failed`);
chrome.kill();
server.close();
await sleep(500);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* Windows may still hold it */ }
process.exit(failed ? 1 : 0);
