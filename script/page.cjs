#!/usr/bin/env node
// Writes everything that follows from the page list (asset/script/route.js):
//   - each page's folder: a copy of index.html with its own <base> and <title>
//   - 404.html: its list of pages, its script's hash and the security policy
//   - app.html: each page's name and the security policy
//   - asset/music/list.json: the songs in that folder (a site can't list a folder itself),
//     each with its title and artist from CREDIT.md, for a phone's lock screen
// and removes the folder of a page that has left the list.
//
// Usage:
//   node script/page.cjs           write what changed
//   node script/page.cjs --check   write nothing; exit 1 if anything is out of step

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { APP_SECTIONS } = require('../asset/script/route.js');

const ROOT = path.resolve(__dirname, '..');
const MARK = '<!-- Written by script/page.cjs from index.html and asset/script/route.js; do not edit. -->';
const POLICY = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/;
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const problems = [];

// Replaces exactly one match, so a changed file is reported rather than half-written.
function replaceOne(text, pattern, value, what) {
  const count = [...text.matchAll(new RegExp(pattern, `${pattern.flags.replace('g', '')}g`))].length;
  if (count !== 1) {
    problems.push(`${what}: expected once, found ${count} times`);
    return text;
  }
  return text.replace(pattern, () => value);
}

// Every address with a folder: { path, title }.
function folders() {
  const list = [];
  Object.values(APP_SECTIONS).forEach((section) => {
    const above = section.path ? [section.name, 'Health'] : ['Health'];
    const add = (address, names) => list.push({ path: address, title: names.join(' — ') });
    if (section.path) add(section.path, above);
    (section.children ?? []).forEach((child) => add(`${section.path}${child.route}/`, [child.name, ...above]));
    section.pages.filter((page) => !page.href).forEach((page) => {
      add(`${section.path}${page.route}/`, [page.name, ...above]);
      (page.children ?? []).forEach((child) => add(`${section.path}${page.route}/${child.route}/`, [child.name, page.name, ...above]));
    });
  });
  return list;
}

const HOME = read('index.html');

function stub({ path: address, title }) {
  const up = '../'.repeat(address.split('/').length - 1);
  // The home page's description and sharing tags are its own.
  let text = HOME.replace(/<meta name="(?:description|author)"[^>]*>\n|<link rel="canonical"[^>]*>\n|<meta property="og:[^>]*>\n/g, '');
  text = replaceOne(text, /<base href="[^"]*">/, `<base href="${up}">`, 'index.html <base>');
  return replaceOne(text, /<title>[^<]*<\/title>/, `<title>${title}</title>\n${MARK}`, 'index.html <title>');
}

function notFoundPage() {
  // The first folder of every address, which tells 404.html where the app's root is.
  const tops = [...new Set(folders().map((f) => f.path.split('/')[0]))];
  let text = replaceOne(read('404.html'), /var pages = \[[^\]]*\];/, `var pages = [${tops.map((p) => `'${p}'`).join(', ')}];`, '404.html pages');
  const script = /<script>([\s\S]*?)<\/script>/.exec(text)[1];
  const hash = crypto.createHash('sha256').update(script).digest('base64');
  const policy = POLICY.exec(HOME)[0].replace(/(script-src [^;]*)/, (rule) => `${rule} 'sha256-${hash}'`);
  text = replaceOne(text, POLICY, policy, '404.html policy');
  return text;
}

// app.html keeps the markup; the names in it come from the list.
function appPage() {
  let text = replaceOne(read('app.html'), POLICY, POLICY.exec(HOME)[0], 'app.html policy');
  Object.entries(APP_SECTIONS).forEach(([id, section]) => {
    const start = text.indexOf(`id="${id}" class="panel-group`);
    if (start < 0) { problems.push(`app.html: no section ${id}`); return; }
    const end = text.indexOf('\n    </section>', start);
    let group = text.slice(start, end);
    group = replaceOne(group, /(?<=<h2 class="panel-group-title"><a href="[^"]*">)[^<]*/, section.name, `app.html ${id} title`);

    const blocks = [...(section.route ? [section] : []), ...section.pages.filter((page) => !page.href)];
    const parts = group.split(/(?=<div class="panel"[^>]*data-route=")/);
    const routeOf = (part) => /^<div class="panel"[^>]*data-route="([^"]*)"/.exec(part)?.[1];
    const found = parts.map(routeOf).filter(Boolean);
    blocks.filter((b) => !found.includes(b.route)).forEach((b) => problems.push(`app.html: no panel for ${id}/${b.route}`));
    found.filter((r) => !blocks.some((b) => b.route === r)).forEach((r) => problems.push(`route.js: no entry for app.html's panel ${id}/${r}`));

    group = parts.map((part) => {
      const block = blocks.find((b) => b.route === routeOf(part));
      if (!block) return part;
      const at = `app.html ${id}/${block.route}`;
      let named = part.replace(/(<h2[^>]*>)[^<]*/, (_, tag) => `${tag}${block.name}`);
      const children = block.children ?? [];
      const buttons = [...named.matchAll(/<button[^>]*data-route="([^"]*)"/g)].map((m) => m[1]);
      buttons.filter((r) => !children.some((c) => c.route === r)).forEach((r) => problems.push(`route.js: no entry for ${at}'s button ${r}`));
      children.forEach((child) => {
        const button = new RegExp(`<button[^>]*data-route="${child.route}"[^>]*>(?:<span class="page-tile-title">[^<]*)?`);
        const tag = button.exec(named)?.[0];
        if (!tag) { problems.push(`${at}: no button for ${child.route}`); return; }
        named = replaceOne(named, button, tag.includes('data-route-view')
          ? tag.replace(/(<span class="page-tile-title">)[^<]*/, (_, span) => `${span}${child.name}`)
          : tag.replace(/aria-label="[^"]*"/, () => `aria-label="${child.name}"`), `${at}/${child.route}`);
      });
      return named;
    }).join('');
    text = text.slice(0, start) + group + text.slice(end);
  });
  return text;
}

// Page folders already on disk: only files this script (or a copy of its stub) wrote.
function writtenFolders(dir = '') {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !['asset', 'copyright', 'doc', 'node_modules', 'paper', 'privacy', 'script', 'test'].includes(e.name))
    .flatMap((e) => {
      const address = `${dir}${e.name}/`;
      const file = path.join(ROOT, address, 'index.html');
      const ours = fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes(MARK);
      return [...(ours ? [address] : []), ...writtenFolders(address)];
    });
}

const check = process.argv[2] === '--check';
const pages = folders();
const files = new Map(pages.map((page) => [`${page.path}index.html`, stub(page)]));
files.set('404.html', notFoundPage());
files.set('app.html', appPage());
const credits = new Map([...read('asset/music/CREDIT.md').matchAll(/^\| `([^`]+)` \| ([^|]+) \| ([^|]+) \|/gm)]
  .map(([, file, title, artist]) => [file, { title: title.trim(), artist: artist.trim() }]));
const songs = fs.readdirSync(path.join(ROOT, 'asset/music')).filter((name) => /\.(mp3|m4a)$/i.test(name)).sort()
  .map((file) => ({ file, ...credits.get(file) }));
songs.filter((song) => !song.title).forEach(({ file }) => problems.push(`asset/music/CREDIT.md: ${file} is missing`));
files.set('asset/music/list.json', `${JSON.stringify(songs, null, 2)}\n`);

const siteMap = read('doc/reference/site-map.md');
pages.filter((page) => !siteMap.includes(`\`/${page.path}\``)).forEach((page) => problems.push(`doc/reference/site-map.md: /${page.path} is missing`));

const changed = [...files].filter(([file, text]) => !fs.existsSync(path.join(ROOT, file)) || read(file) !== text);
const gone = writtenFolders().filter((address) => !files.has(`${address}index.html`));

if (problems.length || (check && (changed.length || gone.length))) {
  problems.forEach((problem) => console.error(problem));
  if (check) {
    changed.forEach(([file]) => console.error(`${file}: out of step`));
    gone.forEach((address) => console.error(`${address}: no longer in the list`));
  }
  console.error(problems.length ? 'Nothing written.' : 'Run: node script/page.cjs');
  process.exit(1);
}

if (!check) {
  changed.forEach(([file, text]) => {
    fs.mkdirSync(path.dirname(path.join(ROOT, file)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, file), text);
    console.log(`wrote ${file}`);
  });
  // Deepest first, so an emptied parent goes too; a folder holding anything else stays.
  gone.sort((a, b) => b.length - a.length).forEach((address) => {
    fs.rmSync(path.join(ROOT, address, 'index.html'));
    if (!fs.readdirSync(path.join(ROOT, address)).length) fs.rmdirSync(path.join(ROOT, address));
    console.log(`removed ${address}`);
  });
}
console.log(`${pages.length} pages in step`);
