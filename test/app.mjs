/* Drives the app in headless Chrome as a new user would, against test/fake-google.js,
   so no Google account or sheet is touched.

     node test/app.mjs             every group, side by side
     node test/app.mjs newuser     only the groups named

   Needs Node.js 22+, Chrome or Edge, and Internet for
   Chart.js. CHROME: the browser's path; SHOTS: a folder to keep pictures in. */
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FAKE = readFileSync(join(ROOT, 'test/fake-google.js'), 'utf8');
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
const chrome = spawn(CHROME, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1400,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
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
    async phone() {
      await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    },
    async shot(name) {
      if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, `${name}.png`), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
    },
  };
  return t;
}

// Every page folder script/page.cjs writes from the page list, and a row's address of each kind.
const { APP_SECTIONS } = createRequire(import.meta.url)('../asset/script/route.js');
const PAGES = ['', ...Object.values(APP_SECTIONS).flatMap(({ path, children = [], pages }) => [
  path, ...children.map((c) => `${path}${c.route}/`),
  ...pages.filter((p) => !p.href).flatMap((p) => [`${path}${p.route}/`, ...(p.children ?? []).map((c) => `${path}${p.route}/${c.route}/`)]),
]).filter(Boolean), 'pantry/onion/', 'activity/leg/', 'setting/ai_json/'];
const sheet = (tab) => `JSON.parse(localStorage.__fake_sheet).sheets.find((s) => s.title === '${tab}').rows`;

const GROUPS = {
  async structure(t) {
    const run = spawnSync(process.execPath, [join(ROOT, 'script/page.cjs'), '--check'], { encoding: 'utf8' });
    t.check('every page folder, 404.html and app.html match the page list', run.status === 0 || console.log(run.stderr));
  },
  async signedout(t) {
    await t.open('');
    const sizes = [];
    for (let i = 0; i < 12; i++) { sizes.push(await t.eval(`$('#signin-btn').getBoundingClientRect().width`)); await sleep(100); }
    t.check('signed out, the key zooms in and out', Math.max(...sizes) > 1.4 * Math.min(...sizes));
    const paperGlow = `getComputedStyle($('.page-tile[data-quick="paper"] .page-tile-icon')).animationName`;
    t.check('and Paper glows with it', await t.eval(paperGlow) === 'paper-glow');
    t.check('a tile leads to every page and the paper', await t.eval(`[...document.querySelectorAll('.page-tile-title')].filter((e) => e.checkVisibility()).map((e) => e.textContent).join()`) === 'Paper,Chart,Micronutrient,Insight,Activity,Pantry,Meal,Log');
    t.check('Today is in the bottom bar and the sidebar, and Workout is no page any more', await t.eval(`['.hub-actions', '#side-nav'].every((at) => $(at + ' [data-quick="today"]') && !/Workout/.test($(at).textContent))`));
    t.check('the footer links reach real pages', await t.eval(`Promise.all([...document.querySelectorAll('.site-footer a[href$="/"]')].map((e) => fetch(e.href))).then((r) => r.length >= 2 && r.every((x) => x.ok))`));
    t.check('the footer reads name, version, then links', await t.eval(`/^© \\d{4} ALI — Health v[\\d.]+ — Paper — Privacy$/.test($('.site-footer').innerText.replace(/\\s+/g, ' ').trim())`));
    t.check('the footer shows the version', await t.eval(`/^v\\d+\\.\\d+\\.\\d+$/.test($('#footer-version').textContent)`));
    t.check('only Health is on the page', await t.eval(`!/finance|transaction/i.test(document.body.innerText)`));
    await t.shot('signedout');
    t.check('Setting is at the right of the breadcrumb, opposite the logo', await t.eval(`(() => { const [logo, gear] = [...document.querySelectorAll('#health > .page-crumb > .page-crumb-icon')]; const c = gear.parentNode.getBoundingClientRect(), a = logo.getBoundingClientRect(), b = gear.getBoundingClientRect(); return !$('.page-tile[data-quick="settings"]') && gear.textContent === '⚙️' && gear.title === 'Setting' && Math.abs((a.left - c.left) - (c.right - b.right)) < 1 && Math.abs((a.top + a.bottom) - (b.top + b.bottom)) < 4; })()`));
    t.check('Setting opens from it and the sidebar', await t.eval(`['.page-crumb-setting', '#side-nav a'].every((q) => new URL($(q + '[data-quick="settings"]').href).pathname === '/setting/')`));
    await t.click('.page-tile[data-route="log"]');
    t.check('a tile opens its page in place', await t.eval(`location.pathname === '/log/' && shown('#physique-table') && document.title === 'Log — Health'`));
    await t.eval('(history.back(), true)');
    await t.until(`location.pathname === '/' && shown('.page-tile')`);
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async meal(t) {
    await t.newUser();
    const rows = sheet('Physique');
    const card = (n, s) => `document.querySelectorAll('.meal-card')[${n}].querySelector('${s}')`;
    const total = (s) => `[...document.querySelectorAll('${s} tr.calc-breakdown-total td')].map((c) => c.textContent).slice(0, 8).join()`;
    const calculate = async () => {
      await t.click('#physique-calc-btn');
      await t.until(`!$('#physique-calc-btn').disabled && Number($('#physique-calories-in').value) > 0`);
    };
    const tickAndLog = async () => { await t.click('.meal-card table'); await t.click('#log-meal-btn'); };
    await t.open('meal/'); await t.loaded();
    t.check('a new user has no meals yet', await t.eval(`shown('#meal-empty') && $('#meal-date').value === localIso() && !document.querySelector('.meal-card')`));
    await t.click('#add-meal-btn'); await t.until(`shown('#physique-form')`);
    t.check('➕ asks only for Consumption', await t.eval(`[...document.querySelectorAll('#physique-form > .card')].filter((e) => e.checkVisibility()).map((e) => e.querySelector('h3').textContent).join() === 'Consumption,Micronutrient' && location.pathname === '/meal/add/' && shown('#physique-consumption') && !['#physique-date', '#physique-body-mass', '#physique-bedtime', '#physique-workout', '#physique-derived', '#physique-micro-gaps'].some(shown)`));
    await t.set('#physique-consumption', '100g Chicken Breast\n50g Almond'); await calculate();
    const priced = await t.eval(total('#physique-calc-breakdown'));
    await t.shot('meal-form');
    await t.phone(); await sleep(300); await t.shot('meal-form-phone');
    t.check('the card fits a phone', await t.eval(`document.documentElement.scrollWidth <= innerWidth + 1 && (() => { const w = $('#meal-micro-card .table-responsive'); return w.scrollWidth <= w.clientWidth + 1; })()`));
    await t.cdp('Emulation.clearDeviceMetricsOverride'); await sleep(200);
    // Its Micronutrient card: the food alone, richest first.
    const micro = await t.eval(`(() => { const kept = currentSettings, entries = ['Chicken Breast', 'Almond'].map((n) => findNutritionEntry(n)), old = entries.map((e) => e.micronutrients);
      const panel = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([k, [amount, unit]]) => [k, { amount, unit }])));
      const read = () => { updatePhysiqueSleepDuration(); return { rows: [...$('#meal-micro-body').rows].map((r) => [r.cells[0].firstChild.textContent, r.querySelector('.nutrient-level-bar')?.title, r.cells[2]?.textContent, r.cells[3]?.textContent].join('|')), pct: [...document.querySelectorAll('#meal-micro-body .nutrient-level-bar')].map((b) => Number(b.style.getPropertyValue('--level-pct'))), missing: $('#meal-micro-missing').textContent, text: $('#meal-micro-card').textContent, tones: document.querySelectorAll('#meal-micro-card :is(.nutrient-gap, .nutrient-level-mild, .nutrient-level-severe)').length, sources: $('#meal-micro-body td').title }; };
      try { currentSettings = { ...kept, DAILY_SUPPLEMENTS: JSON.stringify({ 'Zinc, Zn': { unit: 'mg', amount: 50 }, 'Vitamin C, total ascorbic acid': { unit: 'mg', amount: 500 } }) };
        entries[0].micronutrients = panel({ 'Magnesium, Mg': [20, 'mg'], 'Zinc, Zn': [1, 'mg'], 'Alanine': [1, 'g'], 'Protein': [22, 'g'], 'Fiber, total dietary': [5, 'g'], 'Water': [60, 'g'], 'Total lipid (fat)': [4, 'g'] }); entries[1].micronutrients = panel({ 'Magnesium, Mg': [270, 'mg'], 'Vitamin E (alpha-tocopherol)': [25, 'mg'] }); const both = read(); const day = aggregateMicronutrientIntake(null, null, [parsePhysiqueBreakdown(physiqueField('breakdown').value)]).nutrients.find((n) => n.name === 'Zinc, Zn').total;
        entries[0].micronutrients = ''; const one = read(); entries[1].micronutrients = ''; return { both, day, one, none: read() }; }
      finally { currentSettings = kept; entries.forEach((e, i) => { e.micronutrients = old[i]; }); } })()`);
    t.check('its Micronutrient card follows Consumption', await t.eval(`shown('#meal-micro-card') && $('#physique-calc-breakdown').nextElementSibling === $('#meal-micro-card') && !shown('#physique-micro-gaps-card')`));
    t.check('it has the food\'s own nutrients, richest first, without the supplements', micro.both.rows.length === 3 && /^Vitamin E.*\|83% of a day's need\|12\.5\|mg$/.test(micro.both.rows[0]) && /^Magnesium.*\|155\|mg$/.test(micro.both.rows[1]) && /^Zinc.*\|1\|mg$/.test(micro.both.rows[2]) && micro.day > 50 && micro.both.pct.every((p, i, all) => !i || p <= all[i - 1]) || console.log(micro));
    t.check('with no ideal, supplement or shortage', !/ideal|supp/i.test(micro.both.text) && micro.both.tones === 0 && micro.both.missing === '' || console.log(micro.both));
    t.check('a food with no nutrients is named, and none at all says so', /: Chicken Breast$/.test(micro.one.missing) && micro.one.rows.length === 2 && /None of these foods/.test(micro.none.rows[0]) && !micro.none.missing || console.log(micro.one, micro.none));
    await t.click('#physique-form button[type="submit"]'); await t.until(`${rows}.length === 2`); await sleep(600);
    const meal = await t.eval(`${rows}[1]`);
    t.check('it is saved in the Physique tab with no date, mass, sleep or workout', await t.eval(`(() => { const p = allPhysiqueEntries[0]; return !p.date && p.bodyMass === null && !p.workout && p.caloriesIn > 300; })()`) || console.log(meal));
    t.check('its form takes its own address', await t.eval(`location.pathname === '/meal/1/' && $('#form-crumb').innerText.replace(/\\s+/g, ' ').trim() === 'Health / Meal / 1'`) || console.log(await t.eval('location.pathname')));
    await t.open('meal/'); await t.loaded(); await t.until(`document.querySelectorAll('.meal-card').length === 1`);
    t.check('its card has the form\'s rows and Total, and no number', await t.eval(`${total('.meal-card')} === ${JSON.stringify(priced)} && document.querySelectorAll('.meal-card tbody tr').length === 3 && !${card(0, 'h3')}`) || console.log(priced, await t.eval(total('.meal-card'))));
    await t.click('.meal-card table');
    t.check('a tap anywhere on a card ticks it and wakes 📝', await t.eval(`$('.meal-check').checked && !$('#log-meal-btn').disabled && shown('.action-bar #log-meal-btn')`));
    await t.eval(`(drawMeals(), true)`);
    t.check('its tick outlives a redraw', await t.eval(`$('.meal-check').checked && !$('#log-meal-btn').disabled`));
    await t.shot('meal');
    await t.click('.meal-card table');
    t.check('a second tap clears it', await t.eval(`!$('.meal-check').checked && $('#log-meal-btn').disabled`));
    await tickAndLog(); await t.until(`shown('#physique-form')`);
    t.check('📝 opens today with the meal, nothing saved yet', await t.eval(`location.pathname === '/log/' + localIso() + '/' && $('#physique-date').value === localIso() && shown('#physique-date') && $('#physique-consumption').value.includes('100g Chicken Breast') && ${rows}.length === 2`));
    await t.set('#physique-body-mass', '80'); await t.click('#physique-form button[type="submit"]'); await t.until(`${rows}.length === 3`); await sleep(600);
    t.check('💾 writes the day and leaves the meal as it was', await t.eval(`JSON.stringify(${rows}[1]) === ${JSON.stringify(JSON.stringify(meal))} && todaysPhysiqueDay().caloriesIn === allMeals()[0].caloriesIn`));
    await t.open('meal/'); await t.loaded(); await t.until(`!!document.querySelector('.meal-card')`);
    await tickAndLog(); await t.until(`shown('#physique-form')`);
    const twice = `[$('#physique-body-mass').value, Number($('#physique-calories-in').value) === 2 * allMeals()[0].caloriesIn, $('#physique-consumption').value.split('\\n').length].join()`;
    t.check('on a day already logged it adds to what is there', await t.eval(`${twice} === '80,true,4'`) || console.log(await t.eval(twice)));
    await t.set('#physique-consumption', '200g Chicken Breast'); await calculate();
    await t.click('#physique-form button[type="submit"]'); await sleep(900);
    t.check('changed amounts are recalculated into that same day', await t.eval(`${rows}.length === 3 && Math.abs(todaysPhysiqueDay().caloriesIn - 240) < 3`));
    await t.open('meal/'); await t.loaded(); await t.until(`!!document.querySelector('.meal-card')`);
    await t.set('#meal-date', '2026-01-05');
    await tickAndLog(); await t.until(`shown('#physique-form')`);
    t.check('another day can be picked', await t.eval(`location.pathname === '/log/2026-01-05/' && $('#physique-date').value === '2026-01-05' && $('#physique-body-mass').value === '' && shown('#physique-consumption')`));
    // A second meal, the same as the first, for this check alone.
    await t.eval(`(() => { const before = localStorage.__fake_sheet; const b = JSON.parse(before); const r = b.sheets.find((x) => x.title === 'Physique').rows; r.push([...r[1]]); sessionStorage.before = before; localStorage.__fake_sheet = JSON.stringify(b); return true; })()`);
    await t.open('meal/'); await t.loaded(); await t.until(`document.querySelectorAll('.meal-card').length === 2`);
    await t.set('#meal-date', '2026-01-05');
    await t.eval(`(document.querySelectorAll('.meal-card table').forEach((h) => h.click()), $('#log-meal-btn').click(), true)`); await t.until(`shown('#physique-form')`);
    t.check('several ticked meals are logged together', await t.eval(`Number($('#physique-calories-in').value) === 2 * allMeals()[0].caloriesIn && $('#physique-consumption').value.split('\\n').length === 4`));
    await t.eval(`(localStorage.__fake_sheet = sessionStorage.before, true)`);
    await t.open('log/'); await t.loaded(); await t.until(`document.querySelectorAll('#physique-table tbody tr').length > 0`);
    t.check('Log lists only days', await t.eval(`document.querySelectorAll('#physique-table tbody tr').length === 1`));
    await t.click('#physique-table [title^="Edit"]'); await t.until(`shown('#physique-form')`);
    t.check('a day\'s form is whole again', await t.eval(`shown('#physique-date') && shown('#physique-derived') && !$('#physique-pattern-btn')`));
    await t.open('meal/1/'); await t.loaded(); await t.until(`shown('#physique-form')`);
    t.check('a meal\'s address opens it', await t.eval(`!shown('#physique-date') && $('#physique-consumption').value.includes('Almond')`));
    await t.click('#physique-form-micro-btn'); await sleep(900);
    t.check('its 🧬 shows every nutrient', await t.eval(`location.pathname === '/micronutrient/1/' && document.body.innerText.includes('Calcium')`) || console.log(await t.eval('location.pathname')));
    await t.phone(); await t.open('meal/'); await t.loaded(); await t.until(`!!document.querySelector('.meal-card')`);
    t.check('a card has ✏️ and 🗑️, no 🧬', await t.eval(`!${card(0, '[title="Micronutrient"]')} && !!${card(0, '[title="Edit"]')} && !!${card(0, '[title="Delete"]')}`));
    t.check('it fits a phone', await t.eval(`document.documentElement.scrollWidth <= innerWidth`));
    await t.click('.meal-check'); await t.shot('meal-phone');
    await t.eval(`(${card(0, '[title="Delete"]')}.click(), true)`); await sleep(600);
    await t.eval(`([...document.querySelectorAll('button')].find((b) => b.checkVisibility() && /^(Delete|OK|Yes)/.test(b.textContent.trim()))?.click(), true)`);
    await t.until(`shown('#meal-empty')`);
    t.check('🗑️ removes the meal and keeps the day', await t.eval(`allPhysiqueEntries.length === 1 && !!todaysPhysiqueDay()`));
    t.check('no errors', t.errors.filter((e) => !/^dialog|status of 404/.test(e)).length === 0 || console.log(t.errors));
  },
  async newuser(t) {
    await t.newUser();
    t.check('signed in, the key is gone, and Paper is still', await t.eval(`!shown('#signin-btn') && getComputedStyle($('.page-tile[data-quick="paper"] .page-tile-icon')).animationName === 'none'`));
    t.check('one click makes the four tabs with starter rows', await t.eval(`JSON.parse(localStorage.__fake_sheet).sheets.map((s) => s.title).join() === 'Physique,Nutrition,Activity,Setting' && ${sheet('Nutrition')}.length > 80 && ${sheet('Activity')}.length > 30`));
    t.check('its keys are its own', await t.eval(`Object.keys(localStorage).every((k) => /^(health|__fake)/.test(k)) || console.log(Object.keys(localStorage).join())`));
    await t.open('pantry/'); await t.loaded();
    t.check('Pantry lists the starter foods', await t.eval(`allNutritionEntries.some((n) => n.name === 'Soya Chunk') && $('#nutrition-table').innerText.includes('Almond')`));
    await t.open('activity/'); await t.loaded();
    t.check('Activity lists the starter exercises', await t.eval(`allActivities.some((a) => a.name === 'Leg Press') && document.querySelector('#health .panel.page-active').innerText.includes('Leg')`));
    await t.open('setting/add/'); await t.loaded(); await t.until(`shown('#setting-value')`);
    await t.set('#setting-key', 'HEIGHT_CM'); await t.set('#setting-value', '175'); await t.click('#setting-form button[type="submit"]');
    t.check('a key kept in a JSON row is changed there', await t.eval(`/part of PROFILE_JSON/.test($('#undo-toast-message').textContent)`));
    await t.set('#setting-key', 'PROFILE_JSON'); await t.set('#setting-value', '{"sex":"male","birth_date":"1990-05-01","height_cm":175}');
    await t.click('#setting-form button[type="submit"]');
    await t.until(`${sheet('Setting')}.some((r) => r[0] === 'PROFILE_JSON' && /175/.test(r[1]))`);
    await t.eval(`saveSettingValues({ BODY_MASS_HEALTHY_KG: 72 }).then(() => true)`);
    t.check('the profile is saved to the sheet', true);
    await t.open('log/add/'); await t.loaded();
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
    // Each bar: its name, "total / desire unit", its colour and its Total's.
    const dayBars = (id) => `(() => { const card = $('#physique-${id}-breakdown'), heads = [...card.querySelectorAll('thead th')].map((h) => h.textContent), total = card.querySelector('.calc-breakdown-total'); return [...card.querySelectorAll('.macro-row')].map((r) => [r.children[0].textContent, r.children[2].textContent, r.children[2].className, total.cells[heads.indexOf(r.children[0].textContent)].className]); })()`;
    const eaten = await t.eval(dayBars('calc'));
    t.check('the bars have the day\'s ranges, in the colour of the Total', eaten.map((b) => b[0]).join() === 'TEI,Pro,DF,Fat,Crb,TEF' && eaten.every(([, text, tone, above]) => /^-?[\d,]+ \/ -?[\d,]+(~[\d,]+)? (kcal|g)$/.test(text) && tone && tone === above) && eaten[1][1].includes(await t.eval(`formatProteinDesiredBand(getProteinDesiredBandG(physiqueAsHealthEntries()))`)) || console.log(eaten));
    // Each bar's mark is the Estimation card's for its colour; the home page has none.
    const marks = await t.eval(`(() => { const rows = [...document.querySelectorAll('#physique-form .macro-row')]; const want = { income: '✅', caution: '⚠️', 'too-low': '⚠️', 'still-short': '⏳', expense: '❌' };
      const of = (card, name) => [...document.querySelectorAll('#' + card + ' .macro-row')].find((r) => r.children[0].textContent === name).dataset.mark;
      return { count: rows.length, right: rows.every((r) => r.dataset.mark === (want[r.children[2].className] ?? '') && getComputedStyle(r, '::after').content === JSON.stringify(r.dataset.mark)), some: rows.filter((r) => r.dataset.mark).length,
        same: of('physique-activity-breakdown', 'AEE') === $('#physique-maintenance').parentElement.lastElementChild.textContent,
        home: ['none', 'normal'].includes(getComputedStyle(document.querySelector('#today-sleep .macro-row') ?? document.body, '::after').content) }; })()`);
    t.check('each of the 11 bars and the Day card\'s 3 rows ends in the Estimation\'s mark, on the Log form only', marks.count === 14 && marks.right && marks.some > 8 && marks.same && marks.home || console.log(marks));
    t.check('and the Workout has its own', (await t.eval(dayBars('activity'))).map(([name, , tone, above]) => name + (tone && tone === above)).join() === 'τtrue,AEEtrue');
    // Each line of the box against its row: text, first figure, whether they are level, and yellow on both sides.
    const level = (id) => t.eval(`(() => { const card = $('#physique-${id}').closest('.card'), lines = [...card.querySelector('.line-mirror').children], rows = [...card.querySelectorAll('tbody tr')]; const at = (e) => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; }; const near = (a, b) => at(a).every((n, i) => Math.abs(n - at(b)[i]) < 1);
      const label = card.querySelector('.line-total'); return { lines: lines.map((l, i) => [l.textContent, rows[i].cells[1].textContent, near(l, rows[i].cells[1]), l.matches('.line-pending') && rows[i].matches('.line-pending')].join('|')), total: near(label, rows.at(-1).cells[1]), stale: label.matches('.line-pending') && rows.at(-1).matches('.line-pending'), count: rows.length === lines.length + 1, fits: $('#physique-${id}').scrollHeight <= $('#physique-${id}').clientHeight + 1, lineHeights: lines.map((l) => l.offsetHeight / 22) }; })()`);
    const fresh = await level('consumption');
    t.check('calculated and not saved: every line has its figures, and is yellow with the Total', fresh.lines.join() === '50g Almond|50g|true|true,100g Chicken Breast|100g|true|true,||true|false' && fresh.stale || console.log(fresh));
    await t.eval(`(markPhysiqueSaved(null), true)`);
    const priced = await level('consumption');
    t.check('each line is level with its row, highest calories first', priced.lines.join() === '50g Almond|50g|true|false,100g Chicken Breast|100g|true|false,||true|false' && priced.total && priced.count && !priced.stale || console.log(priced));
    await t.shot('log-lines');
    await t.set('#physique-consumption', '50g Almond\n120g Chicken Breast\n30g Almond');
    const typed = await level('consumption');
    t.check('an edited and a new line are yellow without figures, and so is the Total', typed.lines.join() === '50g Almond|50g|true|false,120g Chicken Breast|—|true|true,30g Almond|—|true|true,||true|false' && typed.stale || console.log(typed));
    await t.shot('log-lines-yellow');
    await t.set('#physique-consumption', '100g Chicken Breast');
    const removed = await level('consumption');
    t.check('a removed line leaves only the Total yellow', removed.lines.join() === '100g Chicken Breast|100g|true|false,||true|false' && removed.stale || console.log(removed));
    await t.set('#physique-consumption', '50g Almond\n100g Chicken Breast');
    t.check('typed back, nothing is yellow', await t.eval(`!$('#physique-modal .line-pending')`));
    await t.set('#physique-workout', '30x Leg Press\n20x Leg Press\nsome stretching');
    const moves = await level('workout');
    t.check('Workout does the same', moves.lines.join() === '30x Leg Press|30x|true|false,20x Leg Press|—|true|true,some stretching|—|true|true,||true|false' && moves.stale || console.log(moves));
    await t.set('#physique-workout', '30x Leg Press');
    const narrow = (width) => t.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 821 });
    const shows = `['calc', 'activity'].map((id) => { const box = $('#physique-' + id + '-breakdown'), wide = box.querySelector('.table-responsive'); return [[...box.querySelectorAll('.macro-bar')].filter((e) => e.checkVisibility()).length, wide.scrollWidth <= wide.clientWidth + 1, box.scrollWidth <= box.clientWidth + 1].join(); }).join('|')`;
    const long = '100g Boneless Skinless Chicken Breast With Lemon And Black Pepper';
    for (const width of [390, 820, 1400]) {
      await narrow(width); await sleep(300);
      t.check(`${width}px wide: the bars show, and both sides fit the card`, await t.eval(shows) === '6,true,true|2,true,true' || console.log(await t.eval(shows)));
      await t.set('#physique-consumption', `50g Almond\n${long}\n100g Chicken Breast`);
      const wrapped = await level('consumption');
      t.check(`${width}px wide: a long name shows whole, its row as tall`, wrapped.lines.every((l) => l.split('|')[2] === 'true') && wrapped.fits && wrapped.total && (width > 390 || wrapped.lineHeights[1] > 1) || console.log(wrapped));
      await t.eval(`($('#physique-calc-breakdown').scrollIntoView({ block: 'center', behavior: 'instant' }), true)`); await sleep(200); await t.shot(`log-lines-${width}`);
      await t.set('#physique-consumption', '50g Almond\n100g Chicken Breast');
      await t.set('#physique-workout', '30x Leg Press @110 lb\n24x Hip Abduction machine @-42.5lb\n6000step Walk'); await t.eval(`(runPhysiqueWorkoutCalc(true), true)`);
      const loads = await t.eval(`[...$('#physique-activity-breakdown-body').rows].map((r) => r.cells[2].textContent).join()`);
      const typed = await t.eval(`physiqueField('workout').value`);
      t.check(`${width}px wide: each line has its load, and both sides still fit`, loads.split(',').filter(Boolean).sort().join() === '+110lb,-42.5lb' && /^30x Leg Press @\+110lb$/m.test(typed) && await t.eval(shows) === '6,true,true|2,true,true' && (await level('workout')).fits || console.log(loads, typed, await t.eval(shows), await level('workout')));
      await t.eval(`($('#physique-activity-breakdown').scrollIntoView({ block: 'center', behavior: 'instant' }), true)`); await sleep(200); await t.shot(`log-loads-${width}`);
      await t.set('#physique-workout', '30x Leg Press'); await t.eval(`(runPhysiqueWorkoutCalc(false), true)`);
    }
    t.check('a picked name brings its Load on today, not on a past day', await t.eval(`(async () => {
      const press = activityByName('Leg Press'), kept = press.weight, box = physiqueField('workout'), date = physiqueField('date'), today = date.value; press.weight = '110 lb';
      const pick = async () => { box.focus(); box.value = '30x leg pre'; box.setSelectionRange(11, 11); box.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 300));
        box.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); return box.value; };
      const now = await pick(); date.value = isoFromDate(daysAfter(new Date(), -3)); const past = await pick();
      press.weight = kept; date.value = today; box.value = '30x Leg Press'; box.dispatchEvent(new Event('input', { bubbles: true })); return [now, past].join('|');
    })()`).then((r) => r === '30x Leg Press @+110lb|30x Leg Press' || console.log(r)));
    t.check('m̄, Δm and BMI are in the Day card', await t.eval(`[...document.querySelectorAll('#physique-day-card .macro-row')].map((r) => r.children[0].textContent).join()`) === 'm̄,Δm,BMI');
    t.check('the Estimation card has the home page\'s rows', await t.eval(`[...$('#physique-derived-table tbody').rows].filter((r) => r.checkVisibility()).map((r) => r.cells[0].textContent.replace(/_.*/, '')).join()`) === 'BMR,M,D,Δm′,ETA');
    t.check('a past day has its bars too', await t.eval(`(() => { const date = physiqueField('date'), kept = date.value; date.value = isoFromDate(daysAfter(new Date(), -3)); renderPhysiqueBreakdown(parsePhysiqueBreakdown(physiqueField('breakdown').value), 500, 50); const has = !!$('#physique-calc-breakdown .macro-bar'); date.value = kept; renderPhysiqueBreakdown(parsePhysiqueBreakdown(physiqueField('breakdown').value), physiqueFieldNumber('calories-in'), physiqueFieldNumber('protein-in')); return has; })()`));
    t.check('a macro is met from its floor up, carbohydrate only inside its band', await t.eval(`(() => { const e = physiqueAsHealthEntries(); const at = (k) => Object.values(macroBands(e, Object.fromEntries(Object.entries(macroBands(e, {})).map(([key, { band }]) => [key, k(band)])))).map((m) => m.tone).join(); const kept = getCarbDesiredBandG; getCarbDesiredBandG = () => ({ min: 100, max: 200 }); try { return [at((b) => b.min - 1), at((b) => b.min), at((b) => b.max + 50)].join('|'); } finally { getCarbDesiredBandG = kept; } })()`) === 'expense,expense,expense,neutral|income,income,income,income|income,income,income,expense');
    t.check('ETA closes the Estimation card, after Δm′', await t.eval(`(() => { const rows = [...$('#physique-derived-table tbody').rows]; return rows.at(-2).cells[0].textContent === 'Δm′' && rows.at(-1).cells[0].textContent === 'ETA' && rows.at(-1).cells[1].textContent === etaText(physiqueAsHealthEntries()); })()`));
    t.check('its Micronutrient Gaps follow the Estimation card', await t.eval(`$('#physique-derived').nextElementSibling.contains($('#physique-micro-gaps')) && shown('#physique-micro-gaps') && ${gaps}.includes('Calcium')`));
    await t.shot('log');
    await t.eval(`($('#physique-micro-gaps').scrollIntoView({ block: 'center' }), true)`); await sleep(300);
    await t.shot('log-gaps');
    await t.click('#physique-form button[type="submit"]');
    await t.until(`${sheet('Physique')}.length > 1`);
    const row = await t.eval(`${sheet('Physique')}[1]`);
    t.check('a day is logged to the sheet, with its sleep and BMR', row[1] === 82.4 && Number(row[5]) === 8 && /BMR_mif/.test(row[2]));
    // Pull and Cardio are owed most; Leg, logged once, is owed less than Push; two Groups have no Weekly Desired.
    await t.eval(`(() => { const b = JSON.parse(localStorage.__fake_sheet); const { rows } = b.sheets.find((x) => x.title === 'Activity');
      const [group, weekly] = ['Group', 'Weekly Desired'].map((h) => rows[0].indexOf(h)); const desired = { Leg: 2, Push: 2, Pull: 3, Bodyweight: 1, Cardio: 4 };
      rows.slice(1).forEach((r) => { while (r.length <= weekly) r.push(''); r[weekly] = desired[r[group]] ?? ''; });
      localStorage.__fake_sheet = JSON.stringify(b); return group >= 0 && weekly >= 0; })()`);
    await t.open('activity/'); await t.loaded(); await t.until(`document.querySelectorAll('#instruction-groups .page-tile').length > 3`);
    const tiles = await t.eval(`[...document.querySelectorAll('#instruction-groups .page-tile-title')].map((x) => x.textContent).join()`);
    t.check('Activity opens on its cards, the group most behind first', tiles === 'Cardio,Pull,Push,Leg,Bodyweight,Dumbbell,NEAT' || console.log(tiles));
    const icons = await t.eval(`[...document.querySelectorAll('#instruction-groups .page-tile-icon')].map((x) => x.textContent).join()`);
    t.check('each group has its icon, in the home page\'s shape', icons === '🏊,🧲,🫸,🦵,🧗,,🚶' && await t.eval(`(async () => { const img = [...document.querySelectorAll('#instruction-groups .page-tile')].find((e) => e.textContent === 'Dumbbell').querySelector('img'); await img.decode(); return img.naturalWidth > 0; })()`) && await t.eval(`groupIcon('Yoga') === '💪' && (() => { const look = (q) => { const c = getComputedStyle($(q)); return [c.borderRadius, c.fontSize, c.aspectRatio].join(); }; const at = $('#instruction-groups .page-tile-icon').getBoundingClientRect(); return look('#instruction-groups .page-tile-icon') === look('#health > .card > .page-tiles .page-tile-icon') && at.width > 40 && Math.abs(at.width - at.height) < 1; })()`) || console.log(icons));
    t.check('with no table', await t.eval(`!$('#health table.workout-table-strength') && !shown('#activity-plan-tables') && shown('#add-activity-btn') && shown('#activity-rotation-chart-activity')`));
    await t.shot('activity-cards');
    const where = `location.pathname + ' ' + [...document.querySelectorAll('.page-crumb, #form-crumb')].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\\s+/g, ' ').trim()).join()`;
    await t.eval(`([...document.querySelectorAll('#instruction-groups .page-tile')].find((e) => e.textContent.endsWith('Leg')).click(), true)`); await sleep(900);
    t.check('a tile opens its group, a page under Activity', await t.eval(`${where} === '/activity/leg/ Health / Activity / Leg' && document.title === 'Leg — Activity — Health' && document.querySelectorAll('.instruction-activities li').length > 2`) || console.log(await t.eval(where)));
    await t.eval(`($('.instruction-edit').click(), true)`); await t.until(`shown('#activity-name')`); await sleep(500);
    await t.eval(`(history.back(), true)`); await sleep(900);
    t.check('Back from an exercise returns to its group', await t.eval(`location.pathname === '/activity/leg/' && shown('.instruction-activities')`) || console.log(await t.eval(where)));
    await t.eval(`(history.back(), true)`); await sleep(900);
    t.check('and Back again to Activity', await t.eval(`location.pathname === '/activity/' && shown('#instruction-groups') && !shown('.instruction-activities')`) || console.log(await t.eval(where)));
    await t.eval(`(history.forward(), true)`); await sleep(900);
    t.check('Forward opens the group again', await t.eval(`location.pathname === '/activity/leg/' && shown('.instruction-activities')`) || console.log(await t.eval(where)));
    await t.click('#activity-instruction-close-btn'); await sleep(900);
    t.check('its ❌ goes to Activity', await t.eval(`location.pathname === '/activity/' && shown('#instruction-groups')`) || console.log(await t.eval(where)));
    t.check('an exercise without a group, or named as one, is still reached', await t.eval(`(() => {
      const was = allActivities; const add = (group, name) => ({ ...was[0], group, name });
      allActivities = [...was, add('', 'Loose One'), add('Leg', 'Push')];
      const out = [guideGroups().get('Other')?.map((a) => a.name).join(), activityRouteStep(add('Leg', 'Push')).slug, activityRouteStep(was[0]).slug === routeSlug(was[0].name)].join();
      allActivities = was; return out; })()`) === 'Loose One,push-exercise,true');
    await t.open('pantry/'); await t.loaded(); await sleep(300);
    t.check('Pantry opens on Eaten, high to low', await t.eval(`(() => { const all = getFilteredNutritionEntries().map((n) => nutritionEatenOf(n)); return all[0].grams === 100 && all[1].grams === 50 && all.every((e, i) => !i || all[i - 1].grams >= e.grams) && $('#nutrition-table th[data-sort="eaten"]').textContent.includes('▼'); })()`));
    // A ">" for each level.
    const tree = `(() => { return [...document.querySelectorAll('#side-nav a')].map((a) => (a.classList.contains('side-nav-child') ? '>'.repeat(a.style.getPropertyValue('--depth')) : '') + a.textContent).join(); })()`;
    t.check('the sidebar has each page\'s own pages under it', await t.eval(tree) === 'Paper,Chart,Micronutrient,Insight,>Plan,>Wellness,>Food,>Micronutrient,>Activity,>Pattern,Activity,>Add,Pantry,>Add,Meal,>Add,Log,>Add,>Today,Setting,>Plan,>Dietary Reference Intakes,>Activity,>Sleep,>Display,>AI' || console.log(await t.eval(tree)));
    // Every child's breadcrumb goes through the page it is under.
    const crumbs = `[...document.querySelectorAll('.page-crumb, #form-crumb')].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\\s+/g, ' ').trim()).join()`;
    for (const [link, crumb] of [['[data-route="chart"]', 'Health / Chart'], ['[data-quick="today"]', 'Health / Log / '], ['[data-button="log/add"]', 'Health / Log / Add'], ['[data-button="activity/add"]', 'Health / Activity / Add'], ['[data-button="insight/food"]', 'Health / Insight / Food'], ['[data-button="insight/plan"]', 'Health / Insight / Plan'], ['[data-button="pantry/add"]', 'Health / Pantry / Add']]) {
      await t.click(`#side-nav a${link}`); await sleep(900);
      t.check(`the sidebar follows the breadcrumb: ${crumb}`, await t.eval(`${crumbs}.includes('${crumb}') && $('#side-nav a.active') === $('#side-nav a${link}')`) || console.log(await t.eval(`${crumbs} + ' lit ' + $('#side-nav a.active')?.textContent`)));
    }
    await t.open(''); await t.loaded(); await sleep(300);
    t.check('Home lights none', await t.eval(`!$('#side-nav a.active')`));
    t.check('indented', await t.eval(`(() => { const x = (q) => parseFloat(getComputedStyle($(q)).paddingLeft); return x('#side-nav .side-nav-child') > x('#side-nav .side-nav-page') + 10; })()`));
    const lit = `[...document.querySelectorAll('#side-nav a.active')].map((a) => a.textContent).join()`;
    await t.open('insight/plan/'); await t.loaded(); await sleep(300);
    t.check('its title is its name alone', await t.eval(`document.title === 'Plan — Insight — Health' && $('#health > .page-crumb .page-crumb-current').textContent === 'Plan'`));
    t.check('a view lights its own line, under its full breadcrumb', await t.eval(`${lit} === 'Plan' && $('#health > .page-crumb').innerText.replace(/\\s+/g, ' ').trim().endsWith('Health / Insight / Plan ⚙️')`));
    await t.click('#side-nav a[data-route="insight"]'); await sleep(900);
    t.check('and Insight itself from a view', await t.eval(`location.pathname === '/insight/' && ${lit} === 'Insight'`) || console.log(await t.eval(`location.pathname + ' ' + ${lit}`)));
    t.check('its six modes are icons', await t.eval(`[...document.querySelectorAll('#insight-mode-actions .page-tile')].filter((e) => e.checkVisibility() && e.matches('.icon-tile')).map((e) => [...e.querySelectorAll('.page-tile-icon, .page-tile-title')].map((x) => x.textContent).join(' ')).join()`) === '🎛️ Plan,🧘 Wellness,🥗 Food,🧬 Micronutrient,💪 Activity,📈 Pattern');
    await t.shot('sidebar-tree');
    await t.click('#side-nav a[data-section="setting"][data-route="plan"]'); await t.until(`location.pathname === '/setting/plan/' && document.readyState === 'complete' && typeof dashboardDataLoaded !== 'undefined' && dashboardDataLoaded`);
    t.check('Plan opens from it too', await t.eval(`${lit} === 'Plan'`));
    await t.cdp('Page.navigate', { url: `${SITE}setting/tune/` }); await t.until(`location.pathname === '/setting/plan/' && shown('#health-plan-panel')`);
    t.check('the old /setting/tune/ leads to Plan', await t.eval(`document.title === 'Plan — Setting — Health'`) || console.log(await t.eval('document.title')));
    t.errors.splice(0, t.errors.length, ...t.errors.filter((e) => !/404 .*tune/.test(e)));
    await t.open('chart/'); await t.loaded();
    await t.click('.action-bar .page-action-close'); await sleep(900);
    t.check('Chart\'s ❌ goes home', await t.eval(`location.pathname === '/' && shown('.page-tile')`));
    await t.open('chart/'); await t.loaded();
    t.check('Chart has no 📤', await t.eval(`!/📤/.test(document.body.textContent)`));
    await t.open('log/'); await t.loaded(); await sleep(300);
    t.check('Physique\'s bottom bar has no 🧬', await t.eval(`shown('#add-physique-btn') && !/🧬/.test($('.action-bar').textContent)`));
    await t.click('#side-nav a[data-route="micronutrient"]'); await sleep(900);
    const microPage = `location.pathname === '/micronutrient/' && document.title === 'Micronutrient — Health' && $('#health > .page-crumb').innerText.replace(/\\s+/g, ' ').trim().endsWith('Health / Micronutrient ⚙️') && $('#micronutrients-body').rows.length > 5`;
    t.check('Micronutrient is a page of its own', await t.eval(microPage));
    await t.click('.action-bar .page-action-close'); await sleep(900);
    t.check('its ❌ goes home', await t.eval(`location.pathname === '/' && shown('.page-tile')`));
    await t.open('log/'); await t.loaded(); await sleep(300);
    // A day's 🧬: under Micronutrient, by its button and by its address.
    const day = `(() => { const at = location.pathname.match(/^\\/micronutrient\\/(\\d{4}-\\d{2}-\\d{2})\\/$/); return !!at && shown('#physique-micro-body') && $('#form-crumb').innerText.replace(/\\s+/g, ' ').trim().endsWith('Health / Micronutrient / ' + at[1]); })()`;
    await t.eval(`([...document.querySelectorAll('#physique .row-action-btn, .row-action-btn')].find((b) => b.textContent === '🧬' && b.checkVisibility()).click(), true)`); await sleep(900);
    t.check('a day\'s 🧬 is at /micronutrient/<date>/', await t.eval(day) || console.log(await t.eval(`location.pathname + ' ' + $('#form-crumb').innerText`)));
    const at = await t.eval('location.pathname.slice(1)');
    await t.click('#physique-micro-close-btn'); await sleep(900);
    t.check('and closes back to Physique', await t.eval(`location.pathname === '/log/' && shown('#add-physique-btn')`));
    await t.open(at); await t.loaded(); await t.until(`shown('#physique-micro-body')`);
    t.check('its address opens it', await t.eval(day));
    await t.eval(`([...document.querySelectorAll('#form-crumb a')].find((a) => a.textContent === 'Micronutrient').click(), true)`); await sleep(900);
    t.check('and Micronutrient in its breadcrumb is a link', await t.eval(`location.pathname === '/micronutrient/' && shown('#micronutrients-body')`));
    t.errors.splice(0, t.errors.length, ...t.errors.filter((e) => !/404 .*micronutrient\//.test(e)));
    await t.open('micronutrient/'); await t.loaded(); await sleep(300);
    await t.click('#micronutrients-range button:last-child'); await t.shot('micronutrients');
    t.check('its ranges work', await t.eval(`$('#micronutrients-range button:last-child').matches('.btn-primary') && $('#micronutrients-body').rows.length > 5`));
    await t.set('#micronutrients-date', await t.eval(`localIso()`));
    t.check('and its date box shows one day, today as 1d', await t.eval(`$('#micronutrients-range button').matches('.btn-primary') && $('#micronutrients-body').rows.length > 5`));
    const yesterday = await t.eval(`isoFromDate(daysAfter(new Date(), -1))`);
    await t.set('#micronutrients-date', yesterday);
    t.check('another day lights no range', await t.eval(`!$('#micronutrients-range .btn-primary') && $('#micronutrients-date').value === '${yesterday}'`));
    for (const width of [320, 360, 390, 430, 700, 1400]) {
      await t.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 821 }); await sleep(250);
      const row = `(() => { const card = $('#micronutrients-range').closest('.card').getBoundingClientRect(); const all = [$('#micronutrients-date'), ...$('#micronutrients-range').children].map((e) => e.getBoundingClientRect()); return [all.length === 8, all.every((r) => Math.abs(r.top - all[0].top) < 2), all[0].left >= card.left && all.at(-1).right <= card.right, [...$('#micronutrients-range').children].every((e) => e.scrollWidth <= e.clientWidth)].join(); })()`;
      t.check(`${width}px wide: the date and its ranges are on one line`, await t.eval(row) === 'true,true,true,true' || console.log(await t.eval(row)));
      await t.shot(`micronutrient-range-${width}`);
    }
    await t.cdp('Emulation.clearDeviceMetricsOverride');
    await t.click('#micronutrients-range button');
    t.check('which 1d puts back to today', await t.eval(`$('#micronutrients-date').value === localIso() && $('#micronutrients-range button').matches('.btn-primary')`));
    await t.open(''); await t.loaded();
    t.check('the home page shows it', await t.eval(`$('#today-status-bmr-value').textContent !== '—'`));
    await t.eval(`(openPhysiqueForm(todaysPhysiqueDay()), true)`); await sleep(500);
    // Three earlier days of 71.5 and today's 70.8, as typed.
    const dayRows = await t.eval(`(() => { const box = physiqueField('body-mass'), was = box.value, kept = physiqueDatedAscending;
      physiqueDatedAscending = () => [3, 2, 1].map((n) => ({ date: isoFromDate(daysAfter(new Date(), -n)), bodyMass: 71.5 })); box.value = '70.8';
      try { updatePhysiqueSleepDeprivation(null); return [...document.querySelectorAll('#physique-mass-rows .macro-row')].map((r) => r.children[0].textContent + ' ' + r.children[2].textContent).join(' | '); }
      finally { physiqueDatedAscending = kept; box.value = was; updatePhysiqueSleepDeprivation(null); } })()`);
    const bars = await t.eval(`(() => { const at = (text, band, tone) => { const row = rangeBar({ name: 'Pro', title: 'Protein', text, band, tone, unit: 'g' }), bar = row.children[1]; return [bar.dataset.tone, bar.style.getPropertyValue('--fill'), row.title.split(', ').at(-1)].join(); };
      const range = { min: 100, max: 200 }, exact = { min: 200, max: 200 };
      return [at('0', range, null), at('50', range, 'still-short'), at('150', range, 'income'), at('400', range, 'income'), at('210', range, 'expense'), at('200', exact, 'income'), at('50', exact, 'still-short')].join('|'); })()`);
    t.check('a range bar fills by its amount and says what is left', bars === 'under,0.0%,100 g to the range|still-short,20.0%,50 g to the range|income,60.0%,in the range|income,100.0%,200 g over the range|expense,84.0%,10 g over the range|income,80.0%,on the target|still-short,20.0%,150 g to the target' || console.log(bars));
    // The home card against the saved day's own: names, figures, colours, hovers and bars.
    const consumption = (card) => `[...document.querySelectorAll('${card} .macro-row')].map((r) => [r.textContent, r.children[2].className, r.title, r.children[1].dataset.tone, r.children[1].style.cssText].join(' ; ')).join(' | ')`;
    const [homeBars, logBars] = [await t.eval(consumption('#today-consumption')), await t.eval(consumption('#physique-calc-breakdown'))];
    t.check('the home page\'s Consumption card is the Log\'s, one to one', homeBars === logBars && homeBars.split(' | ').length === 6 && /^TEI[\d,]+ \/ [\d,]+ kcal/.test(homeBars) && await t.eval(`$('[data-card="macronutrient"] h3').textContent === 'Consumption'`) || console.log(homeBars, '\n', logBars));
    t.check('the home page\'s Activity card is the Log\'s τ and AEE bars', await t.eval(`(() => { const read = (card) => [...document.querySelectorAll(card + ' .macro-row')].map((r) => [r.textContent, r.children[2].className, r.title, r.children[1].style.cssText].join(' ; ')).join(' | '); const home = read('[data-card="activity"]'); const log = read('#physique-activity-breakdown'); return home === log && /^τ\\d+ \\/ \\d+ min/.test(home) && / \\| AEE-?\\d+ \\/ -\\d+ kcal/.test(home) || console.log(home, '//', log); })()`));
    t.check('the six bars share their ends', await t.eval(`new Set([...document.querySelectorAll('[data-card="macronutrient"] .macro-bar')].map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.left) + '-' + Math.round(r.right); })).size === 1`));
    t.check('and D and Δm′ are the burn so far, unjudged too', await t.eval(`(() => { openPhysiqueForm(null, { date: isoFromDate(daysAfter(new Date(), 1)) }); const kcal = (id) => Number($('#physique-' + id).textContent.replaceAll(',', '')); const cell = (id) => $('#physique-' + id); return kcal('balance') < 0 && kcal('balance') === kcal('maintenance') && kcal('mass-delta-prime') < 0 && ['balance', 'mass-delta-prime'].every((id) => !/income|expense|caution/.test(cell(id).className) && !cell(id).parentElement.lastElementChild.textContent) || console.log(kcal('balance'), kcal('maintenance')); })()`));
    t.check('and its Micronutrient Gaps list what is still missing', await t.eval(`(() => { const rows = [...document.querySelectorAll('#physique-micro-gaps .gap-row')].map((r) => r.textContent); return rows.length > 5 && rows.some((r) => /^Calcium ?0 \\//.test(r)) && !rows.some((r) => /^Biotin/.test(r)) || console.log(rows); })()`));
    await t.open(''); await t.loaded();
    t.check('the Log\'s Day card has m̄ ± its spread, Δm in grams and BMI', /^m̄ 71\.5 ± 0\.4 \/ [\d.]+ kg \| Δm -\d+( \/ -?\d+)? g \| BMI [\d.]+ \/ [\d.]+ kg\/m²$/.test(dayRows) || console.log(dayRows));
    t.check('the home page\'s Estimation card has the energy balance only', await t.eval(`[...document.querySelectorAll('[data-card="status"] .widget-row > span:first-child')].map((e) => e.textContent.replace(/_.*/, '')).join()`) === 'BMR,M,D,Δm′,ETA');
    await t.open(''); await t.loaded(); await t.shot('home-status');
    // Two days before the window of 7, three of 71.5 in it, and today's 70.8.
    t.check('its ± is the standard deviation, today included', await t.eval(`(() => {
      const day = (back, amount) => { const d = new Date(); d.setDate(d.getDate() - back); return { category: 'Body Mass', date: isoFromDate(d), amount }; };
      const before = [day(20, 99), day(12, 60), day(3, 71.5), day(2, 71.5), day(1, 71.5)];
      return bodyMassSdKg(before, 7) === 0 && bodyMassSdKg([...before, day(0, 70.8)], 7) === 0.4
        && smoothedBodyMassKg([...before, day(0, 70.8)], 7) === 71.5 && bodyMassSdKg([day(1, 80)], 7) === null;
    })()`));
    await t.shot('home');
    const homeGaps = await t.eval(`$('#today-micro-gaps').innerText`);
    await t.eval(`(location.href = '/log/' + isoFromDate(new Date()) + '/', true)`); await sleep(500); await t.loaded();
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
      if (['setting/plan/', 'chart/', 'pantry/'].includes(path)) await t.shot(path.replace(/\W/g, ''));
    }
  },
  async trend(t) {
    await t.newUser(); await t.open('activity/push/'); await t.loaded(); await t.until(`document.querySelectorAll('.instruction-activities li').length > 3`);
    // The trend of one activity from [days ago, its Workout] pairs.
    const of = (weight, days, name = 'Lat Pulldown') => t.eval(`(() => { const kept = allPhysiqueEntries; allPhysiqueEntries = ${JSON.stringify(days)}.map(([ago, workout]) => ({ date: isoFromDate(daysAfter(new Date(), -ago)), workout }));
      try { const got = activityTrend({ name: '${name}', weight: '${weight}' }); return got && got.tone + ': ' + got.text + ' [' + got.points.map((p) => Math.round(p.value * 10) / 10).join() + ']'; } finally { allPhysiqueEntries = kept; } })()`);
    const says = async (what, want, ...args) => { const got = await of(...args); t.check(what, got === want || console.log(got)); };
    const lat = (load, reps = 24) => `10x Leg Press @+200lb\n${reps}x Lat Pulldown${load && ` @${load}`}`;
    await says('a heavier load is a gain, in its own time', 'up: +4kg in 6 weeks [48,50,52]', '52kg', [[42, lat('+48kg')], [20, lat('+50kg')], [0, lat('+52kg')]]);
    await says('the order of the rows doesn\'t matter', 'up: +4kg in 6 weeks [48,52]', '52kg', [[0, lat('+52kg')], [42, lat('+48kg')]]);
    await says('the same load', 'same: same for 3 weeks [52,52]', '52kg', [[21, lat('+52kg')], [0, lat('+52kg')]]);
    await says('back to the same load', 'same: same as 3 weeks ago [52,54,52]', '52kg', [[21, lat('+52kg')], [9, lat('+54kg')], [0, lat('+52kg')]]);
    await says('a lighter load', 'down: -2.5kg in 5 days [52.5,50]', '50kg', [[6, lat('+52.5kg')], [1, lat('+50kg')]]);
    await says('less help from the machine is a gain', 'up: 15lb less help in 2 months [-55,-40]', '-40 lb', [[62, lat('-55lb')], [1, lat('-40lb')]]);
    await says('more help is not', 'down: 5lb more help in 1 day [-40,-45]', '-45 lb', [[1, lat('-40lb')], [0, lat('-45lb')]]);
    await says('pounds and kilograms compare', 'up: +4.6kg in 10 days [45.4,50]', '50kg', [[10, lat('+100lb')], [0, lat('+50kg')]]);
    await says('the heaviest line of a day counts', 'up: +2kg in 7 days [50,52]', '52kg', [[7, lat('+50kg')], [0, `${lat('+52kg')}\n10x Lat Pulldown @+40kg`]]);
    await says('days without a load don\'t count for an activity with one', null, '52kg', [[30, lat('')], [20, lat('')], [0, lat('+52kg')]]);
    await says('older than three months is left out', null, '52kg', [[120, lat('+40kg')], [0, lat('+52kg')]]);
    await says('without a load, its steps', 'up: +1,500 steps in 4 weeks [4500,6000]', '', [[28, '4500step Walk'], [0, '6000step Walk']], 'Walk');
    await says('or its minutes', 'down: -5 min in 2 weeks [30,25]', '', [[14, '30min Walk'], [0, '25min Walk']], 'Walk');
    await says('a daily walk compares weeks, not one day with another', 'up: +1,000 steps in 3 weeks [5000,5000,6000,6000]', '', Array.from({ length: 28 }, (_, ago) => [ago, `${ago === 0 ? 9000 : ago === 27 ? 2000 : ago === 1 ? 3000 : ago === 26 ? 8000 : ago < 14 ? 6000 : 5000}step Walk`]), 'Walk');
    await says('a part week at the far end is left out, and a small change is steady', 'same: about the same for 3 months [' + [11000, ...Array(11).fill(10500), 10800].join() + ']', '', Array.from({ length: 100 }, (_, ago) => [ago, `${ago > 90 ? 2000 : ago > 83 ? 11000 : ago < 7 ? 10800 : 10500}step Walk`]), 'Walk');
    await says('another name isn\'t it', null, '', [[14, '30min Walk Uphill'], [0, '25min Walk']], 'Walk');
    t.check('with no history a card has no line', await t.eval(`!document.querySelector('.instruction-trend')`));
    // Drawn on real cards, the third without one.
    await t.eval(`(() => { const names = [...document.querySelectorAll('.instruction-activities .instruction-check')].map((c) => c.dataset.name);
      const loads = [['+40kg', '+42kg', '+42kg', '+48kg'], ['-55lb', '-50lb', '-40lb', '-45lb'], [], ['+20kg', '+20kg', '+20kg', '+18kg']];
      allPhysiqueEntries = [70, 45, 20, 2].map((ago, d) => ({ date: isoFromDate(daysAfter(new Date(), -ago)), workout: names.slice(0, 4).map((n, i) => '30x ' + n + (loads[i][d] ? ' @' + loads[i][d] : '')).join('\\n') }));
      names.slice(0, 4).forEach((n, i) => { activityByName(n).weight = ['48kg', '-45 lb', '20kg', '18kg'][i]; }); renderInstructionList(); return true; })()`);
    const drawn = `(() => { const cards = [...document.querySelectorAll('.instruction-activities li')].slice(0, 4), box = (e) => e.getBoundingClientRect(); return cards.map((c) => { const trend = c.querySelector('.instruction-trend'); if (!trend) return 'none'; const [svg, words] = trend.children; return [words.textContent, box(words).top >= box(svg).bottom - 1, box(svg).width > box(c).width * .8, box(trend).right <= box(c).right && words.offsetHeight < 24, box(c.querySelector('.instruction-figure')).top >= box(words).bottom].join(); }).join('|'); })()`;
    // The longest may take a second line on the narrowest phone.
    const want = (width) => `+8kg in 2 months,true,true,true,true|10lb less help in 2 months,true,true,${width > 360},true|none|-2kg in 2 months,true,true,true,true`;
    for (const width of [1400, 390, 360]) {
      await t.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 821 }); await sleep(300);
      t.check(`${width}px wide: the line, then its words on one line below, then the picture`, await t.eval(drawn) === want(width) || console.log(await t.eval(drawn)));
      t.check(`${width}px wide: cards side by side are as tall`, await t.eval(`(() => { const rows = {}; document.querySelectorAll('.instruction-activities li').forEach((c) => { const r = c.getBoundingClientRect(); (rows[Math.round(r.top)] ??= new Set()).add(Math.round(r.height)); }); return Object.values(rows).every((h) => h.size === 1) && document.documentElement.scrollWidth <= innerWidth + 1; })()`));
      await t.shot(`trend-${width}`);
    }
    await t.cdp('Emulation.clearDeviceMetricsOverride');
    await t.eval(`(document.querySelector('.instruction-trend').click(), true)`);
    t.check('a tap on the line ticks the card, as anywhere on it', await t.eval(`document.querySelector('.instruction-check').checked`));
    // A group's address is the site's 404 page, which opens the app.
    const errors = t.errors.filter((e) => !/404 \(Not Found\)/.test(e)); t.check('no script errors', !errors.length || console.log(errors));
  },
  async phone(t) {
    await t.phone();
    await t.newUser();
    await sleep(500);
    for (const path of ['', 'log/', 'pantry/', 'activity/', 'activity/leg/', 'chart/', 'setting/plan/', 'setting/dri/', 'insight/']) {
      await t.open(path); await t.loaded(); await sleep(250);
      t.check(`/${path} has one size of field, as body text`, await t.eval(`[...document.querySelectorAll('input:not([type="checkbox"], [type="radio"], [type="file"]), select, textarea')].every((e) => getComputedStyle(e).fontSize === '13px')`));
      t.check(`/${path} has digits of one width`, await t.eval(`[...document.body.querySelectorAll('*')].every((e) => getComputedStyle(e).fontVariantNumeric === 'tabular-nums')`) || console.log(await t.eval(`[...document.body.querySelectorAll('*')].filter((e) => getComputedStyle(e).fontVariantNumeric !== 'tabular-nums').slice(0, 5).map((e) => e.outerHTML.slice(0, 120)).join(' | ')`)));
      t.check(`/${path} fits a phone`, await t.eval(`document.documentElement.scrollWidth <= innerWidth + 1`));
      await t.shot(`phone-${path.replace(/\W/g, '') || 'home'}`);
    }
    await t.open('setting/dri/'); await t.loaded();
    await t.set('#reference-age', '35');
    await t.eval(`($('#reference-sex').value = 'male', $('#reference-sex').dispatchEvent(new Event('change', { bubbles: true })), $('#reference-body .nutrient-name-cell').click(), $('#reference-table').scrollIntoView(), true)`);
    t.check('a tap on a DRI name opens its text', await t.eval(`shown('#reference-body .nutrient-sources')`));
    await t.shot('phone-dri-tap');
    await t.open(''); await t.loaded(); await sleep(250);
    t.check('the footer is wholly on a phone screen', await t.eval(`(() => { const r = $('.site-footer').getBoundingClientRect(); return shown('.site-footer') && r.bottom <= innerHeight + .5 && [...$('.site-footer').querySelectorAll('a')].every((a) => { const b = a.getBoundingClientRect(); return b.top >= r.top - .5 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth; }); })()`));
    t.check('the icons are five a row on a 390px phone, their names whole', await t.eval(`(() => { const tiles = [...document.querySelectorAll('.icon-tile')]; tiles[0].scrollIntoView({ block: 'center' }); const top = tiles[0].getBoundingClientRect().top; return tiles.filter((e) => Math.abs(e.getBoundingClientRect().top - top) < 1).length === 5 && tiles.every((e) => { const n = e.querySelector('.page-tile-title'); return n.offsetWidth <= e.clientWidth + 1 && n.offsetHeight < 24; }); })()`));
    await t.shot('phone-icons');
    t.check('a message on a phone is under the breadcrumb, in the middle', await t.eval(`(async () => { showToast('Saved'); await new Promise((r) => setTimeout(r, 900)); const m = $('#undo-toast').getBoundingClientRect(); const c = $('#health > .page-crumb').getBoundingClientRect(); return m.top >= c.bottom - 1 && m.top - c.bottom < 24 && Math.abs(m.left + m.right - innerWidth) < 4; })()`));
    t.check('the Progress bubble stays in its card from 0 to 100%', await t.eval(`(() => { const card = $('#body-mass-progress-meter'); const b = $('#body-mass-progress-meter-callout'); const was = [card.style.getPropertyValue('--meter-pct'), b.textContent]; b.textContent = '82.4 kg (82.9 kg avg)'; const box = card.getBoundingClientRect(); const ok = [0, 3, 50, 97, 100].every((p) => { card.style.setProperty('--meter-pct', p); const r = b.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right && document.documentElement.scrollWidth <= innerWidth; }); card.style.setProperty('--meter-pct', was[0]); b.textContent = was[1]; return ok; })()`));
    const tap = (q) => t.eval(`(() => { const e = $('${q}'); e.scrollIntoView({ block: 'center', behavior: 'instant' }); return new Promise((r) => setTimeout(() => { e.click(); r(true); }, 200)); })()`);
    const tapBox = `($('.chart-tooltip') && !$('.chart-tooltip').hidden ? $('.chart-tooltip').textContent : '')`;
    await tap('#today-status-eta-value');
    t.check('a tap on ETA shows its hover text, on screen', await t.eval(`/^Time to healthy mass/.test(${tapBox}) && (() => { const r = $('.chart-tooltip').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })()`));
    await t.shot('phone-tap-text');
    await t.click('#today-status-eta-value'); // in place: a scroll closes it too
    t.check('a second tap closes it', await t.eval(`${tapBox} === ''`));
    await tap('#today-status-eta-value'); await tap('[data-card="status"] h3');
    t.check('and so does a tap elsewhere', await t.eval(`${tapBox} === ''`));
    await t.eval(`(document.documentElement.dataset.theme = 'dark', true)`); await sleep(300);
    await t.shot('phone-icons-dark');
    await t.open('setting/plan/'); await t.loaded();
    await tap('label.formula-row[title]:has(#formula-neck) .formula-name');
    t.check('a tap on a Plan name explains it, without the keyboard', await t.eval(`/^Neck circumference/.test(${tapBox}) && document.activeElement.id !== 'formula-neck'`));
    await t.shot('phone-tap-plan');
    await tap('#formula-neck');
    t.check('its box still takes the tap', await t.eval(`${tapBox} === ''`));
    await tap('label:has(> input[value="lean-gain"])');
    t.check('a choice is still made, and explained', await t.eval(`$('input[value="lean-gain"]').checked && /surplus/.test(${tapBox})`));
    await t.click('#setting > .page-crumb .page-crumb-icon');
    // Another section, so a load of its own.
    await t.until(`location.pathname === '/' && !('routing' in document.documentElement.dataset) && typeof dashboardDataLoaded !== 'undefined' && dashboardDataLoaded`);
    t.check('the breadcrumb icon goes to the main page', await t.eval(`location.pathname === '/' && shown('.page-tile')`) || console.log(await t.eval(`location.href + ' ' + document.documentElement.outerHTML.slice(0, 300) + $('.page-tile')?.outerHTML`)));
    t.check('no section bar on a phone', await t.eval(`!shown('#main-nav')`));
    // The box may wrap a little sooner or later than the mirror behind it, as on iOS: each line's row has to be as tall as the box itself draws it.
    await t.open('meal/add/'); await t.loaded(); await t.until(`shown('#physique-consumption')`);
    const uneven = await t.eval(`(async () => {
      const box = $('#physique-consumption'), card = $('#physique-calc-breakdown'), style = document.head.appendChild(document.createElement('style')), bad = [];
      const lines = ['450g Ground Beef', '170g Onion', '78g Tomato Paste', '221g Mushroom', '10g Garlic', '100g Boneless Skinless Chicken Breast'];
      for (const [mirror, own] of [[0, 0], [3, 0], [0, 3], [9, 0], [0, 9]]) for (const width of [112, 116, 120, 124, 128, 132, 140, 160]) {
        style.textContent = '#physique-calc-breakdown .line-box { width: ' + width + 'px } #physique-calc-breakdown .line-mirror { padding-inline: ' + (8 + mirror) + 'px !important } #physique-calc-breakdown .line-box textarea { padding-inline: ' + (8 + own) + 'px !important }';
        box.value = lines.join('\\n'); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const rows = [...card.querySelectorAll('tbody tr')].map((r) => r.getBoundingClientRect().height), left = [...card.querySelectorAll('.line-mirror > div')].map((r) => r.getBoundingClientRect().height);
        // The box's own height for the first n lines.
        const copy = box.cloneNode(); copy.removeAttribute('id'); copy.style.cssText = 'height: 0; visibility: hidden'; box.after(copy);
        lines.forEach((_, i) => { copy.value = lines.slice(0, i + 1).join('\\n'); const sum = (all) => all.slice(0, i + 1).reduce((a, b) => a + b, 0); if (Math.abs(copy.scrollHeight - sum(rows)) > 2 || Math.abs(copy.scrollHeight - sum(left)) > 2) bad.push([mirror, own, width, lines[i], copy.scrollHeight, sum(rows)].join(' ')); });
        copy.remove();
      }
      style.remove(); box.value = ''; return bad; })()`);
    t.check('every ingredient keeps a row of its own however the box wraps', !uneven.length || console.log(uneven.length, uneven.slice(0, 4)));
  },
  async paper(t) {
    await t.cdp('Page.navigate', { url: `${SITE}paper/` });
    await t.until(`document.querySelectorAll('.toc a').length > 20 && Number($('#formula-ein')?.value) > 1000`);
    t.check('its contents fill the app sidebar', await t.eval(`shown('#side-nav') && $('.toc a').classList.contains('side-nav-page') && getComputedStyle($('#side-nav')).position === 'fixed'`));
    t.check('its title heads the paper', await t.eval(`(() => { const h = $('#sheet-root').firstElementChild; return h.matches('h1.paper-title') && h.textContent.startsWith('Engineering Human Metabolism') && shown('.paper-title') && getComputedStyle($('#sheet-root')).fontSize === '15px'; })()`));
    t.check('its abstract is 150 to 250 words, with no citations', await t.eval(`(() => { const p = [...document.querySelectorAll('.sheet > h2')].find((h) => h.textContent === 'Abstract').nextElementSibling; const words = p.textContent.trim().split(/\\s+/).length; return p.matches('p') && words >= 150 && words <= 250 && !p.querySelector('a') && !p.textContent.includes('\\\\'); })()`));
    const crumbStays = `(async () => { const c = $('.page-crumb'); const top = () => Math.round(c.getBoundingClientRect().top); const pad = c.parentElement.appendChild(document.createElement('div')); pad.style.cssText = 'height: 3000px; flex: none'; const at = top(); scrollTo(0, 600); await new Promise((r) => setTimeout(r, 200)); const ok = scrollY > 300 && top() === at && c.contains(document.elementFromPoint(c.querySelector('.page-crumb-current').getBoundingClientRect().x + 5, at + 12)) && /gradient/.test(getComputedStyle(c, '::before').borderImageSource); pad.remove(); scrollTo(0, 0); return ok; })()`;
    const crumbIcon = `$('.page-crumb').firstElementChild.matches('.page-crumb-icon') && $('.page-crumb-icon img').naturalWidth > 0`;
    t.check('its breadcrumb has the icon, and stays at the top while the page scrolls', await t.eval(crumbIcon) && await t.eval(crumbStays));
    const sidebar = `$('.side-nav').getBoundingClientRect().right > 0 && getComputedStyle($('.side-nav')).visibility === 'visible'`;
    await t.click('.page-crumb-icon'); await t.until(`!(${sidebar})`); await t.click('.page-crumb-icon'); await t.until(sidebar);
    t.check('its icon opens and closes the sidebar, as in the app', await t.eval(`location.pathname === '/paper/'`));
    t.check('it calls the system single-output throughout', await t.eval(`!/multi-output|MIMO/i.test($('#sheet-root').textContent) && $('#sheet-root').textContent.match(/\\(MISO\\)/g).length === 2`));
    t.check('the plan calculator hides the phase history and the buttons that need a sheet', await t.until(`$('#plan-calculator #phase-history')?.hidden && $('#plan-calculator #formula-save-btn').hidden`).then(() => true, () => false));
    t.check('three appendices, part of the page', await t.eval(`document.querySelectorAll('.appendix-heading').length === 3 && ['plan', 'dri', 'day'].every((id, i) => document.querySelectorAll('.appendix-heading')[i].compareDocumentPosition($('#' + id + '-calculator')) & 4) && [...document.querySelectorAll('.toc a')].at(-1).textContent.includes('Appendix C') && !$('iframe') && !!$('#sheet-root #formula-ein')`));
    await t.shot('paper');
    t.check('Section 6 covers every nutrient DRI does', await t.eval(`['Essential Amino Acid', 'Essential Fatty Acid', 'Water', 'Vitamin', 'Mineral'].every((s) => [...document.querySelectorAll('.sheet h3')].some((h) => h.textContent === s + ' Requirements')) && !/\\\\(ref|cite|eqref|label)|undefined/.test($('#sheet-root').innerText)`));
    t.check('references are numbered in the order they are cited', await t.eval(`(() => {
      const items = [...document.querySelectorAll('.ref-item')].map((p) => p.id);
      const cited = [...new Set([...document.querySelectorAll('.sheet > :is(p, figure, dl) a[href^="#ref_"]')].map((a) => a.hash.slice(1)))];
      return items.length > 30 && items.join() === cited.join() && !/undefined/.test($('#sheet-root').textContent);
    })()`));
    t.check('the glossary defines every subscript in the equations', await t.eval(`(() => {
      const defined = [...document.querySelectorAll('.glossary dt')].map((dt) => dt.textContent);
      const missing = [...document.querySelectorAll('.eqn-body sub')].flatMap((s) => s.textContent.split(',')).filter((s) => s !== '10' && !defined.includes(s));
      return !missing.length || console.log(missing.join());
    })()`));
    // Its tables must hold the calculator's own figures.
    t.check('and its tables agree with the calculator', await t.eval(`(() => {
      const number = (text) => Number(text.replaceAll(',', ''));
      const group = (key) => REFERENCE_GROUPS.findIndex((g) => g.key === key);
      const columns = (id, keys, skip) => [...document.querySelectorAll('#' + id + ' tbody tr')].map((tr) => {
        const cells = [...tr.cells].map((c) => c.textContent);
        const row = REFERENCE_NUTRIENTS.flatMap((s) => s.rows).find((r) => r.label === cells[0].replace('*', ''));
        const amounts = keys.every((pair, i) => { const given = cells[i + skip].split('/').map(number); return pair.every((k, j) => row.amounts[group(k)] === (given[j] ?? given[0])); });
        const upper = skip === 1 || (row.upper ? number(cells.at(-1).match(/^[\\d,.]+/)[0]) === row.upper[4] : cells.at(-1) === '—');
        return amounts && upper && (skip === 1 || (cells[1] === row.unit && cells[0].endsWith('*') === (row.basis === 'AI'))) || console.log(cells.join());
      });
      const adult = [['m19'], ['m31'], ['m51'], ['m71'], ['f19'], ['f31'], ['f51'], ['f71'], ['p19', 'p31'], ['l19', 'l31']];
      const all = [...columns('tab_vitamins', adult, 2), ...columns('tab_minerals', adult, 2), ...columns('tab_amino', [['m19', 'f71'], ['p19', 'p31'], ['l19', 'l31']], 1)];
      return all.length === 35 && all.every((ok) => ok === true);
    })()`));
    for (const id of ['tab_amino', 'tab_vitamins', 'tab_minerals', 'eqn_caffeine', 'references', 'introduction', 'literature-review', 'conclusion', 'real-time-macronutrient-calculation', 'reference-expression', 'appendix-dietary-reference-intakes', 'appendix-daily-intake-and-activity']) { await t.eval(`($('#${id}').scrollIntoView(), true)`); await sleep(200); await t.shot(`paper-${id}`); }
    t.check('its sources are listed once, in References', await t.eval(`!shown('#reference-sources') && ![...document.querySelectorAll('#dri-calculator h3')].some((h) => h.textContent === 'Sources' && h.offsetParent)`));
    const before = await t.eval(`Number($('#formula-ein').value)`);
    await t.click('input[name="formula-solve-for"][value="EIN"]');
    await t.set('#formula-weekly-loss', '-0.1');
    t.check('the plan recalculates: a slower loss, more to eat', await t.eval(`Number($('#formula-ein').value) > ${before}`));
    const reference = (name, end = 'amount') => t.eval(`Number($('#reference-body tr[data-nutrient="${name}"] input[data-end="${end}"]').value)`);
    t.check('DRI takes the plan\'s person, lean mass and intake', await t.eval(`document.querySelectorAll('#reference-body tr[data-nutrient]').length > 40 && $('#reference-tei').value === $('#formula-ein').value && $('#reference-body-mass').value === $('#formula-body-mass-smooth').value && Number($('#reference-lbm').value) > 40`));
    const [fat, protein, iron] = [await reference('Total lipid (fat)'), await reference('Protein'), await reference('Iron, Fe')];
    await t.set('#formula-weekly-loss', '-0.5');
    t.check('its bands follow the plan', await reference('Total lipid (fat)') < fat && await t.eval(`$('#reference-tei').value === $('#formula-ein').value`));
    await t.set('#reference-body-mass', '95');
    t.check('a body mass typed in DRI reaches the plan', await t.eval(`$('#formula-body-mass-smooth').value === '95'`) && await reference('Protein') > protein);
    await t.eval(`($('#reference-sex').value = 'female', $('#reference-sex').dispatchEvent(new Event('change', { bubbles: true })), true)`);
    t.check('and so does sex, which sets iron', await t.eval(`$('#formula-sex').value === 'female'`) && await reference('Iron, Fe') > iron);
    await t.eval(`($('#reference-sex').value = 'male', $('#reference-sex').dispatchEvent(new Event('change', { bubbles: true })), true)`);
    await t.until(`Number($('#physique-calories-in').value) > 500 && !$('#physique-activity-breakdown').hidden`);
    t.check('the day adds up its foods and exercises', true);
    const gap = (name) => t.eval(`[...document.querySelectorAll('#physique-micro-gaps .widget-row')].find((r) => r.firstChild.textContent.includes('${name}'))?.lastChild.textContent ?? ''`);
    t.check('and shows its Micronutrient Gaps', await t.eval(`shown('#physique-micro-gaps') && document.querySelectorAll('#physique-micro-gaps .widget-row').length > 0`));
    await t.set('#reference-body tr[data-nutrient="Calcium, Ca"] input[data-end="amount"]', '4321'); // more than any sample day holds
    t.check('against the DRI amounts on screen', (await gap('Calcium')).endsWith('/ 4,321 mg'), await gap('Calcium'));
    await t.click('#reference-reset-btn');
    t.check('which Reset brings back', !(await gap('Calcium')).endsWith('/ 4,321 mg'));
    t.check('nothing goes to Google or into the browser', await t.eval(`!window.__requests.length && !Object.keys(localStorage).length`));
    for (const [selector, name] of [['.appendix-heading', 'plan'], ['#dri-calculator', 'dri'], ['#reference-table', 'dri-table'], ['#physique-form', 'day'], ['#physique-derived', 'day-gaps'], ['#fig_casebodymass', 'case'], ['#fig_casemacronutrients', 'case-macros']]) {
      await t.eval(`($('${selector}').scrollIntoView(), true)`);
      await sleep(400);
      await t.shot(`paper-${name}`);
    }
    await t.eval(`(document.documentElement.dataset.theme = 'dark', document.querySelector('.mtc-figure').scrollIntoView(), true)`);
    await sleep(300);
    await t.shot('paper-dark');
    t.check('the sample day is priced in full', await t.eval(`['Seeded Multigrain Bread', 'Ultrafiltered Skim Milk', 'Chocolate', 'Egg'].every((n) => $('#physique-breakdown-table, #day-calculator').innerText.includes(n)) && Number($('#physique-calories-in').value) > 900`));
    await t.set('#physique-consumption', '100g Salmon\n50g Dragon Fruit');
    await t.click('#physique-calc-btn');
    await t.until(`/sample's foods: 50g Dragon Fruit/.test(document.body.innerText)`);
    t.check('a food outside the sample is named, with no word of an AI key', await t.eval(`!/API_KEY/.test(document.body.innerText)`));
    await t.phone();
    await t.eval(`(scrollTo(0, 0), $('#contents-btn').click(), true)`);
    await sleep(300);
    t.check('a phone opens the contents, and fits', await t.eval(`shown('.toc a') && document.documentElement.scrollWidth <= innerWidth + 1`));
    await t.shot('paper-phone');
    await t.cdp('Page.navigate', { url: `${SITE}privacy/` }); await t.until(`location.pathname === '/privacy/' && document.readyState === 'complete'`);
    t.check('and so does Privacy', await t.eval(crumbIcon) && await t.eval(crumbStays));
    await t.click('.page-crumb-icon'); await t.until(`location.pathname === '/'`);
    t.check('its icon goes home on a phone', true);
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  // Paper and Privacy: the app's breadcrumb, bottom bar and account circle.
  async plain(t) {
    const bar = `(() => { const b = $('.action-bar').getBoundingClientRect(); const x = $('.action-bar > .modal-close').getBoundingClientRect(); const a = $('.header-actions').getBoundingClientRect(); return getComputedStyle($('.action-bar')).position === 'fixed' && innerHeight - b.bottom < 40 && b.right - x.right < 20 && a.left - b.left < 20 && Math.abs((a.top + a.bottom) - (b.top + b.bottom)) < 6; })()`;
    const crumb = `shown('.page-crumb') && getComputedStyle($('.page-crumb')).visibility === 'visible'`;
    const go = async (path, ready = 'true') => { await t.cdp('Page.navigate', { url: SITE + path }); await t.until(`location.href === ${JSON.stringify(SITE + path)} && document.readyState === 'complete' && ${ready}`); };
    const paperReady = `document.querySelectorAll('.toc a').length > 20`;
    const place = `(() => { const c = $('.page-crumb').getBoundingClientRect(); const b = $('.action-bar').getBoundingClientRect(); return [c.top, b.left, b.top, b.width, b.height].map(Math.round).join(); })()`;
    // How each load came in: its move, and whether it held the last page until it was built.
    await t.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('pagereveal', () => setTimeout(() => { const d = document.documentElement.dataset; window.__arrival = [d.move, 'moveWait' in d, !!document.querySelector('.page-crumb')].join(); }))` });
    await t.open('');
    t.check('the home bar holds only what has no tile', await t.eval(`[...document.querySelectorAll('.hub-actions > a')].map((a) => a.dataset.quick).join() === 'today'`));
    const home = await t.eval(`(() => { const b = $('.action-bar').getBoundingClientRect(); return [$('#health > .page-crumb').getBoundingClientRect().top, b.left, b.top, b.width, b.height].map(Math.round).join(); })()`);
    // From the app, by its tile: the breadcrumb must not wait for the text, nor a failsafe.
    await t.click('.page-tile[data-quick="paper"]');
    await t.until(`location.pathname === '/paper/' && !!$('.action-bar')`);
    await t.until(`!('move' in document.documentElement.dataset) && ${crumb}`, 4000);
    t.check('from the app, the paper\'s breadcrumb is there as the page lands', true);
    await t.until(paperReady);
    t.check('its breadcrumb and bar are where the app\'s are', await t.eval(place) === home || console.log(home, await t.eval(place)));
    for (const [path, ready] of [['paper/', paperReady], ['privacy/', 'true'], ['copyright/', 'true']]) {
      await go(path, ready);
      t.check(`${path} has the bar: 🔑 at the left, ❌ at the right`, await t.eval(`${bar} && ${crumb} && shown('#signin-btn') && !shown('#account-menu')`));
      await t.shot(`plain-${path.replaceAll('/', '')}`);
    }
    t.check('the breadcrumb is one colour, link or not', await t.eval(`new Set([...document.querySelectorAll('.page-crumb > a:not(.page-crumb-icon), .page-crumb-current')].map((e) => getComputedStyle(e).color)).size === 1`));
    await t.click('.action-bar .modal-close'); await t.until(`location.pathname === '/'`);
    t.check('❌ on Copyright goes home', true);
    await t.until(`window.__arrival && !('move' in document.documentElement.dataset) && shown('.page-tile')`);
    t.check('up a level, holding Copyright on screen until the home page is built', await t.eval(`/^up,(true,|false,true)/.test(__arrival)`) || console.log(await t.eval('__arrival')));
    for (const path of ['', 'paper/', 'privacy/', 'copyright/']) {
      await go(path, path === 'paper/' ? paperReady : `!!$('.site-footer')`);
      t.check(`© on ${path || 'the home page'} leads to Copyright`, await t.eval(`(() => { const a = $('.site-footer a'); return a.textContent === '©' && new URL(a.href).pathname === '/copyright/'; })()`));
    }
    const words = readFileSync(join(ROOT, 'LICENSE'), 'utf8').replace(/\s+/g, '');
    t.check('Copyright shows LICENSE word for word', await t.eval(`$('#licence').textContent.replace(/\\s+/g, '')`) === words);
    await go('paper/', paperReady); await t.click('.site-footer a[href="../privacy/"]');
    await t.until(`location.pathname === '/privacy/' && !!window.__arrival`);
    t.check('Paper to Privacy is sideways, as pages on one level are', await t.eval(`__arrival.startsWith('sideways,false')`) || console.log(await t.eval('__arrival')));
    await go('paper/', paperReady);
    const sidebar = `getComputedStyle($('.side-nav')).visibility === 'visible'`;
    await t.click('#contents-btn'); await t.until(`!(${sidebar})`); await t.click('#contents-btn'); await t.until(sidebar);
    t.check('📑 hides and shows the sidebar on a wide screen', true);
    // Only the leaving is stopped: the address it would go to is read instead.
    await t.eval(`(window.redirectForToken = (o) => { window.asked = o; return true; }, true)`);
    await t.click('#signin-btn');
    t.check('🔑 signs in by the app\'s root, and comes back', await t.eval(`asked.silent === false && APP_ROOT_URL === ${JSON.stringify(SITE)}`));
    await t.phone(); await go('paper/', paperReady);
    await t.eval(`($('#conclusion').scrollIntoView({ behavior: 'instant' }), true)`); await sleep(300);
    await t.click('#contents-btn'); await sleep(200);
    t.check('scrolled down a phone, 📑 opens the list at the section being read', await t.eval(`scrollY > 1000 && ${bar} && (() => { const l = $('.toc').getBoundingClientRect(); const a = $('.toc a.active').getBoundingClientRect(); return a.top >= l.top && a.bottom <= l.bottom && l.bottom < $('.action-bar').getBoundingClientRect().top; })() && document.documentElement.scrollWidth <= innerWidth + 1`));
    await t.shot('plain-contents-phone');
    await t.click('.toc a[href="#introduction"]');
    await t.until(`!shown('.toc') && location.hash === '#introduction' && Math.abs($('#introduction').getBoundingClientRect().top) < 200`);
    t.check('and a section in it is jumped to, closing the list', true);
    await t.click('#contents-btn'); await t.eval(`(document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), true)`);
    t.check('Esc closes it', await t.eval(`!shown('.toc')`));
    // Signed in, in the app: the same account here.
    await t.newUser(); await go('privacy/');
    t.check('signed in, the account circle takes the key\'s place', await t.eval(`${bar} && !shown('#signin-btn') && shown('#account-menu-btn')`));
    await t.click('#account-menu-btn'); await sleep(100);
    t.check('and opens its menu', await t.eval(`shown('#signout-btn') && shown('#open-sheet-btn')`));
    await t.shot('plain-account-phone');
    await go('paper/', `${paperReady} && Number($('#formula-ein')?.value) > 1000`);
    t.check('the paper\'s calculators work signed in too', await t.eval(`shown('#account-menu-btn')`));
    await t.click('#account-menu-btn'); await t.click('#signout-btn'); await t.until(`shown('#signin-btn')`);
    t.check('signing out here signs out of the app', await t.eval(`!localStorage.getItem('health_token') && !localStorage.getItem('health_spreadsheet_id')`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  // One workout card logged: rest, beep, set, rest, beep.
  async rest(t) {
    await t.newUser();
    await t.open('log/add/'); await t.loaded(); await t.set('#physique-body-mass', '80');
    await t.eval(`($('#physique-form').requestSubmit(), true)`); await t.until(`physiqueBodyMassKgFromLog() === 80`);
    await t.open('activity/push/'); await t.loaded(); await t.until(`document.querySelectorAll('.instruction-activities li').length > 3`);
    t.errors.splice(0, t.errors.length, ...t.errors.filter((e) => !/404 .*push/.test(e))); // the address has no file: 404.html answers it
    t.check('every figure loads', await t.eval(`(async () => {
      const paths = [...new Set(allActivities.map((a) => a.image).filter(Boolean))];
      const found = await Promise.all(paths.map((path) => fetch(path, { method: 'HEAD' }).then((r) => r.ok)));
      return paths.length > 30 && found.every(Boolean);
    })()`));
    t.check('an activity\'s Time per Unit times its reps and steps, else Setting\'s pace', await t.eval(`(() => {
      const press = activityByName('Chest Press machine'); const line = { type: 'reps', reps: 10, name: press.name }; const before = activeSecondsForNoteLine(line);
      press.unitSec = 2; const own = activeSecondsForNoteLine(line); const set = setSeconds(press); const steps = activeSecondsForNoteLine({ type: 'steps', steps: 1000, name: press.name }); press.unitSec = null;
      return before === 10 * workoutRepSec() && own === 20 && set === 20 && steps === 2000 && activityFromSheetRow(['', '', 'X', 'step', '1000 step', '', 3, '', '', '', 0.525], 0).unitSec === 0.525;
    })()`));
    t.check('the form saves it, typed as "3 sec"', await t.eval(`(async () => {
      const press = activityByName('Chest Press machine'); openActivityForm(press); $('#activity-unit-sec').value = '0'; const zero = readActivityFormFields().ok;
      $('#activity-unit-sec').value = '3 sec'; const { ok, values } = readActivityFormFields(); await saveActivityFormFields(values); closeActivityForm(); await initActivities(true);
      const saved = activityByName('Chest Press machine').unitSec; openActivityForm(activityByName('Chest Press machine')); const shows = $('#activity-unit-sec').value; closeActivityForm();
      return !zero && ok && saved === 3 && shows === '3 sec' && activityByName('Chest Press machine').weeklyDesired === press.weeklyDesired;
    })()`));
    const parsedLoads = await t.eval(`['30x Leg Press @+110lb', '30x Leg Press @ 110 lbs', '24x Pull Up @-40lb', '30x Leg Press @~+90lb', '30x Curl @+12.5kg', '6000step Walk', '3x10 Leg Press @20kg', '30x Leg Press @heavy'].map((l) => parseWorkoutNoteLines(l).map((p) => p.name + '|' + loadText(p.load)).join())`);
    t.check('a line carries its load, tidied, and an @ that is no load is left unread', parsedLoads.join(';') === 'Leg Press|+110lb;Leg Press|+110lb;Pull Up|-40lb;Leg Press|~+90lb;Curl|+12.5kg;Walk|;Leg Press|+20kg;' || console.log(parsedLoads));
    t.check('the same load sums, another stays its own line', await t.eval(`combineWorkoutText('10x Leg Press @+110lb\\n20x Leg Press @110 lb\\n10x Leg Press @+120lb\\n10x Leg Press').text`) === '30x Leg Press @+110lb\n10x Leg Press @+120lb\n10x Leg Press');
    t.check('a load leaves the calories alone', await t.eval(`estimateWorkoutActivity('30x Leg Press @+110lb', 80).calories === estimateWorkoutActivity('30x Leg Press', 80).calories && estimateWorkoutActivity('30x Leg Press @+110lb', 80).perLine[0].source === 'table'`));
    t.check('a rename keeps the day\'s load', await t.eval(`renamedWorkoutLine('30x Leg Press @+90lb', 'Press')`) === '30x Press @+90lb');
    t.check('repricing keeps loads and unread lines', await t.eval(`(() => { const day = {}; repriceWorkoutDay(day, '30x Leg Press @+90lb\\nsome stretching', 80); return day.workout; })()`) === '30x Leg Press @+90lb\nsome stretching');
    t.check('a dumbbell counts each side unless set', await t.eval(`loadIsEachSide({ group: 'Dumbbell', name: 'Curl', loadCountsAs: '' }) && !loadIsEachSide({ group: 'Dumbbell', name: 'Curl', loadCountsAs: 'Total' }) && !loadIsEachSide({ group: 'Leg', name: 'Leg Press', loadCountsAs: '' }) && loadIsEachSide({ group: 'Leg', name: 'Leg Press', loadCountsAs: 'Each side' })`));
    t.check('the form saves Load and Load Counts As, and the card\'s line takes the load', await t.eval(`(async () => {
      openActivityForm(activityByName('Chest Press machine')); $('#activity-weight').value = '45 lb'; $('#activity-load-counts-as').value = 'Each side';
      await saveActivityFormFields(readActivityFormFields().values); closeActivityForm(); await initActivities(true);
      const a = activityByName('Chest Press machine'); openActivityForm(a); const shows = $('#activity-load-counts-as').value; closeActivityForm(); renderInstructionList();
      return a.weight === '45 lb' && a.loadCountsAs === 'Each side' && shows === 'Each side' && plannedWorkoutLine(a) === '30x Chest Press machine @+45lb';
    })()`));
    // The clock is moved on by hand; each beep is counted, then sounded for real.
    await t.eval(`(window.ahead = 0, window.realNow = Date.now.bind(Date), Date.now = () => realNow() + ahead, window.beeps = 0, window.realBeeps = restBeeps, window.restBeeps = (left) => { beeps += 1; realBeeps(left); window.toneCount = restTones.length; window.silentIn = left; }, true)`);
    await t.eval(`(window.buzzes = [], navigator.vibrate = (pattern) => buzzes.push(JSON.stringify(pattern)), true)`);
    const card = (name) => `[...document.querySelectorAll('.instruction-check')].find((c) => c.dataset.name === '${name}')`;
    const plan = await t.eval(`(({ quantity, restSec }) => ({ ...quantity, restSec }))(activityByName('Chest Press machine'))`);
    t.check('the card is 3 x 10 with 90 sec rest', plan.sets === 3 && plan.reps === 10 && plan.restSec === 90 || console.log(plan));
    await t.eval(`(${card('Chest Press machine')}.click(), true)`);
    // As a real tap, or the browser allows no sound.
    t.check('the group page shows its 📝', await t.eval(`shown('.action-bar > #guide-log-btn') && !$('#guide-log-btn').disabled`));
    await t.cdp('Runtime.evaluate', { expression: `document.getElementById('guide-log-btn').click()`, userGesture: true });
    await t.until(`shown('.action-bar #rest-timer-btn')`);
    const reads = (icon, set) => t.eval(`(() => { const [time, label] = [...$('#rest-timer-btn').children].map((e) => e.textContent); const n = Number(time.split(' ')[1]); return time.startsWith('${icon}') && label === 'Set ${set}/3' && n; })()`);
    let left = await reads('⏱️', 2);
    t.check('saved, the bar counts the rest down from 90', left > 85 && left <= 90 && await t.eval(`/30x Chest Press machine @\\+45lb/i.test(todaysLoggedWorkoutText()) && isLoggedToday({ name: 'Chest Press machine', weight: '45 lb' }) && !isLoggedToday({ name: 'Chest Press machine', weight: '50 lb' }) && beeps === 0 && restAudio.state === 'running'`) || console.log(left, await t.eval('restAudio.state')));
    await t.shot('rest-timer');
    await sleep(1300);
    t.check('second by second', await reads('⏱️', 2) < left);
    const later = async (sec) => { await t.eval(`(ahead += ${sec} * 1000, true)`); await sleep(400); };
    // Music on before the beep: random, silent under the beep, then back.
    t.check('🎵 waits in the group page\'s bar', await t.eval(`shown('.action-bar > #gym-music-btn') && $('#gym-music-btn').textContent === '🎵'`));
    await t.cdp('Runtime.evaluate', { expression: `document.getElementById('gym-music-btn').click()`, userGesture: true });
    await t.until(`musicPlayer.currentTime > 0.3`);
    t.check('a tap plays a song of the folder', await t.eval(`!musicPlayer.paused && $('#gym-music-btn').textContent === '⏸️' && musicSongs.length >= 20 && musicSongs.includes(musicSong) && musicPlayer.src.endsWith(musicSong.file) && musicPlayer.volume === 1`));
    await t.shot('gym-music');
    await t.eval(`(window.volumes = [], window.volumeLog = setInterval(() => volumes.push([beeps, musicPlayer.volume, musicPlayer.muted]), 20), true)`);
    // To 3.1 s before zero, as the beeps are set at 3.25.
    await t.eval(`(ahead += restTimer.phases[restTimer.at].endsAt - Date.now() - 3100, true)`); await t.until(`$('#rest-timer-btn').textContent.startsWith('💪')`); left = await reads('💪', 2);
    t.check('three beeps, set early enough for the first to sound', await t.eval(`toneCount === 3 && silentIn > 2 && silentIn <= 3.25`));
    await sleep(2200);
    t.check('it is silent under the beeps, then back to full', await t.eval(`(clearInterval(volumeLog), volumes.filter(([n, v, m]) => n === 1 && v === 0 && m).length > 80 && volumes.every(([n, v]) => n === 1 || v === 1) && musicPlayer.volume === 1 && !musicPlayer.muted && !musicPlayer.paused)`));
    t.check('the phone vibrates with the three beeps', await t.eval(`buzzes.at(-1) === '[150,850,150,850,600]'`) || console.log(await t.eval('buzzes')));
    t.check('it beeps once per rest, then waits out the set: 10 reps, 30 sec', await t.eval('beeps') === 1 && left > 27 && left <= 30 || console.log(left));
    await later(left); left = await reads('⏱️', 3);
    t.check('then the second rest, with no beeps of its own', await t.eval('beeps') === 1 && left > 86 && left <= 90 || console.log(left));
    await t.eval(`(document.querySelector('#activity-instruction-close-btn').click(), true)`); await sleep(600);
    await t.eval(`(document.querySelector('.page-crumb a[href=""], .page-crumb a')?.checkVisibility(), true)`);
    t.check('it stays in the bar of the page after', await t.eval(`shown('.action-bar > #rest-timer-btn') && document.querySelectorAll('.rest-timer').length === 1`));
    t.check('so does the music, and a tap there pauses it', await t.eval(`(() => { const there = shown('.action-bar > #gym-music-btn'); $('#gym-music-btn').click(); return there && musicPlayer.paused && !musicOn && $('#gym-music-btn').textContent === '🎵'; })()`));
    // The phone's own controls, called as the lock screen would.
    await t.eval(`(window.keys = {}, navigator.mediaSession.setActionHandler = (k, f) => { keys[k] = f; }, initLockScreen(), true)`);
    await t.cdp('Runtime.evaluate', { expression: `keys.play()`, userGesture: true }); await t.until(`musicOn && musicPlayer.currentTime > 0`);
    t.check('the lock screen counts the rest down over the music', await t.eval(`(({ title, artist, album }) => /^⏱️ \\d+ · Rest before set 3\\/3$/.test(title) && artist === 'Chest Press machine' && album === musicSong.title)(navigator.mediaSession.metadata)`) || console.log(await t.eval(`navigator.mediaSession.metadata.title`)));
    const song = await t.eval(`musicSong.file`);
    await t.eval(`(keys.nexttrack(), true)`); await t.until(`!musicPlayer.paused && musicSong.file !== '${song}'`);
    await t.eval(`(keys.previoustrack(), true)`);
    t.check('its ⏭ and ⏮ change the song', await t.until(`!musicPlayer.paused && musicSong.file === '${song}'`).then(() => true, () => false));
    await t.eval(`(window.sameDocument = true)`); await t.click('#side-nav a[data-section="setting"][data-route="plan"]');
    await t.until(`location.pathname === '/setting/plan/' && shown('#health-plan-panel')`); await sleep(1500);
    t.check('the music plays on in Setting', await t.eval(`window.sameDocument && !musicPlayer.paused && shown('.action-bar > #gym-music-btn')`));
    // Paper, Privacy and Copyright open over the app, which plays on.
    const framed = (path) => t.until(`location.pathname === '/${path}' && plainFrame?.contentDocument?.readyState === 'complete' && plainFrame.contentWindow.location.pathname === '/${path}' && 'plainPage' in document.documentElement.dataset`).then(() => true, () => false);
    const playsOn = `window.sameDocument && !musicPlayer.paused`;
    const inFrame = `plainFrame.contentDocument`;
    await t.click('.site-footer a[href="paper/"]');
    t.check('the music plays on in Paper, with its button and the timer in Paper\'s bar', await framed('paper/') && (await sleep(1300), true) && await t.eval(`${playsOn} && /^Paper/.test(document.title) && ['.gym-music', '.rest-timer'].every((q) => ${inFrame}.querySelectorAll('.action-bar > ' + q).length === 1 && !document.querySelector(q))`) || console.log(await t.eval(`[location.pathname, musicPlayer.paused, document.title, ${inFrame}?.querySelector('.action-bar')?.innerText].join()`)));
    await t.until(`${inFrame}.querySelectorAll('.toc a').length > 20`); await t.shot('paper-music');
    await t.eval(`(window.steps = history.length, ${inFrame}.querySelector('.toc a[href="#introduction"]').click(), true)`); await sleep(300);
    t.check('a section in it is an address, not a step back', await t.eval(`location.hash === '#introduction' && history.length === steps && Math.abs(${inFrame}.querySelector('#introduction').getBoundingClientRect().top) < 200`));
    await t.eval(`(${inFrame}.querySelector('.site-footer a[href="../privacy/"]').click(), true)`);
    t.check('and on in Privacy', await framed('privacy/') && await t.eval(playsOn));
    await t.eval(`(history.back(), true)`);
    t.check('Back is Paper', await framed('paper/') && await t.eval(playsOn));
    await t.eval(`(history.back(), true)`);
    t.check('and Back again the page under it', await t.until(`location.pathname === '/setting/plan/' && !plainFrame && !document.querySelector('iframe.plain-frame') && shown('#health-plan-panel') && ${playsOn} && shown('.action-bar > #gym-music-btn')`).then(() => true, () => false) || console.log(await t.eval(`[location.href, !!plainFrame, document.querySelectorAll('iframe.plain-frame').length, shown('#health-plan-panel'), ${playsOn}, !!$('.action-bar > #gym-music-btn'), history.length].join()`)));
    await t.eval(`(history.forward(), true)`); await framed('paper/');
    await t.eval(`(${inFrame}.querySelector('.action-bar > .modal-close').click(), true)`);
    t.check('❌ goes home, still playing', await t.until(`location.pathname === '/' && !plainFrame && shown('.page-tile') && ${playsOn}`).then(() => true, () => false));
    await sleep(800); await t.eval(`(history.back(), true)`); await framed('paper/'); await t.eval(`(history.back(), true)`);
    await t.until(`location.pathname === '/setting/plan/' && !plainFrame && shown('#health-plan-panel')`); await sleep(800);
    await t.eval(`(history.back(), true)`);
    t.check('and Back is Activity again', await t.until(`location.pathname === '/activity/' && shown('#workout-plan-panel') && window.sameDocument && !musicPlayer.paused`).then(() => true, () => false));
    await sleep(500);
    t.check('with one timer and one music button still', await t.eval(`document.querySelectorAll('.rest-timer').length === 1 && document.querySelectorAll('.gym-music').length === 1`));
    await t.eval(`(keys.pause(), true)`);
    t.check('its ⏸ pauses, and Activity keeps 🎵', await t.eval(`musicPlayer.paused && navigator.mediaSession.playbackState === 'paused' && !/⏱️/.test(navigator.mediaSession.metadata.title) && $('#gym-music-btn').textContent === '🎵'`));
    t.check('after a failed load, the next tap reads the song list afresh', await t.eval(`(async () => { stopMusicFor('a test'); const cleared = musicSongs === null; await toggleGymMusic(); const again = musicOn && musicSongs.length >= 20; pauseGymMusic(); return cleared && again; })()`));
    t.check('every song plays once before any repeats, and none twice in a row', await t.eval(`(() => { musicQueue = []; const run = Array.from({ length: musicSongs.length * 20 }, () => (musicSong = nextSong()).file); return run.every((s, i) => s !== run[i - 1]) && new Set(run.slice(0, musicSongs.length)).size === musicSongs.length && run.slice(0, musicSongs.length).join() !== run.slice(musicSongs.length, 2 * musicSongs.length).join(); })()`));
    // To half a second past zero, however long the checks above took.
    await t.eval(`(ahead += restTimer.phases[restTimer.at].endsAt - Date.now() + 500, true)`); await t.until(`!restTimer`);
    t.check('woken late, only the last beep sounds', await t.eval('toneCount === 1'));
    t.check('the last beeps, and the timer is gone', await t.eval(`beeps === 2 && !$('#rest-timer-btn')`));
    t.check('a run has no timer, and a tap stops one only once confirmed', await t.eval(`(() => { startRestTimer({ name: 'Run', restSec: null, quantity: { minutes: 30 } }); const none = !restTimer; startRestTimer(activityByName('Plank')); const held = restTimer.phases[1].endsAt - restTimer.phases[0].endsAt === 45000; const kept = window.confirm; const asked = []; window.confirm = (text) => { asked.push(text); return asked.length > 1; }; try { $('#rest-timer-btn').click(); const runs = !!restTimer && shown('#rest-timer-btn'); $('#rest-timer-btn').click(); return none && held && runs && asked.length === 2 && /Plank/.test(asked[0]) && !restTimer && !$('#rest-timer-btn'); } finally { window.confirm = kept; } })()`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async sleep(t) {
    await t.newUser();
    const bars = (box) => `[...$('${box}').children].map((r) => [r.children[0].textContent, r.children[1].dataset.tone, r.children[2].textContent].join('|'))`;
    await t.open('log/add/'); await t.loaded(); await t.eval(`(physiqueField('date').value = isoFromDate(daysAfter(new Date(), -2)), true)`); await t.set('#physique-body-mass', '80');
    await t.set('#physique-bedtime', '23:30'); await t.set('#physique-wake-time', '07:00');
    t.check('the window is in hours, its hover in clock times', await t.eval(`[[180, 630], [30, 570], [1439, 5]].map(([bed, wake]) => hourRange({ bed, wake })).join() === '3-10.5,0.5-9.5,0-0.1' && $('#physique-sleep-bars').children[0].title.startsWith('Bed to wake 23:30-7:00')`));
    t.check('with no schedule, the night is read against 8 hours', (await t.eval(bars('#physique-sleep-bars'))).slice(0, 2).join() === 'Window|under|23.5-7,Length|income|7.5 / 8 hr' || console.log(await t.eval(bars('#physique-sleep-bars'))));
    t.check('Sleep is a card of its own after Day', await t.eval(`$('#physique-day-card').nextElementSibling.id === 'physique-sleep-card' && $('#physique-sleep-card').contains($('#physique-bedtime')) && shown('#physique-sleep-card')`));
    await t.click('#physique-form button[type="submit"]'); await t.until(`physiqueBodyMassKgFromLog() === 80`);

    await t.eval(`saveSettingValues({ SEX: 'male', BIRTH_DATE: '1990-01-01', HEIGHT_CM: 175, WEEKLY_FAT_LOSS_KG: 0.5 }).then(() => true)`);
    await t.open('setting/'); await t.loaded(); await t.click('#setting .page-tile[data-route="sleep"]'); await t.until(`shown('#setting-sleep')`);
    t.check('Setting has a Sleep page, filled in with a start', await t.eval(`location.pathname === '/setting/sleep/' && $('#sleep-work-bed').value === '23:00' && $('#sleep-work-hours').textContent === '8' && document.querySelectorAll('#sleep-work-days input:checked').length === 5`));
    await t.set('#sleep-work-bed', '23:00'); await t.set('#sleep-work-wake', '06:30'); await t.set('#sleep-off-bed', '00:30'); await t.set('#sleep-off-wake', '09:00');
    t.check('the hours follow the times', await t.eval(`$('#sleep-work-hours').textContent === '7.5' && $('#sleep-off-hours').textContent === '8.5'`));
    await t.click('#sleep-save-btn'); await t.until(`currentSettings.SLEEP_SCHEDULE`);
    t.check('it is saved in SLEEP_JSON, none of it in the plan', await t.eval(`(() => { const { schedule } = JSON.parse(currentSettings.SLEEP_JSON); return schedule.off.bed === '00:30' && schedule.work_days.join() === '1,2,3,4,5' && !/sleep/.test(currentSettings.PLAN_JSON ?? ''); })()`) || console.log(await t.eval('[currentSettings.SLEEP_JSON, currentSettings.PLAN_JSON].join()')));
    await sleep(300); await t.shot('setting-sleep');
    await t.open('setting/sleep/'); await t.loaded(); await t.until(`shown('#setting-sleep')`);
    t.check('and is there after a reload', await t.eval(`$('#sleep-off-wake').value === '09:00'`));
    t.check('a working day, a weekend and a holiday have their own night', await t.eval(`['2026-12-24', '2026-12-25', '2026-12-26', '2027-01-04'].map((d) => desiredSleepWindow(d).kind).join()`) === 'work,off,off,work');
    const holidays = (year) => t.eval(`[...publicHolidays(${year}, 'ON').keys()].sort().join()`);
    t.check('Ontario\'s holidays of a year, a weekend one on the next weekday too', await holidays(2026) === '2026-01-01,2026-02-16,2026-04-03,2026-05-18,2026-07-01,2026-09-07,2026-10-12,2026-12-25,2026-12-26,2026-12-28' && (await holidays(2027)).startsWith('2027-01-01,2027-02-15,2027-03-26,2027-05-24,2027-07-01,2027-09-06,2027-10-11,2027-12-25,2027-12-26,2027-12-27,2027-12-28') || console.log(await holidays(2026), await holidays(2027)));
    t.check('each province has its own, an unknown place none', await t.eval(`['NL', 'NS', 'PE', 'ON', 'QC', 'NB', 'MB', 'AB', 'SK', 'NU', 'NT', 'BC', 'YT', null].map((code) => new Set(publicHolidays(2026, code).values()).size).join()`) === '6,6,8,9,8,8,9,9,10,11,11,11,11,0' && await t.eval(`publicHolidays(2026, 'QC').get('2026-06-24') === 'Saint-Jean-Baptiste Day' && publicHolidays(2026, 'YT').get('2026-08-17') === 'Discovery Day' && publicHolidays(2026, 'BC').get('2026-08-03') === 'British Columbia Day'`) || console.log(await t.eval(`['NL', 'NS', 'PE', 'ON', 'QC', 'NB', 'MB', 'AB', 'SK', 'NU', 'NT', 'BC', 'YT'].map((code) => code + new Set(publicHolidays(2026, code).values()).size).join()`)));
    t.check('a city reads with or without its province', await t.eval(`['waterloo', 'Waterloo, Ontario', 'London, ON', 'Elora, ON', 'Paris', 'waterloo on', 'St. John\\'s Newfoundland and Labrador', 'Quebec City, Quebec, Canada'].map((text) => cityText(parseCity(text))).join('|')`) === 'Waterloo, ON|Waterloo, ON|London, ON|Elora, ON|Paris|Waterloo, ON|St. John\'s, NL|Quebec City, QC');
    const maps = `(() => { const real = window.__realFetch ??= window.fetch; window.fetch = async (url, ...rest) => { const reply = (body) => new Response(JSON.stringify(body)); if (/open-meteo/.test(url)) return reply({ results: [{ name: 'Elora', admin1: 'Ontario', country_code: 'CA', feature_code: 'PPL' }, { name: 'Elora', admin1: 'Iowa', country_code: 'US', feature_code: 'PPL' }] }); if (/bigdatacloud/.test(url)) return reply({ city: 'Montreal', principalSubdivision: 'Quebec', countryCode: 'CA' }); return real(url, ...rest); }; return true; })()`;
    await t.eval(maps);
    t.check('the page opens on Waterloo, and adds no row until another is chosen', await t.eval(`$('#sleep-city').value === 'Waterloo, ON' && !('WIDGET_DEFAULT_CITY' in currentSettings) && !/public holidays in/.test($('#setting-sleep').textContent)`));
    t.check('the page may reach both city services', await t.eval(`['https://geocoding-api.open-meteo.com', 'https://api.bigdatacloud.net'].every((host) => $('meta[http-equiv="Content-Security-Policy"]').content.match(/connect-src[^;]*/)[0].includes(host))`));
    await t.set('#sleep-city', 'Elor'); await t.until(`[...$('#sleep-city-options').options].some((o) => o.value === 'Elora, ON')`);
    t.check('typing suggests Canada\'s cities only', await t.eval(`[...$('#sleep-city-options').options].filter((o) => /^Elora/.test(o.value)).length === 1 && [...$('#sleep-city-options').options].some((o) => o.value === 'Waterloo, ON')`));
    await t.eval(`(() => { const box = $('#sleep-city'); box.value = 'elora'; box.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    t.check('a city typed alone gets its province', await t.until(`$('#sleep-city').value === 'Elora, ON'`).then(() => true, () => false));
    await t.set('#sleep-city', 'Atlantis'); await t.click('#sleep-save-btn'); await sleep(600);
    t.check('an unknown city is refused', await t.eval(`/Canadian city/.test($('#undo-toast')?.textContent ?? '') && !('WIDGET_DEFAULT_CITY' in currentSettings)`));
    await t.eval(`(Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: (ok) => ok({ coords: { latitude: 45.5, longitude: -73.6 } }) } }), true)`); await t.click('#sleep-locate-btn');
    t.check('📍 fills in the city of the location', await t.until(`$('#sleep-city').value === 'Montreal, QC'`).then(() => true, () => false));
    await t.click('#sleep-save-btn'); await t.until(`currentSettings.WIDGET_DEFAULT_CITY === 'Montreal, QC'`);
    await t.open('setting/sleep/'); await t.loaded(); await t.until(`shown('#setting-sleep')`);
    t.check('the city is saved in a row of its own, and its holidays are the days off', await t.eval(`$('#sleep-city').value === 'Montreal, QC' && desiredSleepWindow('2026-06-24').kind === 'off' && desiredSleepWindow('2026-02-16').kind === 'work' && !/Montreal/.test(currentSettings.SLEEP_JSON)`) || console.log(await t.eval(`[$('#sleep-city').value, currentSettings.WIDGET_DEFAULT_CITY, desiredSleepWindow('2026-06-24').kind, desiredSleepWindow('2026-02-16').kind].join()`)));
    t.check('the plan takes the average night', await t.eval(`desiredSleepHours()`) === 7.8);
    t.check('green within the tolerance, orange up to twice it, then red, over midnight too', await t.eval(`[[0, 30], [-31, 0], [60, 0], [0, 61]].map((off) => sleepWindowVerdict(off, 30)).join() + clockDifference(10, 1420) + clockDifference(1420, 10)`) === 'true,caution,caution,false30-30');
    t.check('new times count as changed sleep, a new tolerance does not', await t.eval(`(() => { const key = (bed, tolerance_min) => desiredSleepKey({ SLEEP_SCHEDULE: JSON.stringify({ work: { bed, wake: '07:00' }, off: { bed: '23:00', wake: '07:00' }, work_days: [1], tolerance_min }) }); return key('23:00', 30) === key('23:00', 45) && key('23:00', 30) !== key('22:00', 30); })()`));
    for (const width of [390, 1400]) {
      await t.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 821 }); await sleep(300);
      const look = await t.eval(`(() => { const all = (q) => [...document.querySelectorAll('#setting-sleep ' + q)]; const distinct = (list) => [...new Set(list)].join('/'); const box = (e) => e.getBoundingClientRect();
        return [distinct(all('.formula-row > *, #sleep-work-days label').map((e) => getComputedStyle(e).fontSize)), distinct(all('.formula-row > :nth-child(3)').map((e) => Math.round(box(e).height))), distinct(all('.formula-row > :nth-child(3)').map((e) => Math.round(box(e).left))).split('/').length, distinct(all('.formula-row > :nth-child(4)').map((e) => Math.round(box(e).left))).split('/').length, document.documentElement.scrollWidth <= innerWidth && all('.formula-inputs').every((e) => e.scrollWidth <= e.clientWidth + 1)].join(); })()`);
      t.check(`${width}px wide: one text size, one box height, and the boxes and units in line`, look === '13px,21,1,1,true' && await t.eval(`new Set([...document.querySelectorAll('#sleep-work-days label')].map((e) => Math.round(e.getBoundingClientRect().top))).size === 1`) || console.log(look)); await t.shot(`setting-sleep-${width}`);
    }
    await t.cdp('Emulation.clearDeviceMetricsOverride');
    t.check('s is blank on the desired sleep, which costs nothing', await t.eval(`$('#sleep-plan-hours').value === '' && $('#sleep-plan-hours').placeholder === '7.8' && $('#sleep-rate').value === '3' && $('#sleep-effect').textContent === '0'`) || console.log(await t.eval(`[$('#sleep-plan-hours').value, $('#sleep-plan-hours').placeholder, $('#sleep-rate').value, $('#sleep-effect').textContent].join('|')`)));
    await t.set('#sleep-plan-hours', '6'); await t.set('#sleep-rate', '4');
    const effect = await t.eval(`Number($('#sleep-effect').textContent)`);
    await t.click('#sleep-save-btn'); await t.until(`currentSettings.PLAN_SLEEP_HOURS === 6 || currentSettings.PLAN_SLEEP_HOURS === '6'`);
    await t.open('setting/plan/'); await t.loaded(); await sleep(400);
    t.check('s, γ and SD saved there are Plan\'s', effect > 0 && await t.eval(`[$('#formula-plan-sleep-hours').value, $('#formula-sleep-deprivation-pct').value, $('#formula-deprivation-effect').value.replace('+', '')].join()`) === `6,4,${effect}` || console.log(effect, await t.eval(`$('#formula-deprivation-effect').value`)));
    await t.open('setting/activity/'); await t.loaded(); await t.until(`$('#desired-activity-kcal').value`);
    await t.set('#desired-activity-kcal', '-240');
    const minutes = await t.eval(`$('#desired-activity-min').value`);
    await t.set('#desired-activity-met', '4');
    t.check('a typed AEE sets τ, and keeps it as MET changes', Number(minutes) > 0 && await t.eval(`$('#desired-activity-kcal').value === '-240' && Number($('#desired-activity-min').value) < ${minutes}`));
    const tau = await t.eval(`$('#desired-activity-min').value`);
    await t.shot('setting-activity');
    await t.click('#desired-activity-save-btn'); await t.until(`activityByName('Walk').met === 4 && Number(currentSettings.ACTIVITY_DESIRED_MIN) === ${tau}`); await sleep(500);
    await t.open('setting/plan/'); await t.loaded(); await sleep(400);
    t.check('the desired activity saved there is Plan\'s, MET the Walk row\'s', await t.eval(`[$('#formula-activity-min').value, $('#formula-met').value].join()`) === `${tau},4` || console.log(tau, await t.eval(`$('#formula-activity-min').value`)));
    t.check('new macronutrient grams are saved when the desired intake moves, none before they were ever saved', await t.eval(`(() => { const before = withMacroTargets({ ACTIVITY_DESIRED_MIN: 200 }); return withFormulaOverrides({ PROTEIN_DESIRED_G_MIN: 100, PROTEIN_DESIRED_G_MAX: 120 }, () => { const after = withMacroTargets({ ACTIVITY_DESIRED_MIN: 200 }); return Object.keys(before).join() === 'ACTIVITY_DESIRED_MIN' && after.CARB_DESIRED_G_MAX > 0 && Object.keys(withMacroTargets({})).length === 0; }); })()`));
    await t.eval(`(() => { const book = JSON.parse(localStorage.__fake_sheet); const rows = book.sheets.find((s) => s.title === 'Setting').rows; const plan = rows.find((r) => r[0] === 'PLAN_JSON'); plan[0] = 'TUNE_JSON'; const city = rows.find((r) => r[0] === 'WIDGET_DEFAULT_CITY'); city[1] = 'waterloo on'; localStorage.__fake_sheet = JSON.stringify(book); return true; })()`);
    const keysBefore = (await t.eval(sheet('Setting'))).map((r) => r[0]);
    await t.open('setting/sleep/'); await t.loaded(); await t.until(`$('#sleep-city').value === 'Waterloo, ON' && $('#sleep-work-wake').value === '06:30'`);
    await t.eval(`saveSettingValues({ ACTIVITY_DESIRED_MIN: 33 }).then(() => true)`);
    t.check('the plan\'s old row is renamed where it stands, and the city as typed is left alone', (await t.eval(sheet('Setting'))).map((r) => r[0]).join() === keysBefore.map((key) => (key === 'TUNE_JSON' ? 'PLAN_JSON' : key)).join() && keysBefore.includes('TUNE_JSON') && (await t.eval(sheet('Setting'))).some((r) => r[1] === 'waterloo on') || console.log(keysBefore, (await t.eval(sheet('Setting'))).map((r) => r[0])));
    t.check('a save that would lose a phase writes nothing', await t.eval(`(async () => {
      const real = gatherSettingGroups; const two = JSON.stringify({ goals: [{ start: '2026-01-01' }, { start: '2026-12-29' }] });
      await updateValues(settingRange('B' + allSettingRows.find((r) => r.key === 'PLAN_JSON').row), [[two]], 'RAW');
      gatherSettingGroups = () => ({ PLAN_JSON: JSON.stringify({ goals: [{ start: '2026-01-01' }] }) });
      try { await saveSettingValues({ ACTIVITY_DESIRED_MIN: 34 }); return false; } catch (err) { await refreshSettingsList(true); return /removed a phase/.test(err.message) && allSettingRows.find((r) => r.key === 'PLAN_JSON').value === two; } finally { gatherSettingGroups = real; }
    })()`));
    t.check('a sheet from before reads the same, and a save moves its sleep out of the plan', await t.eval(`(() => {
      const sleep = { work: { bed: '00:30', wake: '08:30' }, off: { bed: '00:30', wake: '09:30' }, work_days: [1, 2, 3, 4, 5], tolerance_min: 30 };
      const old = { goals: [{ start: '2026-01-01', activity_min: 60, sleep, plan_sleep_h: 7, sleep_desired_h: 8 }], parameters: { sleep_deprivation_pct_per_h: 2, tef_pct: 10 } };
      const saved = expandSettingGroups({ TUNE_JSON: JSON.stringify(old) });
      const rows = gatherSettingGroups({ ACTIVITY_DESIRED_MIN: 70 }, saved);
      const next = expandSettingGroups({ ...rows });
      const same = ['SLEEP_SCHEDULE', 'PLAN_SLEEP_HOURS', 'SLEEP_DESIRED_HOURS', 'SLEEP_DEPRIVATION_PCT_PER_HOUR', 'TEF_PERCENT_OF_INTAKE'].every((key) => saved[key] !== undefined && saved[key] === next[key]);
      return same && !('TUNE_JSON' in saved) && next.ACTIVITY_DESIRED_MIN === 70 && !/sleep/.test(rows.PLAN_JSON) && Object.keys(rows).sort().join() === 'PLAN_JSON,SLEEP_JSON';
    })()`));

    for (const width of [390, 1400]) {
      await t.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 821 });
      await t.open('log/add/'); await t.loaded(); await t.set('#physique-date', '2026-12-22'); await t.set('#physique-body-mass', '80');
      const nights = [];
      for (const [bed, wake] of [['23:10', '06:40'], ['22:10', '06:30'], ['01:30', '06:30']]) {
        await t.set('#physique-bedtime', bed); await t.set('#physique-wake-time', wake); nights.push(await t.eval(bars('#physique-sleep-bars')));
        await t.eval(`($('#physique-sleep-card').scrollIntoView({ block: 'center', behavior: 'instant' }), true)`); await sleep(150); await t.shot(`log-sleep-${width}-${nights.length}`);
      }
      t.check(`${width}px wide: on time, a little early and far too late`, nights.map((n) => n[0]).join() === 'Window|income|23.2-6.7 / 23-6.5,Window|caution|22.2-6.5 / 23-6.5,Window|expense|1.5-6.5 / 23-6.5' && nights[2][1] === 'Length|caution|5 / 7.5 hr' && /^SD\|(caution|expense)\|\d+ \/ 0 kcal$/.test(nights[2][2]) || console.log(nights));
      const gaps = await t.eval(`(() => { const r = [...document.querySelectorAll('#physique-form > .card')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()); return [r.length, ...new Set(r.slice(1).map((c, i) => Math.round(c.top - r[i].bottom)))]; })()`);
      t.check(`${width}px wide: every card of the form has the same gap`, gaps[0] === 6 && gaps.length === 2 && gaps[1] >= 8 || console.log(gaps));
      t.check(`${width}px wide: the bars fit their card`, await t.eval(`(() => { const box = $('#physique-sleep-bars'); const edge = box.getBoundingClientRect().right + 1; return [...box.querySelectorAll('span')].every((e) => e.getBoundingClientRect().right <= edge) && box.querySelector('.macro-bar').offsetWidth >= 48 && document.documentElement.scrollWidth <= innerWidth; })()`));
      await t.open(''); await t.loaded(); await sleep(300);
      t.check(`${width}px wide: Home's card has the same three bars`, await t.eval(`${bars('#today-sleep')}.map((r) => r.split('|')[0]).join()`) === 'Window,Length,SD' && await t.eval(`[...$('#today-sleep').querySelectorAll('span')].every((e) => e.getBoundingClientRect().right <= $('#today-sleep').getBoundingClientRect().right + 1)`));
      await t.eval(`($('#today-sleep').scrollIntoView({ block: 'center', behavior: 'instant' }), true)`); await sleep(150); await t.shot(`home-sleep-${width}`);
    }
    await t.open('meal/add/'); await t.loaded();
    t.check('a meal has no Sleep card', await t.eval(`shown('#physique-consumption') && !shown('#physique-sleep-card')`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async crumb(t) {
    await t.newUser();
    const toastPlace = `(async () => { showToast('Saved'); await new Promise((r) => setTimeout(r, 900)); const m = $('#undo-toast').getBoundingClientRect(); const c = [...document.querySelectorAll('.page-crumb')].find((e) => e.checkVisibility()).getBoundingClientRect(); const bar = $('.action-bar').getBoundingClientRect(); return m.top >= c.bottom - 1 && m.top - c.bottom < 24 && Math.abs((m.left + m.right) - (bar.left + bar.right)) < 4; })()`;
    t.check('a message shows under the breadcrumb, in the middle', await t.eval(toastPlace)); await t.shot('toast');
    t.check('no message uses the browser\'s own pop-up', !readdirSync(join(ROOT, 'asset/script')).some((f) => /\balert\(/.test(readFileSync(join(ROOT, 'asset/script', f), 'utf8'))));
    t.check('the home cards: icons, Progress, Sleep and the rest, Micronutrient Gaps', await t.eval(`[...document.querySelectorAll('#health > :is(.card, .cards)')].filter((e) => e.checkVisibility()).map((e) => (e.querySelector('.page-tiles') ? 'icons' : e.querySelector('h3').textContent)).join()`) === 'icons,Progress (Fat loss),Sleep,Micronutrient Gaps (Week)');
    t.check('the app icon leads the breadcrumb', await t.eval(`$('#health > .page-crumb').firstElementChild.matches('.page-crumb-icon') && $('.page-crumb-icon img').naturalWidth > 0`));
    const open = `$('.side-nav').getBoundingClientRect().right > 0 && getComputedStyle($('.side-nav')).visibility === 'visible'`;
    await t.click('#side-nav-toggle'); await t.until(`!(${open})`);
    t.check('the sidebar is closed, and the breadcrumb\'s is the only app icon', await t.eval(`[...document.querySelectorAll('img[src$="favicon.svg"]')].filter((e) => e.checkVisibility({ visibilityProperty: true })).length === 1 && !shown('header h1')`));
    await t.shot('sidebar-closed');
    await t.click('#health > .page-crumb .page-crumb-icon'); await sleep(400);
    t.check('the breadcrumb icon opens it on a wide screen', await t.eval(`${open} && location.pathname === '/'`));
    // Scrolled, the breadcrumb is where it was, over the content.
    const stays = (sel) => `(async () => { const c = [...document.querySelectorAll('${sel}')].find((e) => e.checkVisibility()); const pad = document.body.appendChild(document.createElement('div')); pad.style.cssText = 'flex: none; height: 1px; position: absolute; top: 3000px'; const at = c.getBoundingClientRect().top; scrollTo({ top: 200, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 100)); const b = c.getBoundingClientRect(); const ok = scrollY > 50 && Math.abs(b.top - at) < 1 && c.contains(document.elementFromPoint(b.left + 12, b.top + b.height / 2)); if (!ok) console.log(scrollY, at, b.top); pad.remove(); scrollTo({ top: 0, behavior: 'instant' }); return ok; })()`;
    t.check('the breadcrumb stays at the top while the page scrolls', await t.eval(stays('#health > .page-crumb')));
    // A workout's card, its name in another case in the day's log.
    await t.open('activity/push/'); await t.loaded(); await t.until(`document.querySelectorAll('.instruction-activities li').length > 3`);
    const green = `[...document.querySelectorAll('.instruction-logged h3')].map((e) => e.textContent).join()`;
    t.check('no workout is marked before one is logged', await t.eval(green) === '');
    await t.eval(`(window.todaysLoggedWorkoutText = () => '60x Lateral Raise Machine (Or Cable)\\n30x Chest Press Machine', renderInstructionList(), true)`);
    t.check('a logged workout is marked whatever its case', await t.eval(green) === 'Chest Press machine,Lateral Raise machine (or cable)' || console.log(await t.eval(green)));
    await t.eval(`(document.documentElement.dataset.theme = 'dark', $('.instruction-activities li:not(.instruction-logged) .instruction-check').click(), true)`); await sleep(500);
    t.check('light green in the dark', await t.eval(`getComputedStyle($('.instruction-logged')).backgroundColor === 'rgb(167, 232, 184)'`));
    await t.shot('workout-dark');
    t.errors.splice(0, t.errors.length, ...t.errors.filter((e) => !/404 .*push/.test(e))); // the address has no file: 404.html answers it
    await t.open('log/add/'); await t.loaded();
    t.check('a form\'s breadcrumb stays put too', await t.eval(stays('#form-crumb')));
    t.check('a form page has the icon too', await t.eval(`shown('#form-crumb .page-crumb-icon')`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async reference(t) {
    await t.newUser();
    await t.open('setting/dri/'); await t.loaded();
    t.check('IU converts for vitamins D and E, on a label and in a supplement, and is never read as mg', await t.eval(`(() => { const D = 'Vitamin D (D2 + D3)', E = 'Vitamin E (alpha-tocopherol)', A = 'Vitamin A, RAE'; const label = (name, unit, percentDV) => labelLineAmount({ name, amount: '400', unit: 'IU', percentDV }, unit); return [label(D, 'µg'), label(E, 'mg'), label(A, 'µg'), label(A, 'µg', '10'), convertNutrientAmount(D, 1000, 'IU', 'µg'), convertNutrientAmount(D, 25, 'µg', 'IU'), convertNutrientAmount(E, 400, 'IU', 'mg'), convertNutrientAmount(A, 400, 'IU', 'µg')].map((v) => v === null ? 'none' : Math.round(v * 1000) / 1000).join(); })()`) === '10,180,none,90,25,1000,180,none');
    t.check('fluoride is in mg, as its report has it, and one saved in µg reads the same', await t.eval(`(() => { const row = REFERENCE_NUTRIENTS.flatMap((g) => g.rows).find((r) => r.name === 'Fluoride, F'); return [row.unit, row.amounts[4], row.amounts[10], row.upper[0], row.upper[4], inReferenceUnit(row.name, { unit: 'µg', max: 1300 }, 'max', 'mg'), convertNutrientAmount(row.name, 2500, 'µg', 'mg')].join(); })()`) === 'mg,4,3,1.3,10,1.3,2.5');
    t.check('DRI is a page under Setting', await t.eval(`$('#setting > .page-crumb').innerText.replace(/\\s+/g, ' ').trim().endsWith('Health / Setting / Dietary Reference Intakes') && document.title === 'Dietary Reference Intakes — Setting — Health' && shown('#reference-table') && !shown('#setting-ai')`) || console.log(await t.eval(`$('#setting > .page-crumb').innerText + document.title`)));
    const target = (name) => t.eval(`[...($('#reference-body tr[data-nutrient="${name}"]')?.querySelectorAll('input') ?? [])].map((e) => e.value)[0]`);
    const box = (name, end) => `#reference-body tr[data-nutrient="${name}"] input[data-end="${end}"]`;
    const pick = (name, value) => t.set(`#reference-${name}`, value);
    t.check('an unknown sex or age is asked for, not guessed', await t.eval(`!$('#reference-body tr[data-nutrient]') && $('#reference-save-btn').disabled && /Choose your sex/.test($('#reference-body').textContent)`));
    await t.set('#reference-sex', 'male'); await t.set('#reference-age', '40'); await t.set('#reference-body-mass', '80');
    t.check('a man of 40 gets an adult calcium and phosphorus, not a teenager\'s', await target('Calcium, Ca') === '1000' && await target('Phosphorus, P') === '700');
    t.check('amino acids follow body mass', await target('Leucine') === '3.36');
    t.check('the macro rules left Plan for DRI', await t.eval(`!$('#health-plan-panel [id^="formula-protein"], #health-plan-panel [id^="formula-carb"]') && document.querySelectorAll('#reference-intakes-panel .formula-row').length === 21 && !/P_min/.test($('#formula-expression').textContent) && /P_min = p_min × LBM/.test($('#reference-expression').textContent)`));
    t.check('no height yet: protein is asked for, not guessed', await t.eval(`$('#reference-lbm').value === '' && $('#reference-body tr[data-nutrient="Protein"] input').value === '' && /enter your height and body mass/.test($('#reference-calculations').textContent)`));
    await t.eval(`(Object.assign(currentSettings, { WEEKLY_FAT_LOSS_KG: 0.5 }), true)`);
    await t.set('#reference-height', '175');
    // Boer by hand: 0.407 × 80 + 0.267 × 175 − 19.2 = 60.1 kg.
    t.check('the bands follow lean mass, body mass and TEI', await t.eval(`(() => { const v = (id) => Number(document.getElementById(id).value); const row = (name, i) => Number(document.querySelectorAll('#reference-body tr[data-nutrient="' + name + '"] input')[i].value); const tei = v('reference-tei'); return v('reference-lbm') === 60.1 && row('Protein', 0) === 108 && row('Protein', 1) === 132 && tei > 1000 && row('Fiber, total dietary', 0) === Math.round(17 * tei / 1000) && row('Fiber, total dietary', 1) === 40 && row('Total lipid (fat)', 0) === Math.round(.2 * tei / 9) && row('Total lipid (fat)', 1) === Math.round(.35 * tei / 9) && row('Carbohydrate, by difference', 0) === Math.round(.3 * tei / 4) && row('Carbohydrate, by difference', 1) === Math.round(.5 * tei / 4); })()`));
    await t.set('#formula-protein-per-kg-min', '2');
    t.check('a changed rule changes the band and its row', await t.eval(`$('#reference-body tr[data-nutrient="Protein"] input').value === '120'`));
    t.check('each nutrient is in its own group', await t.eval(`(() => { const groups = {}; let at; document.querySelectorAll('#reference-body tr').forEach((tr) => { if (tr.className) groups[at = tr.textContent] = []; else groups[at].push(tr.cells[0].firstChild.textContent); }); const g = Object.entries(groups); return g.map(([k]) => k).join() === 'Protein and amino acids,Carbohydrate and fiber,Fats and water,Vitamins,Minerals,Stay under' && groups['Protein and amino acids'][0] === 'Protein' && groups['Carbohydrate and fiber'].join() === 'Carbohydrate,Dietary fiber' && groups['Fats and water'][0] === 'Fat' && g.flatMap(([, rows]) => rows).length === MACRO_BANDS.length + REFERENCE_NUTRIENTS.flatMap((s) => s.rows).length; })()`));
    t.check('Equations covers the page\'s own calculations, not Plan\'s', await t.eval(`(() => { const text = $('#reference-expression').textContent; return ['P_min', 'F_max', 'G_min', 'C_max', 'RDA (mg/kg) × m̄ / 1000', 'RDA + 35 mg', '× 1.8', 'RDA × 1.5', 'min(3 mg × m̄', 'Alcohol = 0'].every((e) => text.includes(e)) && !/undefined|LBM_|BMR|AEE|Δm/.test(text); })()`));
    t.check('one box each for LBM and TEI, with no working', await t.eval(`[...document.querySelectorAll('#reference-intakes-panel .formula-sym')].slice(0, 6).map((e) => e.textContent).join() === 'σ,h,a,m̄,LBM,TEI' && !/BMR|AEE|LBM_/.test($('#reference-calculations').textContent)`));
    await t.eval(`(window.scrollTo(0, 0), true)`); await sleep(200); await t.shot('reference-variables');
    await t.eval(`($('#reference-expression').scrollIntoView(), true)`); await sleep(200); await t.shot('reference-equations');
    const macro = () => t.eval(`[...document.querySelectorAll('#reference-body tr[data-nutrient="Protein"] input, #reference-body tr[data-nutrient="Total lipid (fat)"] input')].map((e) => e.value).join()`);
    const before = await macro();
    const calculatedTei = await t.eval(`$('#reference-tei').value`);
    await t.set('#reference-lbm', '50'); await t.set('#reference-tei', '1800');
    t.check('your own LBM and TEI drive the bands', await macro() === '100,110,40,70' && await t.eval(`/LBM is your own figure, not the calculated 60.1 kg/.test($('#reference-calculations').textContent)`));
    await t.set('#reference-lbm', '90');
    t.check('an LBM above body mass is refused', await t.eval(`/below your body mass/.test($('#reference-body').textContent) && $('#reference-save-btn').disabled`));
    await t.eval(`(() => { for (const id of ['reference-lbm', 'reference-tei']) { const e = document.getElementById(id); e.focus(); e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); e.blur(); e.dispatchEvent(new Event('blur')); } return true; })()`); await sleep(200);
    t.check('cleared, the calculated ones come back', await macro() === before && await t.eval(`$('#reference-lbm').value === '60.1' && $('#reference-tei').value === '${calculatedTei}'`));
    t.check('every nutrient has its two sentences', await t.eval(`(() => { const names = [...document.querySelectorAll('#reference-body tr[data-nutrient]')].map((tr) => tr.dataset.nutrient); return names.length === Object.keys(REFERENCE_NUTRIENT_NOTES).length && names.every((n) => REFERENCE_NUTRIENT_NOTES[n]?.length === 2 && REFERENCE_NUTRIENT_NOTES[n].every((s) => /^[A-Z].*\\.$/.test(s))); })()`));
    await t.eval(`(document.querySelector('#reference-body tr[data-nutrient="Magnesium, Mg"]').scrollIntoView({ block: 'center' }), true)`); await sleep(300);
    t.check('a name\'s hover is the Micronutrient page\'s: plain text, no question mark', await t.eval(`(() => { const td = $('#reference-body tr[data-nutrient="Magnesium, Mg"]').cells[0]; return /pumpkin seeds/.test(td.title) && getComputedStyle(td).cursor === 'auto' && !shown('#reference-body .nutrient-sources'); })()`));
    t.check('every basis links to its report', await t.eval(`[...document.querySelectorAll('#reference-body tr[data-nutrient]')].every((tr) => /^https:/.test(tr.cells[5].querySelector('a')?.href ?? '') && tr.cells[5].querySelector('a').title)`));
    t.check('the default maximums are the tables\' lowest adult ones', await t.eval(`(() => { const of = (age) => computeReferenceIntakes({ sex: 'male', age, bodyMassKg: 80, lifeStage: 'none', menstruation: 'auto', diet: 'mixed', smoker: false }).sections.flatMap((s) => s.rows); const [young, old] = [of(30), of(75)]; return young.every((r, i) => { const d = NUTRIENT_DAILY_DESIRED_DEFAULT[r.name]; return !d || (r.upper === null ? d.max === undefined : d.max === Math.min(r.upper, old[i].upper) && d.maxFrom === r.upperOf); }); })()`));
    t.check('Adequate Intake is spelled out', await t.eval(`$('#reference-body tr[data-nutrient="Potassium, K"]').cells[5].textContent === 'Adequate Intake' && ![...document.querySelectorAll('#reference-body td')].some((e) => e.textContent === 'AI')`));
    t.check('alcohol is 0, not an allowance', await target('Alcohol, ethyl') === '0');
    t.check('a man is not asked about pregnancy or periods', await t.eval(`!shown('#reference-life-stage') && !shown('#reference-menstruation')`));
    // Each age group's own column, at both of its ends.
    const ages = { male: [[3, 700, 7], [4, 1000, 10], [8, 1000, 10], [9, 1300, 8], [13, 1300, 8], [14, 1300, 11], [18, 1300, 11], [19, 1000, 8], [50, 1000, 8], [51, 1000, 8], [70, 1000, 8], [71, 1200, 8]],
      female: [[9, 1300, 8], [14, 1300, 15], [18, 1300, 15], [19, 1000, 18], [50, 1000, 18], [51, 1200, 8], [71, 1200, 8]] };
    for (const [sex, rows] of Object.entries(ages)) {
      await t.set('#reference-sex', sex);
      const wrong = [];
      for (const [age, calcium, iron] of rows) {
        await t.set('#reference-age', String(age));
        if (await target('Calcium, Ca') !== String(calcium) || await target('Iron, Fe') !== String(iron)) wrong.push(age);
      }
      t.check(`${sex}: every age reads its own group`, !wrong.length || console.log(wrong));
    }
    await t.set('#reference-age', '55'); await pick('menstruation', 'yes');
    t.check('periods after 50 keep the higher iron', await target('Iron, Fe') === '18');
    await t.set('#reference-age', '30'); await pick('menstruation', 'no');
    t.check('no periods before 51 lowers it', await target('Iron, Fe') === '8');
    t.check('every box is one width, and the dropdowns' + "' words fit", await t.eval(`(() => {
      const boxes = [...document.querySelectorAll('#reference-intakes-panel .formula-row :is(input, select)')].filter((el) => el.checkVisibility());
      const pen = document.createElement('canvas').getContext('2d');
      const fits = (el) => { const s = getComputedStyle(el); pen.font = s.font; return [...el.options].every((o) => pen.measureText(o.text).width + parseFloat(s.paddingLeft) + 18 <= el.clientWidth || console.log(o.text)); };
      return new Set(boxes.map((el) => Math.round(el.getBoundingClientRect().width))).size === 1 && boxes.filter((el) => el.options).every(fits);
    })()`));
    await t.eval(`(window.scrollTo(0, 0), true)`); await sleep(200);
    await t.shot('dri-choices');
    await pick('life-stage', 'pregnant');
    t.check('pregnancy has its own column', await target('Folate, DFE') === '600' && await target('Iron, Fe') === '27' && await target('Caffeine') === '200');
    await pick('diet', 'vegetarian');
    t.check('a target never passes its upper limit', await target('Iron, Fe') === '45' && await target('Zinc, Zn') === '16.5');
    t.check('a pregnant 15-year-old\'s caffeine goes by body mass', await t.eval(`(() => { const of = (kg) => computeReferenceIntakes({ sex: 'female', age: 15, bodyMassKg: kg, lifeStage: 'pregnant', menstruation: 'auto', diet: 'mixed', smoker: false }).sections.at(-1).rows.find((r) => r.name === 'Caffeine').amount; return of(40) === 120 && of(90) === 200; })()`));
    await pick('smoking', 'yes');
    t.check('a smoker needs 35 mg more vitamin C', await target('Vitamin C, total ascorbic acid') === '120');
    t.check('each group heading has a line above and below', await t.eval(`[...document.querySelectorAll('.reference-group-row td')].length === 6 && [...document.querySelectorAll('.reference-group-row td')].every((e) => ['Top', 'Bottom'].every((side) => parseFloat(getComputedStyle(e)['border' + side + 'Width']) >= .5 && getComputedStyle(e)['border' + side + 'Style'] === 'solid'))`));
    await t.shot('reference');
    await t.eval(`(document.querySelectorAll('.reference-group-row')[1].scrollIntoView({ block: 'center' }), true)`); await sleep(200);
    await t.shot('reference-groups');
    // Omnivore and non-smoker, the defaults, on a sheet that has neither row; the save is only caught.
    await pick('diet', 'mixed'); await pick('smoking', 'no');
    t.check('the default diet and smoking are saved too, so Setting lists them', await t.eval(`(async () => {
      const save = window.saveSettingValues; let values = {};
      window.saveSettingValues = async (v) => { values = v; };
      await saveReferenceIntakes(); window.saveSettingValues = save;
      return getSetting('NUTRIENT_DIET', null) === null && values.NUTRIENT_DIET === 'mixed' && values.NUTRIENT_SMOKING === 'no';
    })()`));
    await pick('diet', 'vegetarian'); await pick('smoking', 'yes');
    // A list of the user's own: one nutrient not calculated here, one in another unit.
    await t.eval(`(currentSettings.MICRONUTRIENT_DAILY_DESIRED_JSON = JSON.stringify({ Protein: { unit: 'g', amount: 123, kind: 'floor' }, 'Copper, Cu': { unit: 'µg', amount: 900, kind: 'floor' } }), true)`);
    await t.click('#reference-save-btn');
    await t.until(`${sheet('Setting')}.some((r) => r[0] === 'PROFILE_JSON' && JSON.parse(r[1]).life_stage === 'pregnant')`);
    await t.until(`!$('#reference-save-btn').dataset.busy`);
    const rowOf = async (key) => JSON.parse(await t.eval(`${sheet('Setting')}.find((r) => r[0] === '${key}')[1]`));
    const saved = await rowOf('DRI_MICRO_JSON'), { goals: [{ macro_g: macros }], macro_rules: rules } = await rowOf('PLAN_JSON');
    t.check('Save writes the JSON setting, units and all', saved['Folate, DFE'].amount === 600 && saved['Folate, DFE'].unit === 'µg' && saved['Copper, Cu'].amount === 1 && saved['Copper, Cu'].unit === 'mg' && saved['Sodium, Na'].kind === 'ceiling' && saved['Alcohol, ethyl'].amount === 0 && saved['Alcohol, ethyl'].kind === 'ceiling');
    // A woman now, 0.252 × 80 + 0.473 × 175 − 48.3 = 54.6 kg lean.
    t.check('minimum and maximum are both saved', macros.protein.min === 109 && macros.protein.max === 120 && saved['Vitamin C, total ascorbic acid'].max === 2000 && saved['Magnesium, Mg'].max === 350 && saved['Magnesium, Mg'].maxFrom === 'supplements' && saved['Vitamin K (phylloquinone)'].max === undefined);
    t.check('the band settings are saved with their rules', rules.protein_g_per_kg_lbm.min === 2 && macros.fat.max > 0);
    t.check('Saved shows both ends', await t.eval(`$('#reference-body tr[data-nutrient="Protein"]').cells[3].textContent === '109~120' && $('#reference-body tr[data-nutrient="Magnesium, Mg"]').cells[3].textContent === '350 (max 350 suppl.)'`));
    // The user's own amounts.
    await t.set(box('Calcium, Ca', 'amount'), '1200');
    await t.set(box('Zinc, Zn', 'max'), 'abc');
    await t.click('#reference-save-btn'); await sleep(300);
    t.check('a box that isn\'t a number isn\'t saved', await t.eval(`JSON.parse(currentSettings.MICRONUTRIENT_DAILY_DESIRED_JSON)['Calcium, Ca'].amount === 1000`));
    await t.set(box('Zinc, Zn', 'max'), '30');
    await t.set('#reference-tei', '1900');
    t.check('the low threshold starts at 80%', await t.eval(`$('#reference-gap-pct').value === '80' && nutrientGapSeverity('floor', 79, 100) === 'mild' && nutrientGapSeverity('floor', 80, 100) === null`));
    await t.set('#reference-gap-pct', '120');
    await t.click('#reference-save-btn'); await sleep(300);
    t.check('a threshold over 100% isn\'t saved', await t.eval(`nutrientGapPct() === 80 && /low threshold/.test($('#undo-toast-message').textContent)`));
    await t.set('#reference-gap-pct', '40');
    t.check('an amount of your own says so', await t.eval(`/^Yours; RDA 1,000~2,500$/.test($('#reference-body tr[data-nutrient="Calcium, Ca"]').cells[5].textContent)`));
    await t.set(box('Iron, Fe', 'amount'), '60');
    t.check('above the published limit is marked', await t.eval(`$('#reference-body tr[data-nutrient="Iron, Fe"] input').classList.contains('formula-out-of-band')`));
    await t.set(box('Iron, Fe', 'amount'), '');
    await t.eval(`($('#reference-body tr[data-nutrient="Iron, Fe"] input').dispatchEvent(new Event('change')), true)`);
    t.check('a cleared box stays clear and says it is off', await t.eval(`(() => { const e = $('#reference-body tr[data-nutrient="Iron, Fe"] input'); return e.value === '' && e.placeholder === 'Off' && e.title === 'Not tracked. Type 45 for the calculated amount.'; })()`));
    await t.set(box('Iron, Fe', 'amount'), '45');
    t.check('typing the calculated amount tracks it again, as the page\'s own', await t.eval(`!referenceEdits['Iron, Fe'] && $('#reference-body tr[data-nutrient="Iron, Fe"] input').placeholder === ''`));
    // Off: a minimum, a maximum, both ends, and a limit to stay under.
    for (const [name, end] of [['Potassium, K', 'amount'], ['Selenium, Se', 'max'], ['Copper, Cu', 'amount'], ['Copper, Cu', 'max'], ['Sodium, Na', 'amount']]) await t.set(box(name, end), '');
    await t.click('#reference-save-btn');
    await t.until(`JSON.parse(currentSettings.MICRONUTRIENT_DAILY_DESIRED_JSON)['Calcium, Ca'].amount === 1200`);
    await t.until(`!$('#reference-save-btn').dataset.busy`);
    t.check('the tables use it at once', await t.eval(`nutrientDailyDesired()['Folate, DFE'].amount === 600 && !$('#reference-body .reference-changed')`));
    t.check('a cleared end is saved as no amount', await t.eval(`(() => { const d = nutrientDailyDesired(); const has = (n) => ['amount', 'max'].filter((end) => end in d[n]).join(); return [has('Potassium, K'), has('Selenium, Se'), has('Copper, Cu'), has('Sodium, Na'), d['Copper, Cu'].custom.join()].join('|'); })()`) === '|amount|||amount,max');
    t.check('and is not a gap', await t.eval(`nutrientGapSeverity('floor', 1, nutrientDailyDesired()['Potassium, K'].amount) === null && desiredAmountText(nutrientDailyDesired()['Copper, Cu']) === '' && desiredAmountText({ max: 350, maxFrom: 'supplements' }) === 'max 350 suppl.'`));
    await t.open('setting/dri/'); await t.loaded();
    t.check('cleared boxes are still clear after a refresh', await t.eval(`(() => { const v = (n) => [...document.querySelectorAll('#reference-body tr[data-nutrient="' + n + '"] input')].map((e) => e.value + e.placeholder).join('/'); return [v('Potassium, K'), v('Selenium, Se'), v('Copper, Cu'), v('Sodium, Na'), $('#reference-body tr[data-nutrient="Copper, Cu"]').cells[3].textContent, document.querySelectorAll('#reference-body .reference-changed').length].join('|'); })()`) === 'Off/|60/Off|Off/Off|Off|Off|0' || console.log(await t.eval(`[...document.querySelectorAll('#reference-body .reference-changed')].map((e) => e.closest('tr').dataset.nutrient + e.textContent).join()`)));
    t.check('a food in µg is held to a minimum in mg', await t.eval(`(() => {
      const kept = [aggregateFoodIntake, findNutritionEntry, parseMicronutrients, micronutrientScaleFactor, dailySupplements, nutrientDailyDesired];
      aggregateFoodIntake = () => [{ name: 'tea' }]; findNutritionEntry = () => ({}); micronutrientScaleFactor = () => 1; dailySupplements = () => ({});
      parseMicronutrients = () => ({ 'Fluoride, F': { unit: 'µg', amount: 36 } });
      nutrientDailyDesired = () => ({ 'Fluoride, F': { unit: 'mg', amount: 4, kind: 'floor' } });
      try { const [n] = aggregateMicronutrientIntake(null, null, [[{}]]).nutrients; return n.unit === 'µg' && n.severity === 'severe'; } finally { [aggregateFoodIntake, findNutritionEntry, parseMicronutrients, micronutrientScaleFactor, dailySupplements, nutrientDailyDesired] = kept; }
    })()`));
    t.check('a pantry item in the supplements counts all it holds, beside the rest', await t.eval(`(() => {
      const kept = [aggregateFoodIntake, findNutritionEntry, dailySupplements];
      aggregateFoodIntake = () => []; findNutritionEntry = (name) => (name === 'Tap Water' ? { name, amount: '100g', micronutrients: JSON.stringify({ Water: { unit: 'g', amount: 99.9 }, 'Calcium, Ca': { unit: 'mg', amount: 3 }, 'Fluoride, F': { unit: 'µg', amount: 13.7 } }) } : null);
      dailySupplements = () => ({ 'Calcium, Ca': { unit: 'mg', amount: 50 }, 'Tap Water': { unit: 'g', amount: 2400 } });
      try { const of = Object.fromEntries(aggregateMicronutrientIntake(null, null, [[{}]]).nutrients.map((n) => [n.name, n])); return !of['Tap Water'] && of['Calcium, Ca'].supplementPerDay === 122 && of['Calcium, Ca'].perDay === 122 && of.Water.perDay === 2397.6 && convertNutrientAmount('Fluoride, F', of['Fluoride, F'].perDay, of['Fluoride, F'].unit, 'µg').toFixed() === '329'; } finally { [aggregateFoodIntake, findNutritionEntry, dailySupplements] = kept; }
    })()`));
    t.check('your own low threshold is saved and used', await t.eval(`$('#reference-gap-pct').value === '40' && nutrientGapSeverity('floor', 39, 100) === 'severe' && nutrientGapSeverity('floor', 45, 100) === null`));
    t.check('the profile comes back', await t.eval(`$('#reference-sex').value === 'female' && $('#reference-age').value === '30' && $('#reference-height').value === '175' && $('#reference-life-stage').value === 'pregnant' && $('#reference-smoking').value === 'yes'`));
    t.check('your own amounts come back too', await t.eval(`$('#reference-tei').value === '1900' && $('${'#reference-body tr[data-nutrient="Calcium, Ca"] input'}').value === '1200' && [...document.querySelectorAll('#reference-body tr[data-nutrient="Zinc, Zn"] input')][1].value === '30'`));
    await t.eval(`(() => { const e = $('#reference-tei'); e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await t.click('#reference-save-btn');
    await t.until(`getSetting('NUTRIENT_TEI_KCAL', null) === null && !$('#reference-save-btn').dataset.busy`);
    await t.open('setting/plan/'); await t.loaded();
    await t.set('#formula-ein', '2000');
    await t.click('#formula-save-btn');
    await t.until(`Number(currentSettings.FAT_DESIRED_G_MIN) === 44`);
    t.check('a plan saved in Plan moves the bands, on DRI\'s rules', await t.eval(`(() => { const d = JSON.parse(currentSettings.MICRONUTRIENT_DAILY_DESIRED_JSON); return Number(currentSettings.PROTEIN_G_PER_KG_LBM_MIN) === 2 && d['Total lipid (fat)'].amount === 44 && d['Total lipid (fat)'].max === 78 && d['Calcium, Ca'].amount === 1200 && d['Calcium, Ca'].custom.join() === 'amount'; })()`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  // Works offline, on a server of its own that can go away, under /health/ as on GitHub Pages.
  async offline(t) {
    let down = false;
    const site = createServer((req, res) => {
      if (down || !req.url.startsWith('/health/')) { req.socket.destroy(); return; }
      req.url = req.url.slice('/health'.length);
      serveFile(req, res);
    });
    await new Promise((r) => { site.listen(0, 'localhost', r); });
    const root = `http://localhost:${site.address().port}/health/`;
    const ready = `document.readyState === 'complete' && typeof dashboardDataLoaded !== 'undefined' && dashboardDataLoaded && !('routing' in document.documentElement.dataset)`;
    const open = async (path) => {
      await t.eval(`(window.__left = true)`);
      await t.cdp('Page.navigate', { url: root + path });
      await t.until(`!window.__left && ${ready}`);
    };
    const connect = async (on) => {
      down = !on;
      if (!on) site.closeAllConnections();
      await t.cdp('Network.emulateNetworkConditions', { offline: !on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    };
    const toast = `($('#undo-toast').hidden ? '' : $('#undo-toast-message').textContent)`;
    const rows = `${sheet('Physique')}.slice(1).filter((r) => r[0])`;
    const save = async (values) => {
      await t.until(`shown('#physique-modal') && $('#physique-date').value`);
      for (const [id, value] of Object.entries(values)) await t.set(`#physique-${id}`, value);
      await t.click('#physique-form button[type="submit"]');
      await sleep(100);
      await t.until(`!$('#physique-form button[type="submit"]').dataset.busy`);
    };
    // Another device's change to a day: a cell by its header.
    const elsewhere = (date, header, value) => t.eval(`(() => { const book = JSON.parse(localStorage.__fake_sheet); const tab = book.sheets.find((s) => s.title === 'Physique').rows; tab.find((r) => r[0] === '${date}')[tab[0].indexOf('${header}')] = ${JSON.stringify(value)}; localStorage.__fake_sheet = JSON.stringify(book); return true; })()`);
    const cell = (date, header) => t.eval(`(() => { const tab = ${sheet('Physique')}; return tab.find((r) => r[0] === '${date}')?.[tab[0].indexOf('${header}')] ?? null; })()`);
    const waiting = `JSON.parse(localStorage.health_offline_days || '[]')`;
    const online = async () => { await connect(true); await t.until(`!window.__left && ${ready} && !startedOffline && !usingOfflineCopy() && !resumeWanted && !sendingOfflineDays`, 30000); await sleep(200); };

    await t.cdp('Page.navigate', { url: root });
    await t.until(`shown('#signin-btn') && tokenClient !== null`);
    await t.click('#signin-btn'); await t.until(`shown('#create-sheet-btn')`);
    await t.click('#create-sheet-btn'); await t.until(ready);
    await open('log/add/');
    await save({ date: '2026-03-01', 'body-mass': '80', consumption: '100g Onion' });
    const beats = async (ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await t.eval(`!!$('.heartbeat')`)) return true; return false; };
    await open('');
    t.check('connected: the heartbeat runs along the icon card', await beats(6000));
    await sleep(2500);
    // The browser refuses an animation whose points turn back (motion.js, tracePoints).
    const motion = readFileSync(join(ROOT, 'asset/script/motion.js'), 'utf8');
    const tracePoints = new Function(`const BEAT_MIDDLE_PX = 24; ${motion.match(/const PULSE = [\s\S]*?const PULSE_PEAK_PX = \d+;/)[0]} ${motion.match(/function tracePoints[\s\S]*?\n {2}\}/)[0]} return tracePoints;`)();
    const turnsBack = Array.from({ length: 1400 }, (_, i) => i + 60).filter((width) => tracePoints(width, Math.max(1, Math.round(width / 190))).some(([x], i, all) => i && x < all[i - 1][0]));
    t.check('its points run left to right at every width', !turnsBack.length || console.log(turnsBack.join()));
    t.check('one trace, on the breadcrumb after its text', await t.eval(`(() => { const all = document.querySelectorAll('.heartbeat'); const box = all[0].getBoundingClientRect(); const gear = $('#health > .page-crumb > .page-crumb-setting').getBoundingClientRect(); const text = $('#health > .page-crumb .page-crumb-current').getBoundingClientRect(); return all.length === 1 && Math.abs(box.top + box.height / 2 - (text.top + text.height / 2)) < 3 && box.left > $('#health > .page-crumb .page-crumb-current').getBoundingClientRect().right && gear.left - box.right >= 7 && gear.left - box.right < 10; })()`));
    await t.shot('heartbeat');
    for (const path of ['log/', 'log/2026-03-01/', 'chart/', 'setting/plan/', 'setting/']) {
      await open(path);
      t.check(`and on /${path}`, await beats(6000));
    }
    await open('');
    t.check('off: nothing is kept on the device', await t.eval(`caches.keys().then((k) => k.length === 0 && !navigator.serviceWorker.controller)`));
    await t.eval(`(currentSettings, saveSettingValues({ GROQ_API_KEY: 'secret-key' }).then(() => true))`);

    await open('');
    await t.click('#account-menu-btn');
    t.check('the switch is under Clear cache', await t.eval(`$('#clear-cache-btn').nextElementSibling.contains($('#offline-switch')) && shown('#offline-switch') && !$('#offline-switch').checked`));
    await t.click('#offline-switch');
    await t.until(`/Works offline is on/.test(${toast})`);
    await t.shot('offline-menu');
    t.check('on: the app, the tab list and the four tabs are kept', await t.eval(`(async () => (await (await caches.open('health-sheet')).keys()).length === 5 && !!(await (await caches.open('health-app')).match(new URL('app.html', document.baseURI))))()`));
    await t.eval(`(document.body.click(), true)`);
    await sleep(500);
    t.check('and the heartbeat stops on every page', !await beats(5000));
    t.check('but never an API key', await t.eval(`(async () => { const c = await caches.open('health-sheet'); const all = await Promise.all((await c.keys()).map(async (k) => (await c.match(k)).text())); return !all.join().includes('secret-key'); })()`));

    // No internet: the app opens by itself, on any address.
    await connect(false);
    await t.eval(`(localStorage.removeItem('health_token'), true)`);
    for (const path of ['', 'log/', 'pantry/onion/', 'setting/plan/', 'setting/']) {
      await open(path);
      t.check(`offline, /${path} opens`, await t.eval(`offlineNow() && usingOfflineCopy() && !shown('#signin-btn') && shown('#account-menu-btn') && !$('#dashboard-error')`));
    }
    await open('log/add/');
    await save({ date: '2026-03-02', 'body-mass': '79.5', consumption: '200g Onion' });
    t.check('a new day is saved on the device, and says so', await t.eval(`/Saved on this device/.test(${toast}) && ${waiting}.length === 1 && ${rows}.length === 1`));
    await t.shot('offline-saved');
    await save({ 'body-mass': '79.4' });
    t.check('saving it again keeps one', await t.eval(`${waiting}.length === 1 && ${waiting}[0].day.bodyMass === 79.4 && ${waiting}[0].base === null`));
    await open('log/2026-03-01/');
    await save({ 'body-mass': '80.2' });
    await open('log/');
    t.check('the waiting days show in the table', await t.eval(`allPhysiqueEntries.length === 2 && savedPhysiqueDay('2026-03-02').bodyMass === 79.4 && savedPhysiqueDay('2026-03-01').bodyMass === 80.2`));
    await t.click('#account-menu-btn');
    t.check('the menu counts them', await t.eval(`$('#offline-days-btn').textContent === '2 days to send' && shown('#offline-days-btn')`));
    t.check('nothing else is written from the copy', await t.eval(`saveSettingValues({ HEIGHT_CM: 1 }).then(() => false, (e) => /needs a connection/.test(e.message))`));
    await t.click('#clear-cache-btn'); await sleep(500);
    t.check('Clear cache keeps the files the app needs', await t.eval(`/needs a connection/.test(${toast}) && caches.has('health-app')`));

    // Back, with a new sign-in: the page reloads itself.
    await t.eval(`(localStorage.health_token = JSON.stringify({ token: 'fake', expiresAt: Date.now() + 3.6e6 }), window.__left = true)`);
    await online();
    t.check('back online, both are sent by themselves', await t.eval(`${waiting}.length === 0 && ${rows}.length === 2`) && await cell('2026-03-01', 'Body Mass') === 80.2 && await cell('2026-03-02', 'Body Mass') === 79.4);
    t.check('and reported', await t.eval(`/^Sent to your sheet: .+, .+\\.$/.test(${toast})`));
    t.check('with their derived figures', await t.eval(`(savedPhysiqueDay('2026-03-02').mass?.m_avg ?? null) !== null`));

    // The connection drops with the form open; meanwhile the day changes elsewhere.
    await open('log/2026-03-01/');
    await connect(false);
    await save({ 'body-mass': '70' });
    await elsewhere('2026-03-01', 'Body Mass', 81);
    await elsewhere('2026-03-01', 'Consumption', '300g Onion');
    await online();
    t.check('a day changed in the sheet is not overwritten', await cell('2026-03-01', 'Body Mass') === 81 && await t.eval(`${waiting}.length === 1 && ${waiting}[0].conflict`));
    t.check('both versions are shown', await t.eval(`shown('#offline-modal') && /This device/.test($('.offline-conflict').innerText) && /70/.test($('.offline-conflict').innerText) && /81/.test($('.offline-conflict').innerText) && /300g Onion/.test($('.offline-conflict').innerText)`));
    await t.shot('offline-conflict');
    const pick = (text) => t.eval(`([...document.querySelectorAll('.offline-actions button')].find((b) => b.title === ${JSON.stringify(text)}).click(), true)`);
    await elsewhere('2026-03-01', 'Body Mass', 82);
    await pick("Use this device's"); await sleep(600);
    t.check('nor one that changed again since it was shown', await cell('2026-03-01', 'Body Mass') === 82 && await t.eval(`${waiting}.length === 1 && /82/.test($('.offline-conflict').innerText)`));
    await pick("Use this device's"); await t.until(`${waiting}.length === 0`); await sleep(300);
    t.check("this device's, once chosen, is written", await cell('2026-03-01', 'Body Mass') === 70 && await t.eval(`!shown('#offline-modal')`));

    // A food's form opened without internet keeps its row number: nothing reloads under it.
    await connect(false);
    await open('pantry/onion/');
    await t.until(`isFormOpen()`);
    await connect(true); await sleep(1500);
    t.check('back online, an open form is left alone', await t.eval(`isFormOpen() && startedOffline`));
    await t.eval(`(document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; }), sessionStorage.removeItem(RESUME_RELOAD_KEY), window.__left = true)`);
    await online();

    await open('log/2026-03-01/');
    await connect(false); await save({ 'body-mass': '60' }); await elsewhere('2026-03-01', 'Body Mass', 75); await online();
    await pick("Keep your sheet's"); await sleep(300);
    t.check("keeping the sheet's leaves it alone", await cell('2026-03-01', 'Body Mass') === 75 && await t.eval(`${waiting}.length === 0`));

    // The write arrives, its answer doesn't: sending must not add the day twice.
    await open('log/add/');
    await t.eval(`(window.__loseWriteAnswer = true)`);
    await save({ date: '2026-03-05', 'body-mass': '78' });
    await t.until(`${waiting}.length === 0 && !sendingOfflineDays`);
    t.check('a lost answer adds no second row', await t.eval(`${rows}.filter((r) => r[0] === '2026-03-05').length === 1`));

    // Another device logged the same new day; a row moved.
    await open('log/add/');
    await connect(false); await save({ date: '2026-03-06', 'body-mass': '77' });
    await t.eval(`(() => { const book = JSON.parse(localStorage.__fake_sheet); const tab = book.sheets.find((s) => s.title === 'Physique').rows; const row = Array(tab[0].length).fill(''); row[0] = '2026-03-06'; row[1] = 90; tab.splice(1, 0, row); localStorage.__fake_sheet = JSON.stringify(book); return true; })()`);
    await online();
    t.check('a day logged elsewhere too is a choice, not a second row', await t.eval(`shown('#offline-modal') && ${rows}.filter((r) => r[0] === '2026-03-06').length === 1`) && await cell('2026-03-06', 'Body Mass') === 90);
    await t.click('#offline-modal-close-btn');
    await t.click('#account-menu-btn');
    t.check('and waits in the menu', await t.eval(`$('#offline-days-btn').textContent === '1 day to review'`));
    await t.click('#offline-switch'); await sleep(300);
    t.check('the switch stays on while a day waits', await t.eval(`$('#offline-switch').checked && offlineModeOn()`));
    await t.click('#offline-days-btn'); await pick("Keep your sheet's"); await sleep(200);
    await t.click('#offline-switch'); await t.until(`/Works offline is off/.test(${toast})`);
    t.check('off again: nothing stays on the device', await t.eval(`Promise.all([caches.keys(), navigator.serviceWorker.getRegistrations()]).then(([c, r]) => !c.length && !r.length && !localStorage.health_offline)`));
    const real = t.errors.filter((e) => !/Failed to load resource|ERR_|net::/.test(e));
    t.check('no script errors', !real.length || console.log(real));
    site.close(); site.closeAllConnections();
  },
  // Another project may have been served on this address: its files, still in the browser under the
  // same names, must not run here.
  async stale(t) {
    const names = ['script/section-page.js', 'script/app.js', 'script/theme-boot.js', 'style/style.css'];
    let old = true;
    const mixed = createServer((req, res) => {
      if (old) { res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'max-age=9999' }); res.end(req.url === '/before/' ? names.map((n) => `<script src="/asset/${n}"></script>`).join('') : 'window.STALE = true;'); return; }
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
    // The first page has no icon, and the browser may ask for one late.
    const errors = t.errors.filter((e) => !e.includes('/favicon.ico'));
    t.check("another project's cached files are never used", await t.eval('window.STALE === undefined') && (!errors.length || console.log(errors)));
    mixed.close();
  },
  async heatmap(t) {
    await t.newUser();
    await t.eval(`(() => { const book = JSON.parse(localStorage.__fake_sheet); const row = (i) => { const d = new Date(); d.setDate(d.getDate() - i); return [isoFromDate(d), 82 - i / 100, '', '23:00', '07:00', 8, '', '100g Almond', '', 1500 + (i * 97) % 900, 100, 25, 60, 200, 200, '30x Leg Press', 30, 200]; };
      const rows = (tab) => book.sheets.find((s) => s.title === tab).rows;
      for (let i = 100; i >= 0; i--) rows('Physique').push(row(i));
      rows('Setting').push(['PROFILE_JSON', JSON.stringify({ height_cm: 175, birth_date: '1990-05-01', sex: 'male' }), '']);
      localStorage.__fake_sheet = JSON.stringify(book); return true; })()`);
    // A load does only what its page needs.
    await t.open(''); await t.loaded(); await sleep(600);
    const built = `['#health-heatmap > span', '#physique-body tr', '#nutrition-body tr'].map((q) => document.querySelectorAll(q).length > 0).join()`;
    t.check('Home builds no other page', await t.eval(built) === 'false,false,false');
    t.check('and reads the sheet in one request', await t.eval(`(() => { const sheet = __requests.filter((r) => /spreadsheets/.test(r)); return /values:batchGet$/.test(sheet[0]) && !/^GET .*values/.test(sheet[1] || '') && !__requests.some((r) => /^GET .*Physique/.test(r)); })()`) || console.log(await t.eval(`__requests.join(' | ')`)));
    t.check('Google\'s file picker waits until it is needed', await t.eval(`!$('script[src*="apis.google.com"]')`));
    for (const [page, at] of [['log', 'false,true,false'], ['pantry', 'false,true,true'], ['chart', 'true,true,true']]) {
      await t.eval(`(navigateSectionPage($('.panel[data-route="${page}"]')), true)`); await sleep(300);
      t.check(`${page} is built when it opens`, await t.eval(built) === at);
    }
    await t.open('chart/'); await t.loaded(); await sleep(600);
    await t.eval(`([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '3m' && b.checkVisibility()).click(), true)`); await sleep(500);
    const gaps = await t.eval(`(() => { const x = [...new Set([...document.querySelectorAll('#health-heatmap > span')].map((e) => Math.round(e.getBoundingClientRect().left)))].sort((a, b) => a - b); return x.slice(1).map((v, i) => v - x[i]); })()`);
    t.check('Daily Progress: months are no further apart than weeks', gaps.length > 3 && Math.max(...gaps) - Math.min(...gaps) <= 1);
    t.check('each month is a block of its own', await t.eval(`(() => { const cells = [...document.querySelectorAll('#health-heatmap > span')]; const at = cells.findIndex((e, i) => i && e.textContent === '1'); return parseInt(cells[at].style.gridColumn) === parseInt(cells[at - 1].style.gridColumn) + 1; })()`));
    t.check('every day has a square of its own', await t.eval(`new Set([...document.querySelectorAll('#health-heatmap > span')].map((e) => e.style.gridArea || e.style.gridColumn + e.style.gridRow)).size === document.querySelectorAll('#health-heatmap > span').length`));
    t.check('a day is dark green on its desired intake, lighter away from it, then too low or too high', await t.eval(`(() => { const day = isoFromDate(daysAfter(new Date(), -1)), today = isoFromDate(new Date()); const at = (kcal, date = day) => intakeGrade(kcal, 2000, date); const [dark, light] = [0, 1].map((x) => lerpHex(chartColor('--chart-good-high'), chartColor('--chart-good-light'), x));
      return [at(1399).name, at(2601).name, at(300, today).name, at(2601, today).name].join() === 'Too low,Too high,In progress,Too high' && at(2000).color === dark && [1400, 2600].every((k) => at(k).color === light) && [1800, 2200].every((k) => ![dark, light].includes(at(k).color)); })()`));
    t.check('Caloric Intake leaves those names out of its own', await t.eval(`(() => { renderHealthIntakeChart(physiqueAsHealthEntries()); const text = $('#health-intake-legend').textContent; return /Protein/.test(text) && !/Too low|On target|Too high|In progress/.test(text); })()`));
    t.check('its legend names too low and too high', await t.eval(`/Too low.*On target.*Too high/s.test($('#health-heatmap-legend').textContent)`));
    // The card is as tall as the squares at every range.
    const heights = [];
    for (const range of ['1m', '3m', '6m', '1y']) {
      await t.eval(`([...document.querySelectorAll('#health-range button')].find((b) => b.textContent.trim() === '${range}').click(), true)`); await sleep(300);
      const [box, inside, cell] = await t.eval(`[$('.health-heatmap-box').getBoundingClientRect().height - (({ offsetHeight, clientHeight }) => offsetHeight - clientHeight)($('.health-heatmap-box > .table-responsive')), $('#health-heatmap-months').getBoundingClientRect().bottom - $('#health-heatmap').getBoundingClientRect().top, $('#health-heatmap > span').getBoundingClientRect().height]`);
      heights.push(box);
      t.check(`${range}: the heatmap's box is as tall as its squares`, Math.abs(box - inside) <= 1 && cell >= 11 || console.log(box, inside, cell));
      await t.eval(`($('#health-heatmap').scrollIntoView({ block: 'center' }), true)`); await sleep(300);
      await t.shot(`heatmap-${range}`);
    }
    t.check('a year is shorter than a month', heights[3] < heights[0] || console.log(heights));
    // Every Range row is one line, its buttons as close as Micronutrient's.
    for (const [path, id] of [['chart/', 'health-range'], ['insight/food/', 'insight-range'], ['micronutrient/', 'micronutrients-range']]) {
      await t.open(path); await t.loaded(); await t.until(`shown('#${id} button')`);
      for (const width of [320, 390, 1400]) {
        await t.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 821 }); await sleep(250);
        const row = await t.eval(`(() => { const all = [...$('#${id}').children].map((e) => e.getBoundingClientRect()); const card = $('#${id}').closest('.card').getBoundingClientRect(); return [all.every((r) => Math.abs(r.top - all[0].top) < 2), all[0].left >= card.left && all.at(-1).right <= card.right, Math.round(all[1].left - all[0].right)].join(); })()`);
        t.check(`${path} ${width}px wide: its ranges are on one line, as close`, row === `true,true,${width < 641 ? 3 : 8}` || console.log(row));
        await t.shot(`range-${id}-${width}`);
      }
    }
  },
  async layout(t) {
    await t.newUser();
    // The widest scrollbar seen while a page builds and moves in, against the one it keeps.
    const { identifier } = await t.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { window.__bar = 0; const f = () => { if (document.body) window.__bar = Math.max(window.__bar, innerWidth - document.documentElement.clientWidth); requestAnimationFrame(f); }; requestAnimationFrame(f); })()` });
    for (const path of ['log/', 'insight/', 'pantry/add/', 'setting/']) {
      await t.eval(`(location.href = '/${path}', true)`); await t.until(`location.pathname === '/${path}' && typeof dashboardDataLoaded !== 'undefined' && dashboardDataLoaded`); await sleep(1200);
      const [seen, kept] = await t.eval('[window.__bar, innerWidth - document.documentElement.clientWidth]');
      t.check(`/${path} shows no scrollbar it doesn't need`, seen === kept || console.log(seen, kept));
    }
    // Opened in place: a tile, then a form.
    for (const [from, tile, to] of [['', '.page-tile[data-route="log"]', '/log/'], ['pantry/', '#add-nutrition-btn', '/pantry/add/']]) {
      await t.open(from); await t.loaded(); await sleep(900);
      await t.eval(`(window.__bar = 0, $('${tile}').click(), true)`); await sleep(60);
      const before = await t.eval('(window.__bar = 0, innerWidth - document.documentElement.clientWidth)'); await sleep(1300);
      const [seen, kept, held] = await t.eval('[window.__bar, innerWidth - document.documentElement.clientWidth, document.documentElement.style.overflow]');
      t.check(`nor does ${to} opened in place`, await t.eval(`location.pathname === '${to}'`) && seen === kept && held === '' || console.log(before, seen, kept, held));
    }
    await t.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await t.open('chart/'); await t.loaded();
    const ranges = `[...document.querySelectorAll('h3')].map((e) => e.textContent).filter((x) => /Rotation/.test(x)).join()`;
    const named = (name) => ['Protein Source', 'Activity', 'Protein Source', 'Activity'].map((x) => `${x} Rotation (${name})`).join();
    t.check('every Rotation card names its range', await t.eval(ranges) === named('Month') || console.log(await t.eval(ranges)));
    await t.eval(`([...document.querySelectorAll('#health-range button')].find((b) => b.textContent.trim() === '1w').click(), true)`);
    t.check('and follows the range buttons', await t.eval(ranges) === named('Week') || console.log(await t.eval(ranges)));
    const size = (width) => t.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    const box = (s) => t.eval(`(() => { const e = [...document.querySelectorAll('${s}')].filter((x) => x.checkVisibility()); const r = e.map((x) => x.getBoundingClientRect()); return [Math.round(Math.min(...r.map((x) => x.left))), Math.round(Math.max(...r.map((x) => x.right)))]; })()`);
    const pages = [['pantry/', '#dashboard .card'], ['log/add/', '.modal.form-page .card'], ['setting/plan/', '#dashboard .card']];
    for (const [path, cards] of pages) {
      await size(1500); await t.open(path); await t.loaded(); await sleep(500);
      const at = {};
      for (const width of [1920, 1500, 1390, 1200, 1000]) {
        await size(width); await sleep(400);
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
  async profile(t) {
    await t.newUser();
    await t.open('setting/ai/'); await t.loaded(); await t.until(`shown('#setting-ai')`);
    t.check('Setting has no Profile card, ♻️ or ➕', await t.eval(`!/birth date|healthy body mass|Profile/.test($('#setting').innerText) && !shown('#add-setting-btn') && shown('#settings-save-btn') && !/♻️/.test($('.action-bar').textContent)`));
    await t.set('#setting-ai [data-role="text"]', 'typed/model');
    await t.eval('refreshSettingsList(true).then(() => true)');
    t.check('a refresh keeps what is typed', await t.eval(`$('#setting-ai [data-role="text"]').value === 'typed/model'`));
    // What the card held is in Plan and DRI, and saves there.
    await t.eval(`saveSettingValues({ BIRTH_DATE: '1991-02-12' }).then(() => true)`);
    await t.open('setting/plan/'); await t.loaded(); await sleep(300);
    const planJson = { sex: 'female', height: '171', neck: '35', waist: '81', hip: '95', healthy: '66' };
    for (const [box, value] of Object.entries(planJson)) await t.set(`#formula-${box}`, value);
    await t.click('#formula-save-btn'); await t.until(`/^Saved/.test($('#undo-toast-message').textContent) && !$('#formula-save-btn').disabled`);
    t.check('Plan saves sex, height, girths and healthy body mass', await t.eval(`[getSettingString('SEX'), ...['HEIGHT_CM', 'NECK_CM', 'WAIST_CM', 'HIP_CM', 'BODY_MASS_HEALTHY_KG'].map((key) => getSetting(key, null))].join()`) === Object.values(planJson).join());
    t.check('BMR_cal is never 10% over the higher equation or under the lower', await t.eval(`(() => { const day = { BMR_mif: 1800, BMR_kat: 1600, BMR_adp: 1000 }; return [9000, 1980, 1900, 1440, 100].map((v) => clampBmrCal(v, day)).join() === '1980,1980,1900,1440,1440'; })()`));
    t.check('nor is one already in the sheet', await t.eval(`(() => { const day = parsePhysiqueBmr('{"BMR_mif":1800,"BMR_kat":1600,"BMR_cal":3000}'); return day.BMR_cal === 1980; })()`));
    t.check('Plan has the limit right above BMR_cal, 10% at first', await t.eval(`$('#formula-bmr-cal').closest('label').previousElementSibling.contains($('#formula-cal-limit')) && $('#formula-cal-limit').value === '10'`));
    await t.eval(`($('#formula-cal-limit').scrollIntoView({ block: 'center', behavior: 'instant' }), true)`); await t.shot('plan-limit');
    await t.set('#formula-intake-low', '30'); await t.set('#formula-cal-limit', '25'); await t.eval(`($('#undo-toast-message').textContent = '', true)`);
    await t.click('#formula-save-btn'); await t.until(`/^Saved/.test($('#undo-toast-message').textContent) && !$('#formula-save-btn').disabled`);
    t.check('a save writes its settings in one request', await t.eval(`!__requests.some((r) => /^PUT .*Setting/.test(r))`) || console.log(await t.eval(`__requests.join(' | ')`)));
    t.check('a typed limit is saved and used', await t.eval(`getSetting('BMR_CAL_LIMIT_PCT', null) === 25 && $('#formula-cal-limit').value === '25' && clampBmrCal(9000, { BMR_mif: 1800, BMR_kat: 1600 }) === 2250`));
    t.check('so is how far under is too low', await t.eval(`intakeLowPct() === 30 && $('#formula-intake-low').value === '30'`));
    await t.eval(`(delete currentSettings.BMR_CAL_LIMIT_PCT, true)`);
    // Logs no body could match: a huge intake at an unchanged mass, and next to none.
    const calibratedOn = (kcal) => t.eval(`(() => { const [was, first] = [allPhysiqueEntries, physiqueDatedCache]; allPhysiqueEntries = Array.from({ length: 40 }, (_, i) => ({ ...{ bedtime: null, wakeTime: null, sleep: null, deprivation: null, bmr: null, mass: null, consumption: '', breakdown: '', proteinIn: null, fiber: null, fat: null, carbohydrate: null, tef: null, workout: '', duration: null }, date: isoDateFromDays(i - 40), bodyMass: 80, caloriesIn: ${kcal}, caloriesOut: 100, row: i + 2 })); physiqueEntriesCache = physiqueDatedCache = null; bmrFiguresCache = new Map(); const f = computePhysiqueBmrFigures(isoDateFromDays(-1)); const r = computeBmrCalibration(null, 7, isoDateFromDays(-1), 4); allPhysiqueEntries = was; physiqueEntriesCache = null; physiqueDatedCache = first; bmrFiguresCache = new Map(); const at = (x) => [Math.round(0.9 * Math.min(f.BMR_mif, f.BMR_kat)), Math.round(1.1 * Math.max(f.BMR_mif, f.BMR_kat))].map((v) => Math.abs(v - x) <= 1).join(); return at(f.BMR_cal) + ' ' + at(r.bmrCal); })()`);
    t.check('whatever was logged, a day and Plan stop at the limits', await calibratedOn(9000) === 'false,true false,true' && await calibratedOn(200) === 'true,false true,false');
    await t.open('setting/dri/'); await t.loaded(); await sleep(300);
    await t.set('#reference-diet', 'vegetarian'); await t.set('#reference-smoking', 'yes'); await t.set('#reference-life-stage', 'lactating');
    await t.eval(`($('#undo-toast-message').textContent = '', true)`);
    await t.click('#reference-save-btn'); await t.until(`/^Saved/.test($('#undo-toast-message').textContent) && !$('#reference-save-btn').dataset.busy`);
    t.check('DRI saves diet, smoking and pregnancy', await t.eval(`['NUTRIENT_DIET', 'NUTRIENT_SMOKING', 'NUTRIENT_LIFE_STAGE'].map((key) => getSettingString(key)).join()`) === 'vegetarian,yes,lactating');
    t.check('neither swaps the real birth date', await t.eval(`JSON.parse(${sheet('Setting')}.find((r) => r[0] === 'PROFILE_JSON')[1]).birth_date`) === '1991-02-12');
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  // The phase history: edited in Plan, and each day on its own goal.
  async phase(t) {
    await t.newUser();
    const iso = (ago) => t.eval(`isoFromDate(daysAfter(new Date(), -${ago}))`);
    const [d40, d20, d10, d5, today] = await Promise.all([40, 20, 10, 5, 0].map(iso));
    const old = {
      PROFILE_JSON: '{"birth_date":"1990-05-01","of_another_app":1,"sex":"male","height_cm":175}', ANOTHER_APP: 'kept',
      PLAN_JSON: JSON.stringify({
        goals: [{ start: d40, goal: 'fat-loss', solve_for: 'EIN', weekly_fat_loss_kg: 0.6, activity_min: 60, sleep_desired_h: 8, plan_sleep_h: 7.5, body_mass_healthy_kg: 72, tei_kcal: 1700, macro_g: { protein: { min: 110, max: 135 } } }],
        parameters: { tef_pct: 10, glycogen_swing_kg: 1.9 }, macro_rules: { protein_g_per_kg_lbm: { min: 1.8, max: 2.2 } },
      }),
    };
    await t.eval(`(() => { const b = JSON.parse(localStorage.__fake_sheet); const rows = (tab) => b.sheets.find((s) => s.title === tab).rows;
      for (let i = 40; i >= 0; i--) rows('Physique').push([isoFromDate(daysAfter(new Date(), -i)), 84 - (40 - i) / 10, '', '23:00', '06:30', 7.5, '', '100g Almond', '', 1500 + (i * 97) % 900, 100, 25, 60, 200, 200, '30x Leg Press', 30, 200]);
      rows('Setting').splice(1, 9, ...Object.entries(${JSON.stringify(old)}).map(([k, v]) => [k, v, 'n'])); localStorage.__fake_sheet = JSON.stringify(b); return true; })()`);
    const setting = async () => Object.fromEntries((await t.eval(sheet('Setting'))).slice(1).map((r) => [r[0], r[1]]));
    const planJson = async () => JSON.parse((await setting()).PLAN_JSON);
    const days = `(() => { const e = physiqueAsHealthEntries(); const d = datesInRange('${d40}', '${today}'); return JSON.stringify([calorieDesiredSeries(e, d), byPhaseDay(e, d, (m) => [desiredBalanceKcal(m), getProteinDesiredBandG(e), getCalorieDesired(e, m)])]); })()`;
    await t.open('log/'); await t.loaded(); await sleep(1500);
    await t.open('chart/'); await t.loaded(); await sleep(300);
    const before = await t.eval(days);
    t.check('a setting\'s own row counts for nothing, only its JSON row', await t.eval(`(() => { const read = parseSettings([['WORKOUT_REP_SEC', 9], ['SEX', 'female'], ['PLAN_GOAL_JSON', '{"goal":"maintenance"}']]); return !('WORKOUT_REP_SEC' in read) && !('SEX' in read) && !('BODY_MASS_GOAL_MODE' in read); })()`));
    await t.open('setting/'); await t.loaded(); await sleep(700);
    t.check('a load of Setting writes nothing', await t.eval(`!__requests.some((r) => /^(PUT|POST) .*(values|batchUpdate)(?!:batchGet)/.test(r) && !/batchGet/.test(r))`) || console.log(await t.eval(`__requests.join(' | ')`)));

    // Plan: ➕, ✏️, 🗑️.
    await t.open('setting/plan/'); await t.loaded(); await sleep(400);
    const table = `[...document.querySelectorAll('#phase-history-body tr')].map((r) => r.cells[0].textContent + ' ' + r.cells[1].textContent).join()`;
    const form = `['phase-start', 'healthy', 'activity-min', 'plan-sleep-hours', 'tef-pct', 'weekly-loss'].map((id) => $('#formula-' + id).value).join()`;
    const save = async () => { await t.eval(`($('#undo-toast-message').textContent = '', true)`); await t.click('#formula-save-btn'); await t.until(`$('#undo-toast-message').textContent && !$('#formula-save-btn').disabled`); return t.eval(`$('#undo-toast-message').textContent`); };
    const edit = (n) => t.eval(`(document.querySelectorAll('#phase-history-body tr')[${n}].querySelector('button').click(), true)`);
    t.check('Plan opens on the saved phase, not on logged averages', await t.eval(form) === `${d40},72,60,7.5,10,-0.6` || console.log(await t.eval(form)));
    t.check('the only phase can\'t be deleted', await t.eval(`$('#phase-history-body button:last-child').disabled`));
    await t.click('#phase-add-btn');
    await t.set('#formula-phase-start', d40);
    t.check('two phases can\'t start on one day', /already starts/.test(await save()) && (await planJson()).goals.length === 1);
    await t.click('input[name="formula-goal-mode"][value="maintenance"]');
    t.check('Maintenance leaves the speed to you', await t.eval(`['weekly-loss-pct', 'weekly-loss'].every((id) => { const e = $('#formula-' + id); return shown('#formula-' + id) && !e.readOnly && !e.value && e.placeholder; }) && !shown('#formula-adapt-per-week')`));
    await t.set('#formula-weekly-loss', '0.2');
    t.check('and uses exactly what is typed, + a gain', await t.eval(`$('#formula-deficit').value === '+220' && +$('#formula-weekly-loss-pct').value > 0`));
    await t.set('#formula-weekly-loss-pct', '-0.5');
    t.check('as a percentage too', await t.eval(`$('#formula-weekly-loss').value === String(weeklyFatLossKgFromPct(-0.5, formulaBodyMassKg()))`));
    await t.eval(`(window.healthyBefore = $('#formula-healthy').value, true)`);
    await t.set('#formula-healthy', String(await t.eval(`formulaBodyMassKg() + 1`)));
    t.check('but no loss under the healthy mass', await t.eval(`$('#formula-save-btn').disabled`));
    await t.set('#formula-weekly-loss', '');
    t.check('where blank is a surplus', await t.eval(`!$('#formula-save-btn').disabled && +$('#formula-deficit').value > 0 && +$('#formula-ein').value > 0`));
    await t.set('#formula-healthy', await t.eval(`window.healthyBefore`));
    await t.set('#formula-weekly-loss', '0'); await t.set('#formula-phase-start', d10); await t.set('#formula-healthy', '80'); await t.set('#formula-activity-min', '30');
    await save();
    t.check('a new phase joins the history, newest first', await t.eval(table) === `${d10.slice(2)} Maintenance,${d40.slice(2)} Fat loss` && (await planJson()).goals[1].balance_weekly_kg === 0 || console.log(await t.eval(table)));
    await edit(1); await sleep(200);
    t.check('✏️ loads the old phase as it was saved', await t.eval(form) === `${d40},72,60,7.5,10,-0.6` || console.log(await t.eval(form)));
    await t.shot('phase-history');
    await t.set('#formula-weekly-loss', '-0.7'); await save();
    const [older, newer] = (await planJson()).goals;
    t.check('💾 changes that phase only', older.weekly_fat_loss_kg === 0.7 && older.activity_min === 60 && newer.goal === 'maintenance' && newer.activity_min === 30 && newer.body_mass_healthy_kg === 80);
    t.check('while the app stays on today\'s', await t.eval(`bodyMassGoal() === 'maintenance' && getSetting('BODY_MASS_HEALTHY_KG') === 80`));
    await edit(1); await t.set('#formula-weekly-loss', '-0.6'); await save();

    // Each day on its own phase.
    await t.open('chart/'); await t.loaded(); await sleep(400);
    const [was, now] = [JSON.parse(before), JSON.parse(await t.eval(days))];
    t.check('days before the change keep their targets', JSON.stringify(now[0].slice(0, 30)) === JSON.stringify(was[0].slice(0, 30)) && now[1].slice(0, 30).every(([balance, , { word }], i) => balance === was[1][i][0] && word === was[1][i][2].word) || console.log(now[1][0], was[1][0]));
    t.check('the start day has the new phase\'s', now[1][30][0] === 0 && now[1][30][2].isTarget && !now[1][29][2].isTarget || console.log(now[1][30]));
    t.check('Caloric Intake\'s legend names no single phase', await t.eval(`(() => { $('#health-intake-chart').scrollIntoView(); return true; })()`) && await t.until(`/Desired Intake/.test($('#health-intake-chart').closest('.card, .chart-card, section, div').parentElement.innerText)`).then(() => true));
    const summary = async (date) => { await t.open(`log/${date}/`); await t.loaded(); await t.until(`shown('#physique-derived')`); await sleep(400); return t.eval(`$('#physique-mass-rows').innerText + '\\n' + $('#physique-derived').innerText`); };
    const [oldDay, newDay] = [await summary(d20), await summary(d5)];
    const etaOf = (date) => t.eval(`(openPhysiqueForm(allPhysiqueEntries.find((p) => p.date === '${date}') ?? null, { date: '${date}' }), $('#physique-eta').textContent)`);
    const [oldEta, todayEta] = [await etaOf(d20), await etaOf(today)];
    const arrival = oldEta.match(/^(\d+) days? \((.+)\)$/);
    t.check('a day\'s ETA is its own: counted from its date, under its phase', arrival && Number(arrival[1]) > 0 && await t.eval(`shortYearDate(isoFromDate(daysAfter(new Date('${d20}T00:00'), ${arrival[1]}))) === '${arrival[2]}'`) || console.log(oldEta));
    await t.open(''); await t.loaded(); await t.until(`$('#today-status-eta-value').textContent !== '—'`);
    t.check('and today\'s is the Estimation card\'s', /band/.test(todayEta) && await t.eval(`$('#today-status-eta-value').textContent`) === todayEta || console.log(todayEta));
    t.check('Log judges a day by its own phase', / \/ 72 kg/.test(oldDay) && /-670/.test(oldDay) && / \/ 80 kg/.test(newDay) && !/-670/.test(newDay) || console.log(oldDay, newDay));
    // Insight: every mode sends the current goal, and an earlier phase the range reaches into.
    const insight = (mode, from) => t.eval(`(() => { const mode = INSIGHT_MODES['${mode}'], ctx = { from: '${from}', to: '${today}', question: '' }; const data = mode.gather(ctx.from, ctx.to); return insightSystemPrompt(mode, data) + '\\n=====\\n' + insightUserMessage(mode, data, ctx); })()`);
    const modes = await t.eval(`Object.keys(INSIGHT_MODES)`);
    for (const mode of modes) {
      const [system, both] = (await insight(mode, d20)).split('=====');
      t.check(`Insight ${mode} tells the AI of both phases`, /CURRENT goal/.test(system) && both.includes(`Current goal: Maintenance, since ${d10}`) && both.includes('Earlier phase: Fat loss') && both.includes(`Changed on ${d10}: goal Fat loss → Maintenance`) || console.log(both.slice(0, 1500)));
    }
    const [, one] = (await insight('food', d5)).split('=====');
    t.check('a range inside one phase names only its goal', /Current goal: Maintenance/.test(one) && !/Earlier phase|Changed on/.test(one));
    const [, recent] = (await insight('wellness', d5)).split('=====');
    t.check('the previous period\'s phase is told', /only in the previous period/.test(recent) && /Previous period \(.*\): Fat loss, then Maintenance/.test(recent) || console.log(recent.slice(0, 1500)));
    const [, wellness] = (await insight('wellness', d20)).split('=====');
    const whole = wellness.slice(wellness.indexOf('WHOLE PERIOD'));
    t.check('Wellness gives each phase its own averages', /FAT LOSS, .*\n[^]*\(max: [^]*MAINTENANCE, .*\n[^]*\(target: [^]*WHOLE PERIOD/.test(wellness) && !/\((max|min|target|desired|reference): /.test(whole) || console.log(wellness));
    t.check('a kept nutrient entry takes each phase\'s own grams', await t.eval(`(() => {
      const name = 'Carbohydrate, by difference';
      const read = (min) => JSON.parse(expandSettingGroups({ PLAN_JSON: JSON.stringify({ goals: [{ start: '2026-01-01', macro_g: { carb: { min, max: 200 } } }] }), DRI_MICRO_JSON: JSON.stringify({ [name]: { unit: 'g', amount: 132, max: 220, kind: 'floor' } }) }).MICRONUTRIENT_DAILY_DESIRED_JSON)[name];
      return read(106).amount === 106 && read(120).amount === 120 && read(106).max === 200 && read(106).kind === 'floor';
    })()`));
    t.check('no Pattern period mixes two phases', await t.eval(`gatherFatLossPattern('${d20}', '${today}', 7).periods.every((r) => r.phase === (r.weekStart >= '${d10}' ? 'Maintenance' : 'Fat loss') && !(r.weekStart < '${d10}' && r.weekEnd >= '${d10}'))`));
    t.check('an answer from an ended phase says so', await t.eval(`endedPhaseLabel('${d20} 08:00') === 'Fat loss' && endedPhaseLabel('${today} 08:00') === null`));

    await t.open('setting/plan/'); await t.loaded(); await sleep(300);
    await t.eval(`(document.querySelector('#phase-history-body tr button:last-child').click(), true)`); await t.until(`document.querySelectorAll('#phase-history-body tr').length === 1`);
    t.check('🗑️ asks first, then the phase before takes its days', t.errors.splice(0).filter((e) => !/404/.test(e)).join().startsWith('dialog: Delete the phase from') && await t.eval(`bodyMassGoal() === 'fat-loss' && $('#formula-phase-start').value === '${d40}'`));
    await t.phone(); await t.open('setting/plan/'); await t.loaded(); await sleep(400); await t.shot('phase-history-phone');
    t.check('the history fits a phone', await t.eval(`document.documentElement.scrollWidth <= 390`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  // Setting's JSON rows, edited in their tabs.
  async merge(t) {
    await t.newUser();
    const saved = {
      PROFILE_JSON: { height_cm: 175, birth_date: '1990-05-01', sex: 'male', supplements: { 'Magnesium, Mg': { unit: 'mg', amount: 200 } } },
      PLAN_JSON: {
        goals: [{ start: '2026-01-01', weekly_fat_loss_kg: 0.715, weekly_fat_loss_pct: 1, activity_min: 90, sleep_desired_h: 7.5, plan_sleep_h: 7, tei_kcal: 1500, macro_g: { protein: { min: 107, max: 130 }, fat: { min: 30, max: 53 } } }],
        parameters: { bmr_formula: 'katch', lbm_formula: 'navy', bmr_cal_period_days: 5, tef_pct: 14.7, rep_seconds: 4, glycogen_swing_kg: 1.9 },
        macro_rules: { protein_g_per_kg_lbm: { min: 1.8, max: 2.2 }, fiber_g_per_kg: { max: 0.5 } },
      },
      DRI_MICRO_JSON: { 'Calcium, Ca': { unit: 'mg', amount: 1200, max: 2500, kind: 'floor', custom: ['amount'] }, 'Magnesium, Mg': { unit: 'mg', amount: 420, max: 350, maxFrom: 'supplements', kind: 'floor' }, 'Sodium, Na': { unit: 'mg', amount: 2300, kind: 'ceiling' }, 'My own': { unit: 'mg', amount: 5, kind: 'floor' } },
      INSIGHT_PLAN_JSON: { LAST_GENERATED_AT: '2026-12-27 12:02', LAST_RESULT: 'Verdict: "fine"\nMore' },
    };
    await t.eval(`(() => { const b = JSON.parse(localStorage.__fake_sheet); const s = b.sheets.find((x) => x.title === 'Setting'); s.rows = [s.rows[0], ...Object.entries(${JSON.stringify(saved)}).map(([k, v]) => [k, JSON.stringify(v), 'n'])]; localStorage.__fake_sheet = JSON.stringify(b); return true; })()`);
    await t.open('chart/'); await t.loaded(); await sleep(300);
    t.check('each JSON row is read by its keys', await t.eval(`getSetting('WEEKLY_FAT_LOSS_PCT') === 1 && getSettingString('BMR_FORMULA') === 'katch' && getSetting('PROTEIN_DESIRED_G_MAX') === 130 && getSettingString('INSIGHT_PLAN_LAST_GENERATED_AT') === '2026-12-27 12:02' && nutrientDailyDesired().Protein.amount === 107`));

    // DRI's supplements: a new one's name comes from the nutrient list.
    await t.open('setting/dri/'); await t.loaded(); await t.until(`shown('#reference-supplements input')`);
    const kept = () => t.eval(`JSON.parse(${sheet('Setting')}.find((r) => r[0] === 'PROFILE_JSON')[1]).supplements`);
    const save = async (said) => { await t.eval(`($('#undo-toast-message').textContent = '', true)`); await t.click('#reference-save-btn'); await t.until(`${said}.test($('#undo-toast-message').textContent) && !$('#reference-save-btn').dataset.busy`); };
    t.check('DRI lists the saved supplements', await t.eval(`[...document.querySelectorAll('#reference-supplements input')].map((e) => e.dataset.supplement + e.value).join()`) === 'Magnesium, Mg200');
    const offered = async (text) => { await t.set('#reference-supplement-name', text); return t.eval(`[...document.querySelectorAll('#reference-supplement-suggestions li')].map((li) => li.textContent).join()`); };
    t.check('a new supplement\'s name is suggested', (await offered('vit')).split(',').includes('Vitamin D'));
    await t.eval(`([...document.querySelectorAll('#reference-supplement-suggestions li')].find((li) => li.textContent === 'Vitamin D').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })), true)`);
    t.check('picking one fills it in with its unit', await t.eval(`$('#reference-supplement-name').value === 'Vitamin D' && $('#reference-supplement-unit').value === 'µg' && !shown('#reference-supplement-suggestions')`));
    await t.set('#reference-supplement-amount', '25'); await t.click('#reference-supplement-add');
    t.check('➕ lists it', await t.eval(`$('#reference-supplements [data-supplement="Vitamin D (D2 + D3)"]').value === '25' && $('#reference-supplement-name').value === ''`));
    t.check('a listed name is suggested too, and points to its box', await offered('magn') === 'Magnesium' && (await t.set('#reference-supplement-name', 'magnesium'), await t.set('#reference-supplement-amount', '5'), await t.click('#reference-supplement-add'), await sleep(200), await t.eval(`/already listed/.test($('#undo-toast-message').textContent) && document.activeElement.dataset.supplement === 'Magnesium, Mg'`)));
    await t.set('#reference-supplement-name', 'Vitamin C'); await t.eval(`($('#reference-supplement-unit').value = 'IU', true)`); await t.click('#reference-supplement-add'); await sleep(200);
    t.check('a unit that can\'t be counted is refused', await t.eval(`/Vitamin C is counted in mg/.test($('#undo-toast-message').textContent)`));
    await t.eval(`($('#reference-supplement-name').focus(), true)`); await t.until('nutritionDataLoaded');
    await t.eval(`(allNutritionEntries[0].micronutrients = JSON.stringify({ Lycopene: { amount: 1, unit: 'µg' } }), true)`);
    t.check('the foods\' own nutrients are suggested', await offered('lyco') === 'Lycopene');
    await t.set('#reference-supplements [data-supplement="Magnesium, Mg"]', 'abc'); await t.set('#reference-supplement-name', 'Creatine'); await t.set('#reference-supplement-amount', '5'); await t.eval(`($('#reference-supplement-unit').value = 'g', true)`); await t.click('#reference-supplement-add');
    await save('/Magnesium: enter a number/');
    t.check('a wrong amount is refused', JSON.stringify(await kept()) === '{"Magnesium, Mg":{"unit":"mg","amount":200}}');
    await t.set('#reference-supplements [data-supplement="Magnesium, Mg"]', '260'); await save('/^Saved/');
    t.check('💾 saves them, a name of your own too', JSON.stringify(await kept()) === JSON.stringify({ 'Magnesium, Mg': { unit: 'mg', amount: 260 }, 'Vitamin D (D2 + D3)': { unit: 'µg', amount: 25 }, Creatine: { unit: 'g', amount: 5 } }) || console.log(await kept()));
    t.check('a nutrient DRI doesn\'t work out keeps its amount', await t.eval(`nutrientDailyDesired()['My own'].amount === 5`));
    await t.eval(`($('#reference-supplements').scrollIntoView({ block: 'center' }), true)`); await sleep(400); await t.shot('dri-supplements');
    t.check('every supplement has a 🗑️ on the right', await t.eval(`[...document.querySelectorAll('#reference-supplements .formula-row')].every((r) => r.querySelector('button').textContent === '🗑️') && new Set([...document.querySelectorAll('#reference-supplements button')].map((b) => Math.round(b.getBoundingClientRect().right))).size === 1`));
    await t.click('#reference-supplements .formula-row:last-child button');
    await t.until(`!/Creatine/.test(${sheet('Setting')}.find((r) => r[0] === 'PROFILE_JSON')[1]) && !/Creatine/.test($('#reference-supplements').innerText)`);
    t.check('🗑️ asks first', t.errors.splice(t.errors.indexOf('dialog: Delete Creatine?'), 1)[0] === 'dialog: Delete Creatine?');
    t.check('and deletes that one only', Object.keys(await kept()).join() === 'Magnesium, Mg,Vitamin D (D2 + D3)');
    // Typed but not added: 💾 takes it too, and drops a cleared one.
    await t.set('#reference-supplement-name', 'zinc'); await t.set('#reference-supplement-amount', '10');
    await t.set('#reference-supplements [data-supplement="Magnesium, Mg"]', ''); await save('/^Saved/');
    t.check('💾 saves the new ones and drops the cleared one', JSON.stringify(await kept()) === JSON.stringify({ 'Vitamin D (D2 + D3)': { unit: 'µg', amount: 25 }, 'Zinc, Zn': { unit: 'mg', amount: 10 } }) || console.log(await kept()));

    // Pressed emoji buttons bounce and glow like the sign-in key: ones that save, and ones that don't.
    const glowing = async (sel) => {
      const seen = await t.eval(`(async () => {
        const count = () => [...document.querySelectorAll('.btn')].filter((e) => getComputedStyle(e).animationName === 'signin-glow').length;
        const moving = () => document.querySelector('.icon-busy, .icon-settle');
        const wait = async (until, ms) => { for (const end = Date.now() + ms; !until() && Date.now() < end;) await new Promise((r) => setTimeout(r, 30)); };
        await wait(() => !moving(), 5000);
        $('${sel}').click();
        let most = 0;
        await wait(() => { most = Math.max(most, count()); return most > 0; }, 1000);
        await wait(() => !moving(), 8000);
        return { most, left: moving()?.className ?? '' };
      })()`);
      return (seen.most === 1 && !seen.left) || console.log(sel, seen);
    };
    t.check('💾 bounces and glows, then stops', await glowing('#reference-save-btn'));
    // A round copy glows over the page, on the button's own middle, clipped by nothing.
    const round = (sel) => t.eval(`(async () => { const b = [...document.querySelectorAll('${sel}')].find((e) => e.checkVisibility()); Motion.iconBusy(b); await new Promise((r) => setTimeout(r, 550)); const e = document.querySelector('.icon-busy'); return !!e && getComputedStyle(e).borderRadius === '50%' && Math.abs(e.offsetWidth - e.offsetHeight) <= 1 && e.parentElement === document.body && (() => { const [p, q] = [e, b].map((x) => x.getBoundingClientRect()); return Math.abs(p.left + p.width / 2 - q.left - q.width / 2) < 1.5 && Math.abs(p.top + p.height / 2 - q.top - q.height / 2) < 1.5; })(); })()`);
    const settle = async (sel) => { await t.eval(`(Motion.iconSettle([...document.querySelectorAll('${sel}')].find((e) => e.checkVisibility())), true)`); await sleep(1900); };
    for (const [name, sel] of [['❌', '.action-bar .page-action-close'], ['💾', '#reference-save-btn'], ['🗑️', '#reference-supplements button'], ['➕', '#reference-supplement-add']]) {
      t.check(`${name}'s glow is round`, await round(sel) || console.log(await t.eval(`(() => { const e = document.querySelector('.icon-busy'); return e && [getComputedStyle(e).borderRadius, e.offsetWidth, e.offsetHeight].join(); })()`)));
      await t.shot(`glow-${name.codePointAt(0).toString(16)}`); await settle(sel);
    }
    t.check('♻️ does too', await glowing('#reference-reset-btn'));
    t.check('➕ does too', await glowing('#reference-supplement-add'));

    // Setting's top card has an icon for each of its pages, and nothing of its own shows on them.
    for (const [page, panel, tile] of [['plan', '#health-plan-panel', 'Plan'], ['dri', '#reference-intakes-panel', 'Dietary Reference Intakes'], ['ai', '#setting-ai-panel', 'AI']]) {
      await t.open('setting/'); await t.loaded(); await sleep(300); if (page === 'plan') await t.shot('setting-icons');
      const icon = `#setting .page-tile[data-route="${page}"]`;
      t.check(`Setting's top card has an icon for ${tile}, the bottom bar none`, await t.eval(`(() => { const e = $('${icon}'); const cards = [...document.querySelectorAll('#setting .card')].filter((c) => c.checkVisibility()); return e.checkVisibility() && cards[0].contains(e) && e.querySelector('.page-tile-icon').textContent === '${{ plan: '🎛️', dri: '🎯', ai: '🤖' }[page]}' && e.querySelector('.page-tile-title').textContent === '${tile}' && !$('.action-bar [data-route="${page}"]'); })()`));
      await t.click(icon); await sleep(900);
      const alone = `location.pathname === '/setting/${page}/' && shown('${panel}') && !shown('#setting .page-tile')`;
      t.check(`it opens ${tile} as a page of its own, filled in`, await t.eval(`${alone} && $('${{ plan: '#formula-height', dri: '#reference-height', ai: '#setting-ai-provider' }[page]}').value === '${page === 'ai' ? 'groq' : '175'}'`));
      await t.click(`.action-bar .page-action-close`); await sleep(900);
      t.check(`${tile}'s ❌ goes back to Setting`, await t.eval(`location.pathname === '/setting/' && shown('#setting .page-tile') && !shown('${panel}')`));
      // Every frame of a load, from the first: no other Setting card is ever on screen.
      const watch = await t.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.strays = []; window.frames = 0; (function look() { window.frames++; document.querySelectorAll('#setting .card, #setting .page-tiles').forEach((e) => { if (e.checkVisibility({ visibilityProperty: true }) && !e.closest('${panel}')) strays.push(e.textContent.trim().slice(0, 20)); }); requestAnimationFrame(look); })();` });
      for (const from of [`setting/${page}/`]) {
        await t.cdp('Page.navigate', { url: `${SITE}${from}` });
        await sleep(200); await t.until(`location.pathname === '/setting/${page}/' && document.readyState === 'complete' && shown('${panel}')`);
        await t.loaded(); await sleep(300);
        t.check(`/${from} opens ${tile}, and no settings card shows while it loads`, await t.eval(`${alone} && window.frames > 5 && !window.strays.length`) || console.log(await t.eval(`window.frames + ' ' + window.strays.join()`)));
      }
      await t.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: (watch.result ?? watch).identifier });
      await t.loaded(); await t.shot(`page-${page}`);
    }
    await t.open(''); await t.loaded();
    t.check('the home bar\'s icons start at the left, beside the avatar', await t.eval(`(() => { const [bar, first, me] = ['.hub-actions', '.hub-actions > a', '#account-menu-btn'].map((q) => $(q).getBoundingClientRect()); return first.left - me.right < 30 && first.left - bar.left < 90; })()`));
    await t.shot('home');
    t.check('neither is on the home page', await t.eval(`!$('#health > .card .page-tile[data-route="plan"], #health > .card .page-tile[data-route="dri"]')`));

    // AI.
    await t.open('setting/ai/'); await t.loaded(); await t.until(`shown('#setting-ai')`);
    t.check('every box is in the body text\'s size', await t.eval(`[...document.querySelectorAll('#setting :is(input, select)')].filter((e) => e.checkVisibility()).every((e) => getComputedStyle(e).fontSize === getComputedStyle(document.documentElement).getPropertyValue('--text-body').trim())`));
    const oneSize = `new Set([...document.querySelectorAll('#setting-ai :is(.formula-name, .formula-unit, .btn, a, input, select)')].filter((e) => e.checkVisibility()).map((e) => getComputedStyle(e).fontSize)).size === 1`;
    t.check('its names, boxes and links are one size', await t.eval(oneSize));
    const visible = `[...document.querySelectorAll('#setting-ai .formula-row')].filter((r) => r.checkVisibility()).map((r) => r.querySelector('.formula-name').textContent).join()`;
    t.check('AI asks for the chosen provider only', await t.eval(visible) === 'AI provider,API key,Text model,Vision model,USDA API key');
    await t.set('#setting-ai [data-key="GROQ_API_KEY"]', 'test-key');
    await t.set('#setting-ai [data-provider="groq"] [data-role="text"]', 'some/model');
    t.check('a key is hidden until 👁️', await t.eval(`(() => { const i = $('#setting-ai [data-key="GROQ_API_KEY"]'); const hidden = i.type === 'password'; i.parentElement.querySelector('button').click(); return hidden && i.type === 'text'; })()`));
    await sleep(500); await t.shot('setting-ai');
    await t.click('#settings-save-btn');
    await t.until(`$('#undo-toast-message').textContent === 'Saved' && !$('#settings-save-btn').dataset.busy`);
    t.check('they save in one row', await t.eval(`aiProvider().name === 'Groq' && getSettingString('GROQ_API_KEY') === 'test-key' && aiModel(aiProvider(), 'text') === 'some/model' && JSON.parse(${sheet('Setting')}.find((r) => r[0] === 'AI_JSON')[1]).groq.api_key === 'test-key' && !${sheet('Setting')}.some((r) => /^(AI_PROVIDER|GROQ_)/.test(r[0]))`));
    await t.eval(`(() => { const s = $('#setting-ai-provider'); s.value = 'openrouter'; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    t.check('the other provider asks for its own', await t.eval(`$('#setting-ai [data-key="OPENROUTER_API_KEY"]').checkVisibility() && !$('#setting-ai [data-key="GROQ_API_KEY"]').checkVisibility()`));

    await t.eval(`saveSettingValues({ INSIGHT_PLAN_LAST_RESULT: 'A new answer', INSIGHT_PLAN_LAST_GENERATED_AT: '2027-01-01 08:00' }).then(() => true)`);
    t.check('a new answer goes in its one row', await t.eval(`(() => { const rows = ${sheet('Setting')}.filter((r) => r[0] === 'INSIGHT_PLAN_JSON'); return rows.length === 1 && rows[0][1] === JSON.stringify({ LAST_GENERATED_AT: '2027-01-01 08:00', LAST_RESULT: 'A new answer' }) && getSettingString('INSIGHT_PLAN_LAST_RESULT') === 'A new answer'; })()`));

    // Plan reopens as it was saved.
    const solve = `$('input[name="formula-solve-for"]:checked').value`;
    await t.open('setting/plan/'); await t.loaded(); await sleep(300);
    t.check('a pinned % opens Plan on Weekly fat loss %', await t.eval(`${solve} === 'FIXED_PCT' && $('#formula-weekly-loss-pct').value === '-1' && $('input[name="formula-pin-mode"]:checked').value === 'pct'`));
    await t.click('#formula-save-btn'); await t.until(`/^Saved/.test($('#undo-toast-message').textContent) && !$('#formula-save-btn').disabled`);
    await t.open('setting/plan/'); await t.loaded(); await sleep(200);
    t.check('the % itself comes back unchanged', await t.eval(`$('#formula-weekly-loss-pct').value === '-1' && getSetting('WEEKLY_FAT_LOSS_PCT', null) === 1`));
    t.check('Solve for has no Weekly fat loss, and one saved before opens on Calories', await t.eval(`!$('input[name="formula-solve-for"][value="DELTA_M"]') && (() => { const kept = currentSettings; currentSettings = { ...kept, PLAN_SOLVE_FOR: 'DELTA_M', WEEKLY_FAT_LOSS_PCT: '' }; const mode = savedSolveFor(); currentSettings = kept; return mode; })() === 'EIN'`));
    t.check('BMR_avg is gone, and one saved before runs on the equation', await t.eval(`!$('input[value="bmr_avg"]') && !$('#formula-bmr-avg') && (() => { const kept = currentSettings; currentSettings = { ...kept, BMR_BASIS: 'bmr_avg' }; const basis = bmrBasis(); currentSettings = kept; return basis; })() === 'bmr'`));
    t.check('Lean body mass and Basal metabolic rate come before Goal', await t.eval(`[...document.querySelectorAll('.formula-choices legend')].slice(0, 3).map((e) => e.textContent).join() === 'Lean body mass,Basal metabolic rate,Goal'`));
    t.check('opening Plan keeps a pinned intake', await t.eval(`(() => { const kept = currentSettings; const got = [1400, 1555, 1801].map((kcal) => { currentSettings = { ...kept, PLAN_SOLVE_FOR: 'DELTA_M', WEEKLY_FAT_LOSS_PCT: '', CALORIE_DESIRED_FIXED_KCAL: kcal }; openFormulaPlayground(); return $('#formula-ein').value; }).join(); currentSettings = kept; openFormulaPlayground(); return got; })()`) === '1400,1555,1801');
    // The forecast's closed form against the energy balance added up in small steps.
    t.check('a constant intake arrives on the day its energy balance does', await t.eval(`(() => { const p = { intakeKcal: 1500, bodyMassKg: 94, healthyKg: 80, heightCm: 170, age: 35, sex: 'male', met: 3, tau: 100, kappa: 3, formula: 'mifflin', tef: 13.5 }; const kept = currentSettings; currentSettings = { ...kept, BMR_BASIS: 'bmr' }; const { days } = projectHealthyDays(p); const { aBmr, bBmr, activityPerKg } = maintenanceAffineCoefficients(p); currentSettings = kept; let m = 94; let d = 0; while (m > 80 && d < 5000) { m += 0.01 * (1500 * 0.865 - aBmr - (bBmr + activityPerKg) * m) / 7700; d += 0.01; } return Math.abs(d - days) < 0.1 || [d, days].join(); })()`) === true);
    // Each goal shows and runs its own plan as soon as it is picked, and saves the same.
    // Without the intake typed on the DRI page, which the bands would keep to.
    const typedTei = await t.eval(`getSetting('NUTRIENT_TEI_KCAL', null)`);
    await t.eval(`saveSettingValues({ NUTRIENT_TEI_KCAL: '' }).then(() => true)`); await t.open('setting/plan/'); await t.loaded(); await sleep(200);
    const legends = `[...document.querySelectorAll('.formula-choices legend')].filter((e) => e.checkVisibility()).length`;
    const solves = `[...document.querySelectorAll('input[name="formula-solve-for"]')].filter((e) => e.checkVisibility()).map((e) => e.value).join()`;
    const plan = `[...['weekly-loss-pct', 'weekly-loss', 'deficit', 'ein'].map((id) => $('#formula-' + id).value)].join()`;
    for (const goal of ['lean-gain', 'maintenance', 'recomposition', 'fat-loss']) {
      const fat = goal === 'fat-loss';
      await t.click(`input[name="formula-goal-mode"][value="${goal}"]`); await sleep(100);
      t.check(`${goal} shows only its own choices`, await t.eval(`${legends} === ${fat ? 6 : 5} && ${solves} === '${fat ? 'EIN,HEALTHY_MASS,TAU,FIXED_PCT' : 'EIN,TAU'}' && shown('#formula-days') === ${fat}`));
      const picked = await t.eval(plan);
      if (goal === 'lean-gain') t.check('Lean gain is 0.25% a week as a surplus', await t.eval(`$('#formula-weekly-loss-pct').value === '+0.25' && +$('#formula-deficit').value > 150 && +$('#formula-ein').value > -$('#formula-maintenance').value && !$('#formula-weekly-loss-pct').matches('.formula-pct-over')`));
      if (goal === 'recomposition') t.check('Recomposition starts at maintenance', await t.eval(`$('#formula-deficit').value === '0'`));
      const protein = `[getSetting('PROTEIN_DESIRED_G_MIN', null), getSetting('PROTEIN_DESIRED_G_MAX', null)].join()`;
      if (fat) t.check('Fat loss comes back as it was', await t.eval(`${solve} === 'FIXED_PCT' && $('#formula-weekly-loss-pct').value === '-1' && +$('#formula-deficit').value < -500`));
      await t.eval(`($('#undo-toast-message').textContent = '', true)`);
      await t.click('#formula-save-btn'); await t.until(`$('#undo-toast-message').textContent && !$('#formula-save-btn').disabled`);
      const said = await t.eval(`$('#undo-toast-message').textContent`);
      const after = await t.eval(plan);
      t.check(`${goal} saves what it showed, its bands on its own calories`, said.startsWith('Saved') && !/Protein|Fat \d/.test(said) && (fat || !/pinned/.test(said)) && after === picked && await t.eval(`bodyMassGoal() === '${goal}' && getSetting('CARB_DESIRED_G_MIN', null) === Math.round(0.01 * getSetting('CARB_PCT_OF_KCAL_MIN', null) * $('#formula-ein').value / 4) && calorieDesiredDetail(formulaBodyMassKg()).kcal === +$('#formula-ein').value`) || console.log(said, picked, after));
      await t.open('setting/plan/'); await t.loaded(); await sleep(200);
      t.check(`${goal} reopens the same`, await t.eval(plan) === picked || console.log(await t.eval(plan), picked));
      await t.shot(`goal-${goal}`);
      t.check(`${goal} scales protein to ${goal === 'lean-gain' ? 'body' : 'lean'} mass`, await t.eval(`(() => { const m = formulaBodyMassKg(); const [mass, low, high] = ${goal === 'lean-gain'} ? [m, 1.6, 2.2] : [savedReferenceLbmKg() ?? readPlanLbm().lbmKg, getSetting('PROTEIN_G_PER_KG_LBM_MIN', 1.8), getSetting('PROTEIN_G_PER_KG_LBM_MAX', 2.2)]; return ${protein} === [Math.round(mass * low), Math.round(mass * high)].join(); })()`) || console.log(await t.eval(protein)));
      t.check(`${goal} keeps fiber's maximum at or over its minimum`, await t.eval(`getSetting('FIBER_DESIRED_G_MAX', null) >= getSetting('FIBER_DESIRED_G_MIN', null) && getSetting('FIBER_DESIRED_G_MIN', null) === Math.round(getSetting('FIBER_G_PER_1000_KCAL_MIN', null) * $('#formula-ein').value / 1000)`));
      if (goal === 'lean-gain') {
        await t.open('setting/dri/'); await t.loaded(); await sleep(200);
        const row = (name) => t.eval(`[...document.querySelectorAll('#reference-body tr[data-nutrient="${name}"] input')].map((e) => e.value).join()`);
        await t.set('#reference-body-mass', '79'); // nothing is logged
        t.check('DRI shows Lean gain\'s protein rule, not the other', await t.eval(`shown('#formula-protein-gain-min') && !shown('#formula-protein-per-kg-min') && $('#formula-protein-gain-min').value === '1.6'`) && await row('Protein') === await t.eval(protein) || console.log(await row('Protein')));
        await t.eval(`($('#formula-protein-gain-min').scrollIntoView({ block: 'center', behavior: 'instant' }), true)`); await t.shot('dri-lean-gain');
        await t.open('setting/plan/'); await t.loaded(); await sleep(200);
        // τ ↔ AEE: type either.
        const activity = () => t.eval(`[$('#formula-activity-min').value, -$('#formula-activity-kcal').value, Math.round(+$('#formula-met').value * $('#formula-body-mass-smooth').value * $('#formula-activity-min').value * $('#formula-met-o2').value / 200)].map(Number)`);
        await t.set('#formula-activity-kcal', '-400'); await sleep(100);
        const [typed, aee, burn] = await activity();
        t.check('typed activity calories give the minutes', typed > 0 && aee === 400 && burn === 400 || console.log(typed, aee, burn));
        const met = await t.eval(`$('#formula-met').value`);
        await t.set('#formula-met', String(met * 2)); await sleep(100);
        const [halved, held] = await activity();
        t.check('and hold when the MET changes', held === 400 && Math.abs(halved - typed / 2) <= 0.1 || console.log(halved, held));
        await t.set('#formula-met', met); await t.set('#formula-activity-min', '60'); await sleep(100);
        const [, back, implied] = await activity();
        t.check('typed minutes give the calories', back === implied && back !== 400 || console.log(back, implied));
        // f ↔ TEF: type either.
        const tefBoxes = () => t.eval(`['formula-tef-pct', 'formula-tef', 'formula-ein'].map((id) => +$('#' + id).value)`);
        const [savedShare] = await tefBoxes();
        await t.set('#formula-tef', '-300'); await sleep(100);
        const [share, digest, intake] = await tefBoxes();
        t.check('typed digestion calories give their share of the intake', digest === -300 && Math.abs(intake * share / 100 - 300) <= 0.5 || console.log(share, digest, intake));
        await t.set('#formula-activity-min', '120'); await sleep(100);
        const [lower, same, more] = await tefBoxes();
        t.check('and hold when the plan changes', same === -300 && more > intake && lower < share || console.log(lower, same, more));
        await t.set('#formula-tef-pct', String(savedShare)); await t.set('#formula-activity-min', '60'); await sleep(100);
        await t.click('input[name="formula-solve-for"][value="TAU"]'); await t.set('#formula-ein', '3000'); await sleep(100);
        t.check('solving for activity computes both boxes', await t.eval(`$('#formula-activity-kcal').readOnly && $('#formula-activity-min').readOnly`));
        t.check('Activity solves for the surplus, not a fat loss', await t.eval(`+$('#formula-activity-min').value > 0 && $('#formula-weekly-loss-pct').value === '+0.25' && Math.abs(3000 * (1 - $('#formula-tef-pct').value / 100) + +$('#formula-maintenance').value - $('#formula-deficit').value) < 5`) || console.log(await t.eval(plan), await t.eval(`$('#formula-activity-min').value`)));
        await t.open('setting/plan/'); await t.loaded(); await sleep(200);
      }
    }
    if (typedTei !== null) await t.eval(`saveSettingValues({ NUTRIENT_TEI_KCAL: ${typedTei} }).then(() => true)`);
    for (const mode of ['EIN', 'HEALTHY_MASS', 'TAU', 'FIXED_PCT']) {
      await t.set('#formula-body-mass-smooth', '80'); await t.set('#formula-healthy', '70');
      await t.click(`input[name="formula-solve-for"][value="${mode}"]`); await sleep(100);
      if (mode === 'HEALTHY_MASS') await t.set('#formula-days', '100');
      await t.eval(`($('#undo-toast-message').textContent = '', true)`);
      await t.click('#formula-save-btn');
      await t.until(`$('#undo-toast-message').textContent && !$('#formula-save-btn').disabled`);
      const said = await t.eval(`$('#undo-toast-message').textContent`);
      await t.open('setting/plan/'); await t.loaded(); await sleep(200);
      t.check(`Solve for ${mode} is still picked after a save and a refresh`, said.startsWith('Saved') && await t.eval(solve) === mode || console.log(said, await t.eval(solve)));
    }
    await t.phone();
    for (const [tab, at] of [['plan', '#health-plan-panel'], ['dri', '#reference-intakes-panel']]) {
      await t.open(`setting/${tab}/`); await t.loaded(); await sleep(300);
      t.check(`${tab} fits a phone`, await t.eval(`document.documentElement.scrollWidth <= 390 && [...document.querySelectorAll('${at}.formula-inputs')].every((f) => f.scrollWidth <= f.clientWidth + 1)`));
      await t.shot(`setting-${tab}-phone`);
    }
    await t.open('setting/'); await t.loaded(); await sleep(300); await t.shot('setting-phone');
    t.check('Setting holds its six icons and nothing else', await t.eval(`[...document.querySelectorAll('#setting .page-tile-title')].map((e) => e.textContent).join() === 'Plan,Dietary Reference Intakes,Activity,Sleep,Display,AI' && [...document.querySelectorAll('#setting .card')].filter((e) => e.checkVisibility()).length === 1`));
    await t.open('setting/ai/'); await t.loaded(); await sleep(300); await t.shot('setting-ai-phone');
    t.check('AI is one size on a phone too', await t.eval(oneSize));
    t.check('and fits it', await t.eval(`document.documentElement.scrollWidth <= 390 && [...document.querySelectorAll('#setting-ai')].every((f) => f.scrollWidth <= f.clientWidth + 1)`));
    t.check('every button in Setting\' bottom bar is clear of ❌ on a phone', await t.eval(`(() => { const x = $('.action-bar .page-action-close').getBoundingClientRect().left; return [...document.querySelectorAll('.action-bar > *')].filter((e) => e.checkVisibility() && !e.matches('.page-action-close')).every((e) => e.getBoundingClientRect().right <= x + 1); })()`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  // The tab's copy of the sheet: a page opens on it while the sheet is read again.
  async copy(t) {
    const kept = `Object.keys(sessionStorage).filter((k) => k.startsWith('health_tab_copy_'))`;
    const rowText = `$('#nutrition-table').innerText`;
    const change = (code) => t.eval(`(() => { const b = JSON.parse(localStorage.__fake_sheet); const rows = (tab) => b.sheets.find((s) => s.title === tab).rows; ${code}; localStorage.__fake_sheet = JSON.stringify(b); return true; })()`);
    const held = async (path) => { await t.eval(`(localStorage.__fake_hold = '1', true)`); await t.cdp('Page.navigate', { url: SITE + path }); };
    const release = () => t.eval(`(localStorage.removeItem('__fake_hold'), true)`);
    await t.newUser();
    await change(`rows('Setting').find((r) => r[0] === 'AI_JSON')[1] = '{"provider":"groq","groq":{"api_key":"secret-key-1"}}'`);
    await t.open('pantry/'); await t.loaded(); await t.until(`${kept}.length === 4`);
    t.check('the tab keeps a copy of the sheet, without its API keys', await t.eval(`!JSON.stringify({ ...sessionStorage }).includes('secret-key-1')`));

    await held('pantry/');
    await t.until(`typeof tabCopyShown !== 'undefined' && tabCopyShown && ${rowText}.includes('Almond')`);
    t.check('a page opens on it before Google answers', true);
    await t.eval(`(window.wrote = 'no', sheetsWrite('/values:batchUpdate', 'POST', { valueInputOption: 'RAW', data: [{ range: "'Setting'!A90:B90", values: [['X', '1']] }] }).then(() => { window.wrote = 'yes'; }, (e) => { window.wrote = e.message; }), true)`);
    await sleep(400);
    t.check('and nothing is written from it meanwhile', await t.eval(`window.wrote === 'no' && !__requests.some((r) => /^(PUT|POST)/.test(r))`));
    await release(); await t.until(`!tabCopyShown && window.wrote !== 'no'`);
    t.check('once the sheet says the same, the write goes through', await t.eval(`window.wrote === 'yes'`) || console.log(await t.eval('window.wrote')));
    t.check('and the API key is back', await t.eval(`currentSettings.GROQ_API_KEY === 'secret-key-1'`));

    await t.open('pantry/'); await t.loaded(); await t.until(`!tabCopyShown`); await sleep(200);
    await change(`rows('Nutrition').find((r) => r.includes('Almond')).forEach((v, i, r) => { if (v === 'Almond') r[i] = 'Almond Changed'; })`);
    await held('pantry/');
    await t.until(`typeof tabCopyShown !== 'undefined' && tabCopyShown && ${rowText}.includes('Almond')`);
    await t.eval(`(window.wrote = 'no', sheetsWrite('/values:batchUpdate', 'POST', { valueInputOption: 'RAW', data: [{ range: "'Setting'!A91:B91", values: [['Y', '1']] }] }).then(() => { window.wrote = 'yes'; }, (e) => { window.wrote = e.message; }), true)`);
    await release(); await t.until(`${rowText}.includes('Almond Changed') && window.wrote !== 'no'`);
    t.check('a sheet changed elsewhere is drawn again, and the write from the old one refused', await t.eval(`/changed since/.test(window.wrote) && !${sheet('Setting')}.some((r) => r?.[0] === 'Y')`) || console.log(await t.eval('window.wrote')));

    await t.eval(`(localStorage.setItem('health_first_reads_test', '[]'), signOut(), true)`);
    await sleep(300);
    t.check('signing out removes it', await t.eval(`!${kept}.length && !Object.keys(localStorage).some((k) => k.startsWith('health_first_reads_'))`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async level(t) {
    await t.newUser(); await t.until(`Object.keys(currentSettings).length`);
    const draw = `(() => { const kept = [aggregateFoodIntake, findNutritionEntry, parseMicronutrients, micronutrientScaleFactor, nutrientDailyDesired, dailySupplementNutrients];
      const eaten = { 'Zinc, Zn': 2, 'Iron, Fe': 7, 'Calcium, Ca': 950, 'Sodium, Na': 1000 };
      aggregateFoodIntake = () => [{ name: 'X' }]; findNutritionEntry = () => ({ micronutrients: 'x' }); micronutrientScaleFactor = () => 1; dailySupplementNutrients = () => [];
      parseMicronutrients = () => Object.fromEntries(Object.entries(eaten).map(([name, amount]) => [name, { unit: 'mg', amount }]));
      nutrientDailyDesired = () => ({ 'Zinc, Zn': { amount: 10, unit: 'mg', kind: 'floor' }, 'Iron, Fe': { amount: 10, unit: 'mg', kind: 'floor' }, 'Calcium, Ca': { amount: 1000, unit: 'mg', kind: 'floor' }, 'Sodium, Na': { amount: 2000, unit: 'mg', kind: 'ceiling' } });
      try { return WHAT(aggregateMicronutrientIntake(null, null, [[{}]])); } finally { [aggregateFoodIntake, findNutritionEntry, parseMicronutrients, micronutrientScaleFactor, nutrientDailyDesired, dailySupplementNutrients] = kept; } })()`;
    const rows = await t.eval(draw.replace('WHAT', `((d) => { const body = $('#micronutrients-body'); body.replaceChildren(...d.nutrients.map((_, i) => physiqueNutrientRow(d.nutrients, i, 'perDay'))); renderMicronutrientGaps($('#today-micro-gaps'), d, '');
      return [...body.rows].map((r) => [r.cells[0].firstChild.textContent, r.className.match(/gap-(\\w+)/)?.[1] ?? '-', r.cells[1].textContent || '-', r.querySelector('.nutrient-level-bar')?.title ?? 'no bar', r.cells.length].join('|')); })`));
    const find = (name) => rows.find((r) => r.startsWith(name)) ?? '';
    t.check('far short first, then short, then the rest, each with its bar and no word', rows[0].startsWith('Zinc') && rows[1].startsWith('Iron') && /\|severe\|-\|20% of ideal — very low\|6$/.test(rows[0]) && /\|mild\|-\|70% of ideal — low\|6$/.test(rows[1]) && /\|-\|-\|95% of ideal\|6$/.test(find('Calcium')) && /\|-\|-\|no bar\|6$/.test(find('Sodium')) || console.log(rows));
    t.check('the home card has a name, a bar and the figure, in the same colours', await t.eval(`[...document.querySelectorAll('#today-micro-gaps .widget-row')].map((r) => [r.children.length, r.lastChild.className, r.children[1].className.match(/level-(\\w+)/)?.[1], r.querySelector('.nutrient-level-bar').style.getPropertyValue('--level-pct')].join(' ')).join()`) === '3 expense severe 20,3 caution mild 70');
    t.check('EPA and DHA saved as reference are still judged', await t.eval(`(() => { const kept = getSettingString; getSettingString = (key, ...rest) => (key === 'MICRONUTRIENT_DAILY_DESIRED_JSON' ? '{"PUFA 20:5 n-3 (EPA)":{"unit":"g","amount":0.125,"kind":"reference"},"PUFA 22:6 n-3 (DHA)":{"unit":"g","amount":0.125,"kind":"reference"},"Total Sugars":{"unit":"g","amount":50,"kind":"reference"}}' : kept(key, ...rest)); try { const d = Object.values(nutrientDailyDesired()); return d.map((e) => nutrientGapSeverity(e.kind, e.amount * .6, e.amount)).join(); } finally { getSettingString = kept; } })()`) === 'mild,mild,');
    t.check('the Micronutrient page says daily once, in the card label', await t.eval(`[...document.querySelectorAll('#micronutrients-table thead th')].map((h) => h.textContent).join() === 'Nutrient,Level,Avg,Supp,Ideal,' && $('#micronutrients-table').closest('.card').querySelector('h3').textContent === 'Daily Micronutrient'`));
    t.check('the Micronutrient page has no total column', await t.eval(`!/Total/.test($('#micronutrients-table thead').textContent) && /Total/.test($('#insight-micro-table thead').textContent)`));
    t.check('every table has a heading for each column', await t.eval(`['micronutrients-table', 'insight-micro-table', 'physique-micro-table'].map((id) => $('#' + id + ' thead tr').cells.length).join()`) === '6,7,6');
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async verdict(t) {
    await t.newUser(); await t.until(`Object.keys(currentSettings).length`);
    const out = await t.eval(`(() => { const kept = currentSettings;
      currentSettings = { ...kept, [PHASE_IN_FORCE]: '', PLAN_JSON: '', BODY_MASS_GOAL: 'fat-loss', BODY_MASS_HEALTHY_KG: '70', WEEKLY_FAT_LOSS_KG: '0.5', WEEKLY_FAT_LOSS_PCT: '' };
      try { const on = (n) => isoFromDate(daysAfter(new Date(), -n));
        return { goal: bodyMassGoal(),
          past: [1399, 1400, 2000, 2600, 2601].map((k) => intakeVerdict(k, 2000, on(1))).join(), today: [1399, 1400, 2601].map((k) => intakeVerdict(k, 2000, on(0))).join(),
          share: [0, 29, 30, 84, 85, 120].map((n) => shareVerdict(n, 100)).join(), open: [verdictOnDay(false, on(0)), verdictOnDay('caution', on(0)), verdictOnDay(true, on(0)), verdictOnDay(false, on(1))].join(),
          follows: ['too-low', 'expense', 'still-short', 'income'].map((tone) => balanceOnDay(true, tone, on(1))).join(),
          balance: [-500, -350, -349].map((k) => balanceVerdict(k, -500, true)).join(),
          pace: [-71, -22, -21, 0, 21, 22, -125, -126, null].map((g) => String(massVerdict(80, true, null, g))).join(),
          there: [massVerdict(70, true, null, 50), massVerdict(69, true, null, null)].join(), change: [-71, 0, 60].map((g) => massChangeVerdict(g, true, null, '2026-01-01', 80)).join() };
      } finally { currentSettings = kept; } })()`);
    t.check('Fat loss: a balance up to the tolerance past the desired is on it', out.goal === 'fat-loss' && out.balance === 'true,true,false' || console.log(out));
    t.check('an intake is purple, green or red by the one limit; today a low one is blue', out.past === 'too-low,income,income,income,expense' && out.today === 'still-short,income,expense' || console.log(out));
    t.check('a share is green, orange or red by the charts\' grades, and blue while today is open', out.share === 'false,false,caution,caution,true,true' && out.open === 'still-short,still-short,true,false' || console.log(out));
    t.check('a balance takes the colour of an intake that missed', out.follows === 'too-low,expense,still-short,true' || console.log(out));
    t.check('Fat loss: body mass by pace: safe, flat, gaining, too fast, unknown', out.pace === 'true,true,caution,caution,caution,false,true,caution,null' && out.change === 'true,caution,false' || console.log(out));
    t.check('and green once the healthy mass is reached', out.there === 'true,true');
    await t.eval(`(openPhysiqueForm(null, { date: isoFromDate(daysAfter(new Date(), -3)) }), true)`); await sleep(600);
    t.check('a past day\'s form shows Day, Sleep, Consumption and Workout, with nothing to open', await t.eval(`[...document.querySelectorAll('#physique-form > .card > h3')].filter((e) => e.checkVisibility()).map((e) => e.textContent).slice(0, 4).join() === 'Day,Sleep,Consumption,Workout' && ['#physique-body-mass', '#physique-consumption', '#physique-workout'].every((q) => shown(q)) && !$('#physique-form details')`)); await t.shot('log-past-day');
    const lines = (id, n) => t.eval(`(() => { const box = $('#physique-${id}'); const s = getComputedStyle(box); const line = parseFloat(s.lineHeight); return Math.abs(box.offsetHeight / line - ${n}) < .05 && box.scrollHeight <= box.clientHeight + 1 ? 'fits' : box.offsetHeight + '/' + line; })()`);
    const heights = `['date', 'body-mass', 'bedtime', 'wake-time'].map((id) => $('#physique-' + id).offsetHeight).join()`;
    const small = await t.eval(heights);
    await t.eval(`(document.documentElement.style.setProperty('--input-font-size', '16px'), ['consumption', 'workout'].forEach((id) => { physiqueField(id).value = ''; }), true)`);
    const large = await t.eval(heights);
    await t.eval(`(document.documentElement.style.removeProperty('--input-font-size'), ['consumption', 'workout'].forEach((id) => { physiqueField(id).value = ''; }), true)`);
    t.check('every one-line field has one height, at both text sizes', [small, large].every((h) => new Set(h.split(',')).size === 1) && small !== large || console.log(small, large));
    const nothing = `['calc', 'activity'].map((id) => { const box = $('#physique-' + id + '-breakdown'); const total = box.querySelector('.calc-breakdown-total'); return [box.checkVisibility(), box.querySelectorAll('tbody tr').length, [...total.cells].map((c) => c.textContent).join(' ').trim(), box.querySelectorAll('.macro-bar').length].join(); }).join('|')`;
    t.check('both cards show with nothing logged, at 0 against the ranges known without a body mass', await t.eval(nothing) === 'true,2,Total  0 0 0 0 0 0,6|true,2,Total    0 0,1' || console.log(await t.eval(nothing)));
    t.check('and drawing them writes nothing into the form', await t.eval(`['breakdown', 'calories-in', 'protein-in', 'tef'].every((id) => physiqueField(id).value === '')`));
    const grown = [await lines('consumption', 1), await lines('workout', 1)];
    for (const id of ['consumption', 'workout']) for (const n of [1, 3, 20, 2, 0]) {
      await t.eval(`(physiqueField('${id}').value = Array(${n}).fill('100g rice').join('\\n'), true)`); grown.push(await lines(id, n + 1));
    }
    await t.eval(`(physiqueField('consumption').value = '100g rice\\n100g rice', true)`);
    await t.eval(`(() => { const box = $('#physique-consumption'); box.focus(); box.setSelectionRange(box.value.length, box.value.length); return document.execCommand('insertText', false, '\\n50g egg\\n60g okra'); })()`); grown.push(await lines('consumption', 5));
    t.check('Consumption and Workout are as tall as their text and one line, filled or typed', grown.every((g) => g === 'fits') || console.log(grown));
    t.check('no food logged: D has no colour', await t.eval(`!/income|expense|caution/.test($('#today-status-balance-value').className)`));
    t.check('TEF over its desire is green under every goal', await t.eval(`(() => { const kept = bodyMassGoal; try { return ['fat-loss', 'maintenance', 'lean-gain'].map((goal) => { bodyMassGoal = () => goal; return [tefVerdict(252, 213, true), tefVerdict(252, 213, false), tefVerdict(100, 213, true)].join(); }).join('|'); } finally { bodyMassGoal = kept; } })()`) === 'true,true,false|true,true,false|true,true,false');
    t.check('a finished day over 30% under its intake is too low; today and a day without food never are', await t.eval(`(() => { const ago = (n) => isoFromDate(daysAfter(new Date(), -n)); return [intakeIsTooLow(1399, 2000, ago(1)), intakeIsTooLow(1400, 2000, ago(1)), intakeIsTooLow(300, 2000, ago(0)), intakeIsTooLow(undefined, 2000, ago(1))].join(); })()`) === 'true,false,false,false');
    const graded = await t.eval(`(() => { const ago = (n) => isoFromDate(daysAfter(new Date(), -n)); const dates = [3, 2, 1, 0].map(ago); const kept = calorieDesiredSeries; calorieDesiredSeries = () => dates.map(() => ({ kcal: 2000 }));
      try { return energyBalanceDesires([900, 1900, 1600, 300].map((amount, i) => ({ date: dates[i], category: 'Calories', amount })), dates, [-1500, -500, -700, -2000]).grades.map((g) => g.name); } finally { calorieDesiredSeries = kept; } })()`);
    t.check('a very large deficit from eating too little no longer beats the desired', graded[0] === 'Too low' && !graded.slice(1).includes('Too low') || console.log(graded));
    const party = async (kg) => t.eval(`(() => { const kept = [physiqueAsHealthEntries, currentSettings]; document.querySelector('.confetti-canvas')?.remove(); const ago = (n) => isoFromDate(daysAfter(new Date(), -n));
      currentSettings = { ...currentSettings, [PHASE_IN_FORCE]: '', PLAN_JSON: '', BODY_MASS_HEALTHY_KG: '70' };
      physiqueAsHealthEntries = () => ${JSON.stringify(kg)}.map((amount, i) => ({ category: 'Body Mass', date: ago(${kg.length - 1} - i), amount }));
      try { celebrateBodyMassProgress(ago(0), ${kg.at(-1)}); return document.querySelector('.confetti-canvas') ? 1 : 0; } finally { [physiqueAsHealthEntries, currentSettings] = kept; document.querySelector('.confetti-canvas')?.remove(); } })()`);
    await t.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const parties = [await party([82, 81.5, 81, 80.5, 81.5]), await party([80, 80.5, 81, 81.5, 79])];
    await t.cdp('Emulation.setEmulatedMedia', { features: [] });
    t.check('confetti follows the rolling average, not one reading', parties.join() === '1,0' || console.log(parties));
    // Text contrast on a card and on the page, both themes (WCAG: 4.5:1).
    const low = await t.eval(`(() => { const was = document.documentElement.dataset.theme; const probe = document.body.appendChild(document.createElement('i')); const bad = [];
      const lum = (name) => { probe.style.color = 'var(' + name + ')'; const v = getComputedStyle(probe).color.match(/\\d+/g).map((n) => n / 255).map((n) => (n <= .03928 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4)); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      for (const theme of ['light', 'dark']) { document.documentElement.dataset.theme = theme;
        for (const text of ['--color-text', '--color-text-muted', '--color-income-text', '--color-danger-text', '--color-caution-text', '--color-too-low-text', '--color-still-short-text']) for (const on of ['--color-surface', '--color-bg']) {
          const [a, b] = [lum(text), lum(on)].sort((x, y) => y - x); const ratio = (a + .05) / (b + .05); if (!(ratio >= 4.5)) bad.push([theme, text, on, ratio.toFixed(2)].join(' ')); } }
      if (was) document.documentElement.dataset.theme = was; else delete document.documentElement.dataset.theme; probe.remove(); return bad; })()`);
    t.check('thousands are separated, but not in dates, years of a date, codes or names', await t.eval(`['-1743', '406 / 2000 kcal', '1000~2500', '1234567', '1234.5 g', '1500g', '999', '0.12345', '2026-12-31 to 2027-01-01', 'E1420', '1000 Island', 'Helms 2014, g/kg', 'USDA 2020–2025'].map(withCommas).join('|')`) === '-1,743|406 / 2,000 kcal|1,000~2,500|1,234,567|1,234.5 g|1,500g|999|0.12345|2026-12-31 to 2027-01-01|E1420|1000 Island|Helms 2014, g/kg|USDA 2020–2025');
    t.check('every text colour reads at 4.5:1 in both themes', !low.length || console.log(low));
    t.check('calendar numbers are black or white, whichever reads', await t.eval(`[readableTextOn('#a3e635'), readableTextOn('#166534'), readableTextOn('rgb(245,158,11)'), readableTextOn('#ff3b30')].join() === '#000,#fff,#000,#000'`));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async display(t) {
    await t.newUser(); await t.until(`Object.keys(currentSettings).length`);
    const tiles = `[...document.querySelectorAll('#health > .card .page-tile-title')].map((e) => e.textContent).join()`;
    const cards = `[...document.querySelectorAll('#health [data-card]')].filter((e) => e.checkVisibility()).map((e) => e.dataset.card).join()`;
    // As drawn, not as in the document.
    const box = (id) => `$('[data-card="${id}"]').getBoundingClientRect()`;
    const bar = `[...document.querySelectorAll('.hub-actions [data-quick]')].map((e) => e.dataset.quick).join()`;
    const own = [await t.eval(tiles), await t.eval(cards), await t.eval(bar)];
    t.check('the app\'s own layout', own.join(' ') === 'Paper,Chart,Micronutrient,Insight,Activity,Pantry,Meal,Log icons,progress,sleep,macronutrient,activity,status,gaps today' || console.log(own));

    // The body mass on Home's Progress card.
    const spark = (kg, step = 7) => t.eval(`(() => { renderBodyMassSpark(${JSON.stringify(kg)}.map((amount, i) => ({ date: isoFromDate(daysAfter(new Date(), -(${JSON.stringify(kg)}.length - 1 - i) * ${step})), category: 'Body Mass', amount }))); const svg = $('#body-mass-spark'); return [svg.querySelectorAll('path').length, svg.textContent.trim() === '' && !/NaN|Infinity/.test(svg.innerHTML), svg.getBoundingClientRect().height > 40].join(); })()`);
    t.check('Body Mass: the healthy line alone before any reading, then a dot, then the line', [await spark([]), await spark([80]), await spark([82, 81, 81.5, 80, 79, 78.2])].join(' ') === '1,true,true 2,true,true 3,true,true');
    // 200 days apart: today's, 200 days ago's, and one too old to count.
    t.check('and only the last year\'s readings', await spark([120, 81, 80], 200) === '3,true,true' && await t.eval(`$('#body-mass-spark').getAttribute('aria-label').startsWith('Body mass from 81 to 80 kg')`));
    const phased = await t.eval(`(() => { const kept = currentSettings; const ago = (n) => isoFromDate(daysAfter(new Date(), -n));
      currentSettings = { ...kept, [PHASE_IN_FORCE]: '', PLAN_JSON: JSON.stringify({ goals: [{ start: ago(100), body_mass_healthy_kg: 70 }, { start: ago(50), body_mass_healthy_kg: 72 }] }) };
      try { renderBodyMassSpark([100, 60, 0].map((n, i) => ({ date: ago(n), category: 'Body Mass', amount: 80 - i }))); } finally { currentSettings = kept; }
      return [...document.querySelectorAll('.body-mass-spark-healthy')].map((e) => e.getAttribute('d').match(/[\\d.]+/g).map(Number)); })()`);
    t.check('Body Mass: a healthy line for each phase, broken where the next one starts', phased.length === 2 && phased[0][0] === 0 && phased[0][2] < 50 && phased[1][0] === 50 && phased[1][2] === 100 && phased[0][1] > phased[1][1] || console.log(phased));
    const goalColors = await t.eval(`(() => { const kept = currentSettings; const ago = (n) => isoFromDate(daysAfter(new Date(), -n)); const goals = ['fat-loss', 'maintenance', 'recomposition', 'lean-gain'];
      currentSettings = { ...kept, [PHASE_IN_FORCE]: '', PLAN_JSON: JSON.stringify({ goals: goals.map((goal, i) => ({ start: ago(100 - i * 25), goal, body_mass_healthy_kg: 76 - i * 2 })) }) };
      try { renderBodyMassSpark([100, 60, 0].map((n, i) => ({ date: ago(n), category: 'Body Mass', amount: 80 - i }))); } finally { currentSettings = kept; }
      const probe = document.body.appendChild(document.createElement('i'));
      const want = ['blue', 'good', 'yellow', 'purple'].map((name) => { probe.style.color = 'var(--chart-' + name + ')'; return getComputedStyle(probe).color; }); probe.remove();
      return { want, got: [...document.querySelectorAll('.body-mass-spark-healthy')].map((e) => getComputedStyle(e).stroke), label: $('#body-mass-spark').getAttribute('aria-label') }; })()`);
    t.check('Body Mass: each phase in its goal\'s colour: blue, green, yellow, purple', goalColors.got.join() === goalColors.want.join() && new Set(goalColors.got).size === 4 && goalColors.label.endsWith('76 kg (Fat loss), then 74 kg (Maintenance), then 72 kg (Recomposition), then 70 kg (Lean gain)') || console.log(goalColors));
    const adaptation = await t.eval(`(() => { const kept = currentSettings; const ago = (n) => isoFromDate(daysAfter(new Date(), -n)); const goals = ['fat-loss', 'maintenance', 'fat-loss', 'lean-gain'];
      currentSettings = { ...kept, [PHASE_IN_FORCE]: '', PLAN_JSON: JSON.stringify({ goals: goals.map((goal, i) => ({ start: ago(100 - i * 25), goal })) }) };
      try { return [100, 86, 76, 75, 60, 50, 43, 25, 0].map((n) => daysOnDiet(ago(200), ago(n))).join(); } finally { currentSettings = kept; } })()`);
    t.check('the days on the diet start over with each Fat loss phase, and are 0 in the others', adaptation === '0,14,24,0,0,0,7,0,0' || console.log(adaptation));
    t.check('with no phase saved they count from the first weigh-in', await t.eval(`(() => { const kept = currentSettings; currentSettings = { ...kept, PLAN_JSON: '' }; try { return daysOnDiet(isoFromDate(daysAfter(new Date(), -30))) === (bodyMassGoal() === 'fat-loss' ? 30 : 0) && daysOnDiet(null) === null; } finally { currentSettings = kept; } })()`));
    await sleep(200); await t.shot('body-mass-phases');
    await spark([82, 81, 81.5, 80, 79, 78.2], 60);
    t.check('no home card has a popup text of its own', await t.eval(`!$('#health [data-card][title]')`));
    t.check('Progress is one card: its title, the body mass, then the bars, above Estimation', await t.eval(`(() => { const card = $('[data-card="progress"]'); const at = (s) => card.querySelector(s).getBoundingClientRect(); const chart = at('#body-mass-spark'); return !$('[data-card="mass"]') && /^Progress \\(.+\\)$/.test($('#progress-title').textContent) && at('h3').bottom <= chart.top && [...card.querySelectorAll('.body-mass-progress-meter-track, .mass-band-track')].filter((e) => e.checkVisibility()).every((e) => e.getBoundingClientRect().top >= chart.bottom) && ${box('status')}.top > ${box('progress')}.bottom; })()`));
    t.check('with two bars under Fat loss', await t.eval(`bodyMassGoal() === 'fat-loss' && [...document.querySelectorAll('[data-card="progress"] :is(.body-mass-progress-meter-track, .mass-band-track)')].filter((e) => e.checkVisibility()).length === 2`));
    t.check('Activity is right of Sleep and above Estimation, Consumption beside them', await t.eval(`${box('sleep')}.right < ${box('activity')}.left && ${box('sleep')}.top === ${box('activity')}.top && ${box('status')}.left === ${box('activity')}.left && ${box('status')}.top > ${box('activity')}.bottom && ${box('macronutrient')}.top > ${box('sleep')}.bottom && ${box('gaps')}.top > ${box('status')}.bottom`));
    await sleep(200); await t.shot('home-cards');

    await t.click('.page-crumb-setting'); await t.until(`location.pathname === '/setting/' && document.readyState === 'complete'`); await t.loaded();
    await t.click('#setting .page-tile[data-route="display"]'); await t.until(`shown('#display-pages li')`); await sleep(500);
    const row = (list, id) => `#display-${list} li[data-id="${id}"]`;
    t.check('the ends don\'t move past', await t.eval(`!$('${row('pages', 'settings')}') && $('#display-pages li:first-child button').disabled && $('#display-pages li:last-child button:last-child').disabled`));
    await t.click(`${row('pages', 'insight')} button`);
    t.check('↑ moves a line and keeps the focus on it', await t.eval(`[...$('#display-pages').children].map((e) => e.dataset.id).join() === 'paper,chart,insight,micronutrient,activity,pantry,meal,log' && document.activeElement.closest('li').dataset.id === 'insight'`));
    await t.click(`${row('pages', 'paper')} input`); await t.click(`${row('cards', 'sleep')} input`); await t.click(`${row('bar', 'today')} input`);
    await t.click(`${row('cards', 'gaps')} button`); await t.shot('setting-display');
    await t.click('#display-save-btn'); await t.until(`$('#undo-toast-message').textContent === 'Saved' && !$('#display-save-btn').dataset.busy`);
    const saved = `${sheet('Setting')}.filter((r) => /DISPLAY/.test(r[0]))`;
    const json = await t.eval(`(() => { const rows = ${saved}; return rows.length === 1 && JSON.parse(rows[0][1]); })()`);
    t.check('one JSON row holds all of it', json && json.pages.hidden.join() === 'paper' && json.cards.hidden.join() === 'sleep' && json.bar.hidden.join() === 'today' || console.log(json));
    t.check('the sidebar follows at once', await t.eval(`!$('#side-nav [data-quick="paper"]') && !!$('#side-nav [data-quick="today"]')`));
    const mine = ['Chart,Insight,Micronutrient,Activity,Pantry,Meal,Log', 'icons,progress,macronutrient,activity,gaps,status', ''].join(' ');
    const home = async () => [await t.eval(tiles), await t.eval(cards), await t.eval(bar)].join(' ');
    await t.open('');
    t.check('home opens in it, before the sheet is read', await home() === mine || console.log(await home()));
    await t.loaded(); t.check('and keeps it after', await home() === mine);
    // Setting's Activity: the whole plan in a table, to edit.
    await t.open('setting/display/'); await t.loaded(); await t.until(`shown('#display-pages li')`);
    t.check('Display has no Activity choice', await t.eval(`!$('[name="display-activity"]') && !/Activity Page/.test($('#setting-display').textContent)`));
    await t.eval(`saveSettingValues({ DISPLAY_JSON: JSON.stringify({ ...JSON.parse(${saved}[0][1]), activity: 'table' }) }).then(() => true)`);
    await t.open('activity/'); await t.loaded(); await sleep(300);
    t.check('a table picked before is cards now', await t.eval(`shown('#instruction-groups .page-tile') && !shown('#activity-plan-tables')`));
    await t.open('setting/'); await t.loaded(); await t.click('#setting .page-tile[data-route="activity"]'); await sleep(700);
    const at = `location.pathname + ' ' + [...document.querySelectorAll('.page-crumb, #form-crumb')].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\\s+/g, ' ').trim()).join()`;
    t.check('its icon opens every activity in one table, with no ticks', await t.eval(`${at} === '/setting/activity/ Health / Setting / Activity' && $('#activity-plan-tables tbody').rows.length === allActivities.length && allActivities.length > 30 && !$('#activity-plan-tables input') && shown('#setting-add-activity-btn')`) || console.log(await t.eval(at)));
    await t.shot('setting-activity');
    const desired = `['min', 'met', 'o2', 'yield', 'kcal'].map((id) => ((e) => e.value ?? e.textContent)($('#desired-activity-' + id)).replace(',', '')).join()`;
    await t.eval(`saveSettingValues({ ACTIVITY_DESIRED_MIN: 62.6 }).then(() => true)`);
    t.check('with no weigh-in its AEE is blank', await t.eval(`$('#desired-activity-kcal').value === ''`));
    await t.eval(`(window.planBodyMassKg = () => 79, window.sameDocument = true)`); await t.click('#side-nav a[data-section="setting"][data-route="plan"]'); await t.until(`shown('#formula-activity-min')`); await sleep(900);
    const inPlan = await t.eval(`['#formula-activity-min', '#formula-met', '#formula-met-o2'].map((q) => $(q).value).join() + ',200,' + $('#formula-activity-kcal').value.replace(',', '')`);
    await t.eval(`(history.back(), true)`); await t.until(`shown('#desired-activity-card')`); await sleep(900);
    t.check('its first card has the desired activity as Plan has it', await t.eval(`${desired} === '${inPlan}' && sameDocument && $('#desired-activity-min').value === '62.6' && Number($('#desired-activity-kcal').value) < 0`) || console.log(inPlan, await t.eval(desired)));
    await t.eval(`(async () => { const walk = activityByName('Walk'); openActivityForm(walk); $('#activity-met').value = '4'; const { values } = readActivityFormFields(); await saveActivityFormFields(values); closeActivityForm(); await initActivities(true); return true; })()`);
    t.check('and follows the Walk row at once', await t.eval(`$('#desired-activity-met').value === '4'`));
    await t.shot('setting-activity-desired');
    const line = `[...$('#activity-plan-tables tbody').rows].find((r) => /Chest Press machine/.test(r.textContent))`;
    await t.eval(`(${line}.querySelector('button').click(), true)`); await t.until(`shown('#activity-name')`); await sleep(900);
    t.check('✏️ opens its form under Setting, without 📝', await t.eval(`${at} === '/setting/activity/chest-press-machine/ Health / Setting / Activity / Chest Press machine' && !shown('#activity-log-btn') && shown('#activity-update-btn')`) || console.log(await t.eval(at)));
    await t.set('#activity-rest', '75 sec'); await t.eval(`($('#activity-form').requestSubmit(), true)`);
    await t.until(`activityByName('Chest Press machine').restSec === 75`);
    await t.click('#activity-cancel-btn'); await sleep(700);
    t.check('a change is saved to the sheet and shows in the table', await t.eval(`location.pathname === '/setting/activity/' && /75 sec/.test(${line}.textContent) && ${sheet('Activity')}.some((r) => /75 sec/.test(r.join()))`) || console.log(await t.eval(at)));
    await t.click('#setting-add-activity-btn'); await t.until(`shown('#activity-name')`); await sleep(300);
    t.check('➕ adds from there', await t.eval(`location.pathname === '/setting/activity/add/' && !$('#activity-name').value`));
    await t.open('setting/activity/chest-press-machine/duplicate/'); await t.loaded(); await t.until(`shown('#activity-name')`);
    t.check('a row\'s address loads on its own', await t.eval(`$('#activity-name').value === 'Chest Press machine (copy)'`));
    t.errors.splice(0, t.errors.length, ...t.errors.filter((e) => !/404 .*duplicate/.test(e))); // no file: 404.html answers it
    await t.open('setting/activity/'); await t.loaded(); await t.click('#side-nav a[data-section="health"][data-route="activity"]');
    await t.until(`location.pathname === '/activity/' && shown('#instruction-groups .page-tile')`); await sleep(1200);
    t.check('from there Activity still draws its rotation', await t.eval(`shown('#activity-rotation-chart-activity') && $('#activity-rotation-chart-activity').getBoundingClientRect().height > 50 && !!Chart.getChart('activity-rotation-chart-activity')`));
    await t.phone(); await t.open('setting/activity/'); await t.loaded(); await sleep(300); await t.shot('setting-activity-phone');
    t.check('and the table fits a phone, 🗑️ too', await t.eval(`document.documentElement.scrollWidth <= innerWidth + 1 && (() => { const w = $('#activity-plan-tables .table-responsive'); return w.scrollWidth <= w.clientWidth + 1 && $('#desired-activity-card .formula-inputs').scrollWidth <= $('#desired-activity-card .formula-inputs').clientWidth + 1; })()`));
    await t.cdp('Emulation.clearDeviceMetricsOverride');
    await t.open('pantry/'); await t.loaded(); await t.eval(`(localStorage.removeItem('health_display'), true)`);
    await t.open(''); await t.loaded(); t.check('another device takes it from the sheet', await home() === mine || console.log(await home()));

    // Light or dark: picked by hand, or the device's.
    const themes = async () => { const seen = []; for (const value of ['light', 'dark']) { await t.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] }); await sleep(250); seen.push(await t.eval(`document.documentElement.dataset.theme || 'light'`)); } return seen.join(); };
    t.check('it follows the device until one is picked', await themes() === 'light,dark');
    for (const [pick, want] of [['dark', 'dark,dark'], ['light', 'light,light'], ['system', 'light,dark']]) {
      await t.open('setting/display/'); await t.loaded(); await t.until(`shown('#display-pages li')`);
      await t.click(`input[name="display-theme"][value="${pick}"]`); await t.click('#display-save-btn'); await t.until(`$('#undo-toast-message').textContent === 'Saved' && !$('#display-save-btn').dataset.busy`);
      t.check(`${pick} applies at once, whatever the device says`, await themes() === want);
      if (pick === 'light') await t.shot('setting-display-light');
      await t.open('chart/'); t.check(`${pick} is there from the start of the next page`, await themes() === want);
      await t.loaded(); t.check(`its charts too, and the lists are kept`, await t.eval(`Chart.defaults.borderColor === chartColor('--color-border') && JSON.parse(${saved}[0][1]).theme === '${pick}' && JSON.parse(${saved}[0][1]).pages.hidden.join() === 'paper'`));
      await t.cdp('Page.navigate', { url: `${SITE}paper/` }); await sleep(900);
      t.check(`and the paper follows ${pick}`, await themes() === want);
    }
    await t.cdp('Emulation.setEmulatedMedia', { features: [] }); await t.open(''); await t.loaded();

    // Every order of the cards lays out, hides and shows without losing one.
    t.check('any order and any hidden set keep every card once, in order', await t.eval(`(() => {
      const ids = HOME_CARDS.map((c) => c.id); let bad = 0;
      for (let n = 0; n < 200; n++) {
        const order = [...ids].sort((a, b) => Math.sin(n * 7 + ids.indexOf(a) * 13) - Math.sin(n * 7 + ids.indexOf(b) * 13));
        const hidden = ids.filter((_, i) => (n >> i) & 1);
        applyDisplay(JSON.stringify({ cards: { order, hidden } }));
        const all = [...document.querySelectorAll('#health [data-card]')];
        const seen = all.filter((e) => e.checkVisibility());
        const wide = seen.every((e) => e.getBoundingClientRect().width > 100);
        if (all.length !== ids.length || seen.length !== ids.length - hidden.length || !wide || seen.some((e) => hidden.includes(e.dataset.card))) bad++;
        if ([...document.querySelectorAll('.today-glance-cards')].some((g) => !g.children.length)) bad++;
      }
      return bad;
    })()`) === 0);
    t.check('a broken row, or a page it doesn\'t know, falls back', await t.eval(`(() => { applyDisplay('{oops'); const a = ${tiles}; applyDisplay(JSON.stringify({ pages: { order: ['nope', 'settings', 'log', 'chart'], hidden: ['settings', 'nope'] }, cards: 5 })); const b = ${tiles}; return a + ' ' + b; })()`) === `${own[0]} Paper,Log,Chart,Micronutrient,Insight,Activity,Pantry,Meal` && await t.eval(`displayList('pages').length === 8 && !displayList('pages').some((p) => p.hidden)`));

    // Icons a row: [how many, every name on one line and inside its tile].
    const iconRow = async (width) => {
      await t.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(250);
      return t.eval(`(() => { const tiles = [...document.querySelectorAll('#health .icon-tile')]; const range = document.createRange();
        const whole = tiles.every((e) => { const n = e.querySelector('.page-tile-title'); range.selectNodeContents(n); const r = range.getBoundingClientRect(), b = e.getBoundingClientRect(); return r.width <= b.width + .5 && r.height < 24 && e.querySelector('.page-tile-icon').offsetWidth <= b.width + .5; });
        return getComputedStyle(tiles[0].parentNode).gridTemplateColumns.split(' ').length + (whole ? '' : 'cut') + (tiles.some((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth) ? 'wide' : ''); })()`);
    };
    const sizes = [320, 360, 393, 430, 768, 1024, 1440], auto = [];
    await t.open(''); await t.loaded(); await t.eval(`(applyDisplay(''), true)`);
    for (const width of sizes) auto.push(await iconRow(width));
    console.log('icons', sizes.join(), auto.join());
    t.check('Auto fits more icons on a wider screen', auto.every((n) => Number(n) >= 4) && auto[2] === '5' && auto.every((n, i) => !i || Number(n) >= Number(auto[i - 1])) && Number(auto[4]) > 6 && Number(auto[6]) >= 9);
    await t.eval(`(applyDisplay(JSON.stringify({ icons: 8 })), true)`);
    const fixed = []; for (const width of [1440, 1024, 768, 393]) fixed.push(await iconRow(width));
    t.check('a fixed number holds wherever it fits, and a narrow screen shows what fits', fixed.join() === '8,8,8,6' || console.log(fixed));
    const each = []; for (const n of [3, 4, 5, 6, 7, 9, 10, 11, 12]) { await t.eval(`(applyDisplay('{"icons":${n}}'), true)`); each.push(await iconRow(1440)); }
    t.check('every number offered is exact on a wide screen', each.join() === '3,4,5,6,7,9,10,11,12' || console.log(each));
    t.check('a number that isn\'t offered is Auto', await t.eval(`(() => { const seen = ['50', '"x"', '{"phone":6}'].map((v) => { applyDisplay('{"icons":' + v + '}'); return pickedIconRow(); }); return seen.every((v) => v === null) && !document.documentElement.style.getPropertyValue('--icon-row'); })()`));
    await t.cdp('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
    await t.open('setting/display/'); await t.loaded(); await t.until(`shown('#display-pages li')`);
    await t.set('#display-icons', '6'); await t.click('#display-save-btn'); await t.until(`$('#undo-toast-message').textContent === 'Saved' && !$('#display-save-btn').dataset.busy`);
    t.check('the page saves the number with the rest', await t.eval(`JSON.parse(${saved}[0][1]).icons`) === 6);
    await t.open('setting/display/'); await t.loaded(); await t.until(`shown('#display-pages li')`);
    t.check('and shows it again', await t.eval(`$('#display-icons').value === '6'`)); await t.shot('setting-display-icons');
    await t.click('#display-reset-btn'); await t.click('#display-save-btn'); await t.until(`$('#undo-toast-message').textContent === 'Saved' && !$('#display-save-btn').dataset.busy`);
    t.check('♻️ then 💾 leaves the row blank', await t.eval(`${saved}.every((r) => !r[1]) && !localStorage.getItem('health_display')`));
    await t.phone(); await sleep(300); await t.shot('setting-display-phone');
    t.check('Display fits a phone', await t.eval(`document.documentElement.scrollWidth <= 390`));
    await t.open(''); await t.loaded(); t.check('and home is the app\'s own again', await home() === own.join(' '));
    await sleep(1200); // its cards have come in
    t.check('a phone\'s one column reads in the picked order', await t.eval(`(() => { applyDisplay(JSON.stringify({ cards: { order: ['sleep', 'status', 'activity', 'macronutrient', 'progress', 'gaps'] }, bar: { hidden: ['today'] } })); return [...document.querySelectorAll('#health [data-card]')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((e) => e.dataset.card).join(); })()`) === 'icons,sleep,status,activity,macronutrient,progress,gaps');
    await t.shot('home-phone-order');
    await t.eval(`(signOut(), true)`); await sleep(500);
    t.check('signing out forgets it, and 🔑 still shows', await t.eval(`!localStorage.getItem('health_display') && shown('#signin-btn')`) && await home() === own.join(' '));
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  async progress(t) {
    await t.newUser(); await sleep(300);
    // The card for a goal, from a first, a 28-days-ago and today's average; null: no readings.
    const card = (goal, kg) => t.eval(`(() => {
      currentSettings = { ...currentSettings, BODY_MASS_GOAL_MODE: '${goal}', BODY_MASS_HEALTHY_KG: 70, RECOMPOSITION_BODY_MASS_KG: 70, HEIGHT_CM: 175, SEX: 'male', BIRTH_DATE: '1990-01-01' };
      const kg = ${JSON.stringify(kg)};
      const days = kg ? [60, 28, 0].map((ago, i) => [isoFromDate(daysAfter(new Date(), -ago)), kg[i]]) : [];
      storedMassByDate = () => new Map(days.map(([d, m]) => [d, { m_avg: m }]));
      storedMassAsOf = () => (days.length ? { m_avg: days.at(-1)[1] } : null);
      renderHealthProjectionChart(days.map(([date, amount]) => ({ date, category: 'Body Mass', amount })));
      return [...document.querySelectorAll('#body-mass-progress-meter .body-mass-progress-meter-stat')].filter((e) => e.checkVisibility())
        .map((e) => e.innerText.replace(/\\s+/g, ' ').trim()).join(' | ');
    })()`);
    const says = async (name, goal, kg, want) => { const got = await card(goal, kg); t.check(name, want.test(got) || console.log(got)); };
    await says('recomposition: its weeks in range under the bar', 'recomposition', [75, 70.1, 70.4], /^2 of the last 8 weeks in range$/);
    await says('recomposition: its own words before any reading', 'recomposition', null, /^— weeks in range$/);
    await says('maintenance: no other figures than the bar\'s', 'maintenance', [75, 70.1, 70.4], /^$/);
    // Days in the band, from [days ago, the average] pairs; the phase began 3 days ago.
    const held = (days) => t.eval(`(() => { const kept = currentSettings; currentSettings = { ...kept, [PHASE_IN_FORCE]: '', GLYCOGEN_SWING_KG: '1.9', PLAN_JSON: JSON.stringify({ goals: [{ start: isoFromDate(daysAfter(new Date(), -40)), goal: 'fat-loss', body_mass_healthy_kg: 70 }, { start: isoFromDate(daysAfter(new Date(), -3)), goal: 'maintenance', body_mass_healthy_kg: 70 }] }) };
      const days = ${JSON.stringify(days)}.map(([ago, m]) => ({ date: isoFromDate(daysAfter(new Date(), -ago)), m })); storedMassByDate = () => new Map(days.map((d) => [d.date, { m_avg: d.m }])); storedMassAsOf = () => (days.length ? { m_avg: days.at(-1).m } : null);
      try { renderHealthProjectionChart(days.map(({ date, m }) => ({ date, category: 'Body Mass', amount: m }))); return $('#progress-band-days').textContent; } finally { currentSettings = kept; } })()`);
    const spans = [];
    for (const days of [[[20, 75], [12, 73], [11, 71], [5, 70.5], [0, 70]], [[9, 70], [4, 74], [2, 71], [0, 70]], [[6, 70], [0, 75]], [[1, 74], [0, 70]], [[30, 70], [0, 70]], []]) spans.push(await held(days));
    t.check('the days the average has been in the band, not those of the phase', spans.join('|') === '12 days in band|3 days in band|out of band|1 day in band|31 days in band|' || console.log(spans));
    // Readings up to `ago` days back, drawn; where each label and part is, in kg along the bar.
    const bar = (goal, kg, ago = 0) => t.eval(`(() => {
      currentSettings = { ...currentSettings, BODY_MASS_GOAL_MODE: '${goal}' };
      const days = ${JSON.stringify(kg)}.map((amount, i, all) => ({ date: isoFromDate(daysAfter(new Date(), i - all.length + 1 - ${ago})), category: 'Body Mass', amount }));
      storedMassByDate = () => new Map(days.map((d) => [d.date, { m_avg: d.amount }]));
      storedMassAsOf = () => (days.length ? { m_avg: smoothedBodyMassKg(days) } : null);
      renderHealthProjectionChart(days);
      const box = (e) => e.getBoundingClientRect(); const track = box($('.mass-band-track')); const text = (id) => $('#mass-band-' + id).textContent;
      const part = (e) => e.checkVisibility() ? [(box(e).left - track.left) / track.width * 100, (box(e).right - track.left) / track.width * 100] : null;
      const labels = [...document.querySelectorAll('.mass-band-labels > span')].filter((e) => e.textContent);
      const rows = [...document.querySelectorAll('.mass-band-labels')].map((row) => [...row.children].filter((e) => e.textContent).map(box));
      const [range, below, above] = [...document.querySelectorAll('.mass-band-range')].map(part);
      return { head: text('latest-label') + ' ' + text('latest') + ' | ' + text('average'), bmi: text('bmi'), bmiWant: days.length && getSetting('HEIGHT_CM', null) ? computeBmi(smoothedBodyMassKg(days), getSetting('HEIGHT_CM', null)) + ' kg/m²' : '—', red: $('#mass-band-average').classList.contains('danger'), labels: labels.map((e) => e.textContent).join(' | '),
        sd: bodyMassSdKg(days), m: smoothedBodyMassKg(days), band: days.length ? (({ lowKg, highKg }) => ({ lowKg, highKg }))(maintenanceBand(days.at(-1).amount)) : null, range, below, above,
        inside: labels.every((e) => box(e).left >= track.left - 1 && box(e).right <= track.right + 1), apart: rows.every((row) => row.every((r, i) => !i || r.left >= row[i - 1].right + 2)), old: shown('#body-mass-progress-meter-callout') };
    })()`);
    const near = (a, b) => Math.abs(a - b) < 1;
    for (const goal of ['maintenance', 'recomposition']) {
      const got = await bar(goal, [70.2, 71, 70.4, 71.2, 70.6, 70.5]), { lowKg, highKg } = got.band, pct = (kg) => (kg - lowKg) / (highKg - lowKg) * 100, r = (v) => Math.round(v * 10) / 10;
      t.check(`${goal}: today and the average ± its spread`, got.head === `Today 70.5 kg | ${got.m} ± ${got.sd} kg` && got.sd > 0 && !got.red && !got.old || console.log(got));
      t.check(`${goal}: the BMI of the average`, got.bmi === got.bmiWant && got.bmi !== '—' || console.log(got));
      t.check(`${goal}: the bar's numbers are the window's lowest and highest, the band and the desired mass`, got.labels === `70.2 | 71.2 | min ${r(lowKg)} | 70 | ${r(highKg)} max` || console.log(got));
      t.check(`${goal}: the solid part runs between those readings`, near(got.range[0], pct(70.2)) && near(got.range[1], pct(71.2)) && !got.below && !got.above && got.inside && got.apart || console.log(got));
    }
    await bar('recomposition', [70.2, 71, 70.5]);
    t.check('only its title is bold', await t.eval(`[...document.querySelectorAll('#body-mass-progress-meter *')].filter((e) => e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && Number(getComputedStyle(e).fontWeight) > 400).map((e) => e.id).join()`) === 'progress-title');
    t.check('every text of the card is one size, that of the other cards', await t.eval(`(() => { const size = (e) => getComputedStyle(e).fontSize; const texts = [...document.querySelectorAll('#body-mass-progress-meter *')].filter((e) => e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())); const sizes = new Set([...texts, document.querySelector('#today-sleep .macro-row > span')].map(size)); return (texts.length > 8 && sizes.size === 1) || [...sizes].join(); })()`).then((got) => got === true || console.log(got)));
    t.check('maintenance: one bar, recomposition its weeks under it', !(await bar('maintenance', [70, 70.5]), await t.eval(`shown('#time-progress-meter')`)) && (await bar('recomposition', [70, 70.5]), await t.eval(`shown('#time-progress-meter')`)));
    await bar('recomposition', [70.2, 71, 70.4, 71.2, 70.6, 70.5]); await t.shot('progress-recomposition');
    await bar('maintenance', [70.2, 71, 70.4, 71.2, 70.6, 70.5]); await t.shot('progress-maintenance');
    await t.phone(); await sleep(300); await t.shot('progress-maintenance-phone');
    const fits = [];
    for (const kg of [[70.2, 71.4, 70.6], [70.5, 70.6, 70.5], [68.2, 68.9, 68.1], [66, 74, 74, 66], [60, 61, 60], [80, 81, 80], [71.8, 71.9, 70.9]]) fits.push(await bar('maintenance', kg));
    t.check('on a phone no label overlaps another or leaves the bar', fits.every((f) => f.inside && f.apart) || console.log(fits.filter((f) => !f.inside || !f.apart)));
    await bar('maintenance', [70.5, 72.6, 71.2]); await t.shot('progress-outside-phone');
    await t.cdp('Emulation.clearDeviceMetricsOverride');
    t.check('close readings share a label', /^70\.5-70\.6 \| min/.test(fits[1].labels) || console.log(fits[1]));
    t.check('readings past both ends are red, an average inside is not', fits[3].below && fits[3].above && fits[3].range && !fits[3].red || console.log(fits[3]));
    t.check('an average outside is red, with nothing green', fits[5].red && fits[5].above && !fits[5].range && !fits[5].below || console.log(fits[5]));
    const late = await bar('maintenance', [70.5, 70.9], 2), none = await bar('maintenance', []);
    t.check('without a reading today it says which day the latest is', /^Latest, \d+ \w+ 70\.9 kg \|/.test(late.head) || console.log(late));
    t.check('before any reading it has dashes, not errors', none.head === 'Today — | —' && none.bmi === '—' && none.inside && none.apart || console.log(none));
    await bar('lean-gain', [70, 70.5]); t.check('the other goals keep their own bar', await t.eval(`!shown('#mass-band') && shown('#body-mass-progress-meter-callout') || !shown('#mass-band')`));
    t.check('weeks in range: one bad day keeps its week, a bad or unweighed week is not in, and earlier goals are left out', await t.eval(`(() => {
      const day = (ago) => isoFromDate(daysAfter(new Date(), -ago)); const today = day(0); const band = { contains: (kg) => kg >= 68 && kg <= 72 };
      const of = (kgAt, days, since = null) => { const { held, weeks } = maintenanceWeeksInBand(new Map(Array.from({ length: days }, (_, i) => days - 1 - i).filter((ago) => kgAt(ago) !== null).map((ago) => [day(ago), { m_avg: kgAt(ago) }])), band, today, since); return held + '/' + weeks; };
      const kept = currentSettings; const phase = (ago, goal) => ({ start: day(ago), goal });
      const since = (phases) => { currentSettings = { ...kept, [PHASE_IN_FORCE]: phases.at(-1).start, BODY_MASS_GOAL_MODE: phases.at(-1).goal, PLAN_JSON: JSON.stringify({ goals: phases }) }; try { return goalSince(today); } finally { currentSettings = kept; } };
      const got = [of(() => 70, 90), of((a) => (a === 3 ? 73 : 70), 90), of((a) => (a >= 7 && a < 14 ? 74 : 70), 90), of((a) => (a >= 7 && a < 14 ? null : 70), 90), of(() => 70, 15), of(() => 80, 90), of((a) => (a > 20 ? 80 : 70), 90, day(20)), of(() => null, 9),
        since([phase(99, 'fat-loss'), phase(40, 'maintenance'), phase(9, 'maintenance')]) === day(40), since([phase(40, 'maintenance')]) === null, since([phase(40, 'maintenance'), phase(9, 'fat-loss')]) === day(9)].join();
      return got === '8/8,8/8,7/8,7/8,3/3,0/8,3/3,0/0,true,true,true' || got; })()`).then((got) => got === true || console.log(got)));
    await says('lean gain: its own words before any reading', 'lean-gain', null, /^— gaining \| — target rate$/);
    await says('fat loss: kg lost', 'fat-loss', [80, 78, 76], /^4 kg lost \| 6 kg left/);
    await says('fat loss: a gain is not called lost', 'fat-loss', [80, 81, 82], /^2 kg gained \| 12 kg left/);
    await says('fat loss: before any reading', 'fat-loss', null, /^— lost \| — left \| — elapsed \| — ahead$/);
    t.check('no script errors', !t.errors.length || console.log(t.errors));
  },
  // Every saved field of every page and form: yellow once changed, plain when typed back and after 💾.
  async unsaved(t) {
    await t.newUser();
    const yellow = (root) => t.eval(`[...document.querySelectorAll('${root} .field-pending')].filter((e) => e.checkVisibility()).map((e) => e.id || e.textContent.trim()).join()`);
    const settle = () => sleep(60);
    // Changes each field alone and puts it back; the ones that didn't turn yellow, or stayed so.
    const sweep = (root) => t.eval(`(async () => {
      const bad = []; const wait = () => new Promise((r) => setTimeout(r, 25)); const count = () => document.querySelectorAll('${root} .field-pending').length;
      const keys = rootFields('${root.slice(1)}').filter((f) => f.checkVisibility() && !f.readOnly && !f.disabled && f.type !== 'radio' && !f.closest('.display-list') && !savedFields.get('${root.slice(1)}').exempt(f) && !f.matches('.formula-field-computed')).map(fieldKey);
      const find = (key) => rootFields('${root.slice(1)}').find((f) => fieldKey(f) === key);
      const put = (f, v) => { if (isTickBox(f)) { f.click(); return; } f.value = v; f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); };
      if (count()) bad.push('yellow at the start: ' + count());
      for (const key of keys) {
        const f = find(key); const was = f.value;
        const next = f.tagName === 'SELECT' ? [...f.options].map((o) => o.value).find((v) => v !== was) : f.type === 'time' ? '03:07' : f.type === 'date' ? '2026-01-05' : was && Number.isFinite(Number(was)) ? String(Number(was) + 1) : was ? was + 'x' : '7';
        put(f, next); await wait();
        const now = find(key); if (now && !(isTickBox(now) ? now.closest('label') ?? now : now).matches('.field-pending')) bad.push(key + ' not yellow');
        if (now) put(now, was); await wait();
        if (count()) { bad.push(key + ' leaves ' + [...document.querySelectorAll('${root} .field-pending')].map((e) => e.id || e.textContent.trim()).join('+')); }
      }
      return [keys.length, ...bad].join(' | ');
    })()`);
    const swept = async (name, root, min) => { const found = await sweep(root); t.check(`${name}: each of its fields is yellow while changed, and only then`, /^\d+$/.test(found) && Number(found) >= min || console.log(found)); };
    const save = async (button, root) => { await t.click(button); await t.until(`!$('${button}').dataset.busy && !$('${button}').disabled && !document.querySelector('${root} .field-pending')`); };
    const colour = (s) => t.eval(`getComputedStyle($('${s}')).backgroundColor`);

    await t.open('setting/ai/'); await t.loaded(); await t.until(`shown('#setting-ai')`); await swept('AI', '#setting-ai', 5);
    await t.set('#setting-ai input[data-key="USDA_FDC_API_KEY"]', 'k1'); await settle();
    await sleep(400);
    t.check('it is the yellow of the Log lines', await colour('#setting-ai input[data-key="USDA_FDC_API_KEY"]') === await t.eval(`(() => { const e = document.body.appendChild(document.createElement('i')); e.className = 'line-pending'; const c = getComputedStyle(e).backgroundColor; e.remove(); return c; })()`)); await t.shot('unsaved-ai');
    await save('#settings-save-btn', '#setting-ai'); t.check('AI: 💾 clears it', await yellow('#setting-ai') === '');

    await t.open('setting/sleep/'); await t.loaded(); await t.until(`shown('#setting-sleep')`); await swept('Sleep', '#setting-sleep', 15);
    await t.set('#sleep-work-bed', '22:30'); await t.click('#sleep-work-days input'); await settle(); await t.shot('unsaved-sleep');
    await save('#sleep-save-btn', '#setting-sleep'); t.check('Sleep: 💾 clears it', await yellow('#setting-sleep') === '' && await t.eval(`$('#sleep-work-bed').value === '22:30'`));

    await t.open('setting/activity/'); await t.loaded(); await t.until(`shown('#desired-activity-min')`); await swept('Desired activity', '#desired-activity-card', 3);
    await t.set('#desired-activity-min', '77'); await settle(); await t.shot('unsaved-activity');
    await save('#desired-activity-save-btn', '#desired-activity-card'); t.check('Desired activity: 💾 clears it', await yellow('#desired-activity-card') === '');

    await t.open('setting/display/'); await t.loaded(); await t.until(`shown('#display-pages li')`); await swept('Display', '#setting-display', 1);
    await t.click('#display-pages li:nth-child(2) button'); await t.click('#display-cards li:last-child input'); await t.click('input[name="display-theme"][value="light"]'); await settle();
    t.check('Display: the moved lines, the ticked one and the new theme', (await t.eval(`[...document.querySelectorAll('#setting-display .field-pending')].map((e) => e.dataset.id ?? e.textContent.trim()).join()`)) === 'Light,chart,paper,gaps' || console.log(await t.eval(`[...document.querySelectorAll('#setting-display .field-pending')].map((e) => e.dataset.id ?? e.textContent.trim()).join()`)));
    await t.shot('unsaved-display');
    await t.click('#display-pages li:nth-child(2) button'); await t.click('#display-cards li:last-child input'); await settle(); t.check('put back, only the theme is', await yellow('#setting-display') === 'Light');
    await save('#display-save-btn', '#setting-display');

    await t.open('setting/plan/'); await t.loaded(); await sleep(400); await swept('Plan', '#health-plan-panel', 15);
    await t.set('#formula-body-mass', '91'); await settle(); t.check('Plan: a body mass only tried out is not', await yellow('#health-plan-panel') === '' || console.log(await yellow('#health-plan-panel')));
    await t.set('#formula-tef-pct', '11'); await t.click('input[name="formula-lbm-formula"][value="navy"]'); await settle(); await t.shot('unsaved-plan');
    t.check('Plan: a figure with its other unit, and a pick', /formula-tef-pct/.test(await yellow('#health-plan-panel')) && await t.eval(`$('input[name="formula-lbm-formula"][value="navy"]').closest('.field-pending') !== null`));
    await save('#formula-save-btn', '#health-plan-panel'); t.check('Plan: 💾 clears it', await t.eval(`$('#formula-tef-pct').value === '11'`));

    await t.open('setting/dri/'); await t.loaded(); await sleep(300);
    await t.set('#reference-sex', 'male'); await t.set('#reference-age', '40'); await t.set('#reference-height', '180'); await t.set('#reference-body-mass', '80');
    await save('#reference-save-btn', '#reference-intakes-panel'); await swept('DRI', '#reference-intakes-panel', 50);
    await t.set('#reference-body tr[data-nutrient="Calcium, Ca"] input', '1300'); await settle(); t.check('DRI: an amount in the table', await t.eval(`$('#reference-body tr[data-nutrient="Calcium, Ca"] input').matches('.field-pending') && document.querySelectorAll('#reference-body .field-pending').length === 1`)); await t.shot('unsaved-dri');
    await save('#reference-save-btn', '#reference-intakes-panel');

    await t.open('activity/add/'); await t.loaded(); await t.until(`shown('#activity-name')`); await swept('Activity form', '#activity-form', 13);
    await t.open('pantry/add/'); await t.loaded(); await t.until(`shown('#nutrition-name')`); await swept('Pantry form', '#nutrition-form', 16);
    await t.set('#nutrition-name', 'Test Oat'); await t.set('#nutrition-amount', '100g'); await t.set('#nutrition-calories', '380'); await t.set('#nutrition-protein', '13'); await settle(); await t.shot('unsaved-pantry');
    t.check('Pantry form: what was typed', /nutrition-name,nutrition-amount,nutrition-calories,nutrition-protein/.test(await yellow('#nutrition-form')) || console.log(await yellow('#nutrition-form')));
    await save('#nutrition-form button[type="submit"]', '#nutrition-form');
    await t.open('setting/ai_json/'); await t.loaded(); await t.until(`shown('#setting-value')`); await swept('Setting form', '#setting-form', 3);

    await t.open('log/add/'); await t.loaded(); await t.until(`shown('#physique-body-mass')`); await swept('Log form', '#physique-form', 4);
    await t.set('#physique-body-mass', '80'); await t.set('#physique-consumption', '100g Test Oat'); await settle(); await t.click('#physique-calc-btn'); await t.until(`!$('#physique-calc-btn').disabled && Number($('#physique-calories-in').value) > 0`); await settle();
    t.check('Log form: what Calculate filled in is yellow too, and so are the lines', await t.eval(`['#physique-calories-in', '#physique-protein-in', '#physique-body-mass'].every((s) => $(s).matches('.field-pending')) && document.querySelectorAll('#physique-form .line-pending').length > 0`)); await t.shot('unsaved-log');
    await t.click('#physique-form button[type="submit"]'); await t.until(`!$('#physique-form button[type="submit"]').dataset.busy && !document.querySelector('#physique-form :is(.field-pending, .line-pending)')`);
    t.check('Log form: 💾 clears them all', await t.eval(`${sheet('Physique')}.length > 0`));
    // 404 is how an address without a file opens, here and on GitHub Pages.
    const errors = t.errors.filter((e) => !/404/.test(e)); t.check('no errors', !errors.length || console.log(errors));
  },
  async menu(t) {
    await t.newUser();
    await t.click('#account-menu-btn');
    t.check('the Figures switch is gone', await t.eval(`!$('#privacy-toggle') && !/Figures/.test($('#account-menu-dropdown').innerText)`));
    // An old choice to hide figures, in the browser and the sheet, hides nothing.
    await t.eval(`(() => { const b = JSON.parse(localStorage.__fake_sheet); b.sheets.find((s) => s.title === 'Setting').rows.push(['SHOW_AMOUNTS', 0, '']); localStorage.__fake_sheet = JSON.stringify(b); localStorage.health_switches = '{"SHOW_AMOUNTS":0}'; return true; })()`);
    await t.open(''); await t.loaded(); await sleep(400);
    t.check('figures always show', await t.eval(`!/\\*/.test($('#dashboard').innerText) && /2,000 kcal/.test($('#dashboard').innerText)`));
    await t.click('#account-menu-btn'); await t.shot('menu');
    const system = async (value) => { await t.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] }); await sleep(300); await t.until(`!document.body.getAnimations().some((a) => a.playState === 'running')`); };
    const theme = `(document.documentElement.dataset.theme || 'light') + ' ' + getComputedStyle(document.body).backgroundColor + ' ' + Chart.defaults.borderColor`;
    t.check('no Dark mode switch', await t.eval(`!$('#theme-toggle') && !/Dark/.test($('#account-menu-dropdown').innerText)`));
    await t.open('setting/plan/'); await t.loaded();
    await t.eval(`(localStorage.health_theme = 'dark', true)`);
    await system('light'); const light = await t.eval(theme);
    await t.set('#formula-body-mass-smooth', '77.7');
    await system('dark'); const dark = await t.eval(theme);
    t.check('the page and its charts turn dark with the system', light.startsWith('light') && dark.startsWith('dark') && light.split(' ').slice(1).join() !== dark.split(' ').slice(1).join() && light.split(' ').pop() !== dark.split(' ').pop() || console.log(light, dark));
    t.check('what you typed stays', await t.eval(`$('#formula-body-mass-smooth').value === '77.7'`));
    await t.open('chart/'); await t.loaded(); await sleep(500);
    t.check('a page opened in the dark is dark', await t.eval(theme) === dark);
    await t.shot('chart-dark');
    await system('light');
    t.check('and light again with the system, whatever was saved before', await t.eval(theme) === light);
    for (const path of ['setting/plan/', 'setting/']) {
      await t.open(path); await t.loaded(); await t.until(`shown('${path === 'setting/' ? '#setting .page-tile' : '#health-plan-panel'}')`);
      t.check(`${path} lists no unused display switch`, await t.eval(`!/SHOW_/.test($('#dashboard').innerText)`));
    }
    await t.eval(`(allSettingRows = [...Object.keys(SETTING_DEFAULT_NOTES), ...Object.keys(SETTING_GROUPS), 'INSIGHT_PLAN_LAST_RESULT', 'WEEKLY_FAT_LOSS_KG', 'WELLNESS_INSIGHT_LAST_GENERATED_AT', 'FINANCIAL_INSIGHT_LAST_RESULT', 'FINANCIAL_INSIGHT_LAST_GENERATED_AT', 'INSIGHT_MICRO_LAST_RESULT', 'WIDGET_DEFAULT_CITY', 'FINNHUB_API_KEY', 'RECURRING_EXPENSES', 'SOME_NEW_KEY'].map((key, i) => ({ row: i + 2, key, value: '', notes: '' })), true)`);
    const keys = `allSettingRows.map((s) => s.key).filter(isHealthSettingKey).sort()`;
    const all = await t.eval(keys);
    const read = [...new Set(readdirSync(join(ROOT, 'asset/script')).flatMap((f) => [...readFileSync(join(ROOT, 'asset/script', f), 'utf8').matchAll(/getSetting(?:String)?\('([A-Z_0-9]+)'/g)].map((m) => m[1])))];
    t.check('every setting the app reads is known', read.length > 20 && (await t.eval(`${JSON.stringify(read)}.filter((k) => !${JSON.stringify(all)}.includes(SETTING_GROUP_OF_KEY[k] ?? k)).join()`)) === '');
    await t.open('setting/'); await t.loaded();
    t.check('Setting lists no saved answers', await t.eval(`shown('#setting .page-tile') && !$('#settings-table') && !/INSIGHT_/.test($('#setting').innerText) && !shown('#add-setting-btn')`));
    for (const old of ['health', 'responses', 'profile']) {
      await t.cdp('Page.navigate', { url: `${SITE}setting/${old}/` });
      await sleep(300); await t.until(`location.pathname === '/setting/' && document.readyState === 'complete' && typeof dashboardDataLoaded !== 'undefined' && dashboardDataLoaded && shown('#setting .page-tile')`);
      t.check(`the old /setting/${old}/ address opens Setting`, await t.eval(`document.title === 'Setting — Health'`));
    }
    t.errors.length = 0; // those addresses' own 404s
    t.check('the sheet keeps the row', await t.eval(`${sheet('Setting')}.some((r) => r[0] === 'SHOW_AMOUNTS')`));
    await t.shot('settings');
    await t.open(''); await t.loaded(); await t.click('#account-menu-btn');
    t.check('Setting is not in the account menu', await t.eval(`!$('#account-menu-dropdown a[href="setting/"]')`));
    t.check('the account menu opens, with Clear cache and Sign out', await t.eval(`shown('#clear-cache-btn') && shown('#refresh-btn') && shown('#signout-btn')`));
    t.check('it renames and switches the spreadsheet too, and nothing exports', await t.eval(`shown('#account-menu #rename-sheet-btn') && shown('#account-menu #switch-sheet-btn') && !$('#export-physique-btn')`));
    await t.eval(`(window.prompt = (said, name) => { window.askedName = name; return 'Renamed by test'; }, window.renamedTo = null, window.renameActiveSpreadsheet = async (name) => { window.renamedTo = name; }, window.picked = false, window.pickAndLoadSpreadsheet = async () => { window.picked = true; }, true)`);
    await t.click('#rename-sheet-btn'); await t.until(`window.renamedTo === 'Renamed by test' && window.askedName`);
    await t.click('#account-menu-btn'); await t.click('#switch-sheet-btn'); await t.until(`window.picked`);
    t.check('and both still work', true);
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
