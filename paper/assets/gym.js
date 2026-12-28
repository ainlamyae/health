// The Gym pages (gym/index.html): one tile per group, then a group's own page
// (gym/?group=<slug>) with each activity's name, load · sets x reps · rest and its
// movement figure. The app's Activity → Workouts, read only.

const GYM_IMAGE_DIR = '../../assets/images/activities/';

// Group, then its activities: name, load · sets x reps · rest, figure file.
const GYM_GROUPS = [
  { name: 'Leg', activities: [
    ['Leg Press', '122kg · 3 x 10 · 90 sec rest', 'leg-press.gif'],
    ['Leg Extension (quads)', '90kg · 3 x 12 · 60 sec rest', 'leg-extension-quads.gif'],
    ['Leg Curl (hamstrings)', '54kg · 3 x 12 · 60 sec rest', 'leg-curl-hamstrings.gif'],
    ['Hip Abduction machine', '86kg · 3 x 12 · 60 sec rest', 'hip-abduction-machine.gif'],
    ['Hip Adduction machine', '86kg · 3 x 12 · 60 sec rest', 'hip-adduction-machine.gif'],
    ['Calf Raise machine', '119kg · 3 x 15 · 60 sec rest', 'calf-raise-machine.gif'],
  ] },
  { name: 'Push', activities: [
    ['Chest Press machine', '45kg · 3 x 10 · 90 sec rest', 'chest-press-machine.gif'],
    ['Shoulder Press machine', '70lb · 3 x 10 · 90 sec rest', 'shoulder-press-machine.gif'],
    ['Pec Deck / Chest Fly machine', '54kg · 3 x 10 · 90 sec rest', 'pec-deck-chest-fly-machine.gif'],
    ['Lateral Raise machine (or cable)', '5.7kg · 6 x 10 · 60 sec rest', 'left-lateral-raise-machine-or-cable.gif'],
    ['Cable Tricep Pushdown', '21kg · 3 x 10 · 60 sec rest', 'cable-tricep-pushdown.gif'],
  ] },
  { name: 'Pull', activities: [
    ['Lat Pulldown', '52kg · 3 x 10 · 90 sec rest', 'lat-pulldown.gif'],
    ['Seated Row machine', '54kg · 3 x 10 · 90 sec rest', 'seated-row-machine.gif'],
    ['Cable Bicep Curl', '19kg · 3 x 10 · 60 sec rest', 'cable-bicep-curl.gif'],
    ['Rear Delt Fly machine (or cable)', '45kg · 3 x 10 · 90 sec rest', 'rear-delt-fly-machine-or-cable.gif'],
  ] },
  { name: 'Dumbbell', activities: [
    ['Dumbbell Goblet Squat', '3 x 10 · 90 sec rest', 'dumbbell-goblet-squat.gif'],
    ['Dumbbell Bench Press', '35lb · 3 x 10 · 90 sec rest', 'dumbbell-bench-press.gif'],
    ['Dumbbell Row', '30lb · 3 x 10 · 90 sec rest', 'dumbbell-row.gif'],
    ['Dumbbell Shoulder Press', '35lb · 3 x 10 · 90 sec rest', 'dumbbell-shoulder-press.jpg'],
    ['Dumbbell Lateral Raise', '20lb · 3 x 8 · 60 sec rest', 'dumbbell-lateral-raise.gif'],
    ['Dumbbell Bicep Curl', '20lb · 3 x 10 · 60 sec rest', 'dumbbell-bicep-curl.gif'],
    ['Dumbbell Tricep Extension', '3 x 12 · 60 sec rest', 'dumbbell-tricep-extension.jpg'],
  ] },
  { name: 'Bodyweight', activities: [
    ['Crunch', '3 x 20 · 45 sec rest', 'crunch.jpg'],
    ['Plank', '3 x 45 sec · 45 sec rest', 'plank.jpg'],
    ['Side Plank (both sides)', '4 x 30 sec · 30 sec rest', 'side-plank-both-sides.jpg'],
    ['Leg Raise', '3 x 15 · 45 sec rest', 'leg-raise.gif'],
    ['Glute Bridge', '3 x 15 · 45 sec rest', 'glute-bridge.jpg'],
    ['Bird Dog (both sides)', '6 x 12 · 45 sec rest', 'bird-dog-both-sides.gif'],
    ['Push-up', '3 x 12 · 60 sec rest', 'push-up.gif'],
    ['Bodyweight Squat', '3 x 15 · 60 sec rest', 'bodyweight-squat.jpg'],
    ['Mountain Climber', '3 x 20 · 45 sec rest', 'mountain-climber.gif'],
    ['Pull-up', '-20kg · 3 x 7 · 60 sec rest', 'pull-up.gif'],
  ] },
  { name: 'Cardio', activities: [
    ['Swim', '30 min', 'backstroke.gif'],
    ['Run', '30 min', 'run.gif'],
  ] },
  { name: 'NEAT', activities: [
    ['Walk', '10000 step', 'walk.gif'],
  ] },
];

// "Leg" → "leg", the group's address.
function gymSlug(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function gymElement(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

// One activity: name, prescription, then the figure. A missing figure keeps its
// box, so every card in the grid stays the same height.
function gymActivityCard([name, line, file]) {
  const card = gymElement('li', 'card');
  card.append(gymElement('h3', null, name));
  if (line) card.append(gymElement('span', 'instruction-activity-meta instruction-activity-prescription', line));
  const blank = () => gymElement('div', 'instruction-figure');
  const img = gymElement('img', 'instruction-figure');
  img.src = GYM_IMAGE_DIR + file;
  img.alt = `${name}, movement guide`;
  img.loading = 'lazy';
  img.addEventListener('error', () => img.replaceWith(blank()), { once: true });
  card.append(img);
  return card;
}

function renderGym() {
  const slug = new URLSearchParams(location.search).get('group');
  const group = GYM_GROUPS.find((g) => gymSlug(g.name) === slug) || null;
  const crumb = document.getElementById('gym-crumb');
  const tiles = document.getElementById('gym-tiles-card');
  const list = document.getElementById('gym-activities');

  // Breadcrumb: every step a link but the page itself.
  crumb.innerHTML = '<a class="page-crumb-icon" href="../../" title="Health" aria-label="Health"><img src="../../favicon.svg" alt="" width="20" height="20"></a>';
  const steps = [['Health', '../../'], ['Paper', '../'], ['Gym', group ? './' : null]];
  if (group) steps.push([group.name, null]);
  steps.forEach(([label, href], i) => {
    if (i) crumb.append(gymElement('span', null, '/'));
    if (href) {
      const a = gymElement('a', null, label);
      a.href = href;
      crumb.append(a);
    } else {
      const here = gymElement('span', 'page-crumb-current', label);
      here.setAttribute('aria-current', 'page');
      crumb.append(here);
    }
  });

  document.title = group ? `${group.name} — Gym — Health` : 'Gym — Health';

  // The tiles on Gym's own page; a group's activities alone on its page.
  tiles.hidden = !!group;
  list.hidden = !group;
  if (!group) {
    const grid = document.getElementById('gym-tiles');
    grid.innerHTML = '';
    GYM_GROUPS.forEach((g) => {
      const tile = gymElement('a', 'page-tile');
      tile.href = `?group=${gymSlug(g.name)}`;
      tile.append(gymElement('span', 'page-tile-title', g.name));
      grid.append(tile);
    });
    return;
  }
  list.innerHTML = '';
  group.activities.forEach((a) => list.append(gymActivityCard(a)));
}

document.getElementById('footer-year').textContent = new Date().getFullYear();
renderGym();
