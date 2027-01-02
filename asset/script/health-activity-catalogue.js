// The exercise catalogue: one row per movement on the 'Activity' sheet tab. The
// one source for the plan table, the cards, METs, muscle groups and figures.
//
// Columns: Category · Group · Name · Unit · "Sets x Reps, Rest" · Image · MET ·
// Muscle Group · Load (the sheet's Weight) · Weekly Desired · Time per Unit · Load Counts As. Name is
// the join key: it must match what the workout note lines carry.

// Sheet row of the first catalogue entry; row 1 is the header.
const ACTIVITY_FIRST_ROW = 2;
const ACTIVITIES_RANGE = sheetRange(CONFIG.SHEETS.ACTIVITIES, `A${ACTIVITY_FIRST_ROW}:L`);
const ACTIVITY_COLUMN_COUNT = 12;
// The columns older sheets lack, by address.
const ACTIVITY_ADDED_HEADERS = { K1: 'Time per Unit', L1: 'Load Counts As' };

// Compendium 02054 general value, for a name the sheet doesn't price. Not
// health-math.js's ACTIVITY_MET_FALLBACK, which is the daily activity's intensity.
const EXERCISE_MET_FALLBACK = 3.5;

let allActivities = [];
let activitiesByName = new Map();
let activitiesDataLoaded = false;
let activityListenersAttached = false;
let activitiesSheetId = null;
let editingActivityRow = null;
// The entry being edited, so Update knows the OLD name to sweep Physique for
// (null for Add and Duplicate).
let editingActivityEntry = null;

async function fetchActivitiesSheetId() {
  const metadata = await getSpreadsheetMetadata();
  return findSheetId(metadata, CONFIG.SHEETS.ACTIVITIES);
}

// "3 x 10, 90 sec" -> { amount: "3 x 10", rest: "90 sec", restSec: 90 }. Split on
// the LAST comma, so a hold's "3 x 45 sec, 45 sec" divides correctly.
function splitAmountAndRest(cell) {
  const text = cellText(cell).trim();
  const comma = text.lastIndexOf(',');
  if (comma === -1) return { amount: text, rest: '', restSec: null };

  const rest = text.slice(comma + 1).trim();
  const restMatch = /(\d+)/.exec(rest);
  return { amount: text.slice(0, comma).trim(), rest, restSec: restMatch ? Number(restMatch[1]) : null };
}

// The amount read by the row's Unit: a hold, reps, steps or minutes.
function parseActivityAmount(amount, unit) {
  const holdMatch = /^(\d+)\s*[x×]\s*(\d+)\s*sec$/i.exec(amount);
  const repsMatch = /^(\d+)\s*[x×]\s*(\d+)$/.exec(amount);
  const plainMatch = /^(\d+)/.exec(amount);

  if (unit === 'sec' && holdMatch) return { sets: Number(holdMatch[1]), hold: Number(holdMatch[2]) };
  if (unit === 'step' && plainMatch) return { steps: Number(plainMatch[1]) };
  if (unit === 'min' && plainMatch) return { minutes: Number(plainMatch[1]) };
  if (repsMatch) return { sets: Number(repsMatch[1]), reps: Number(repsMatch[2]) };
  return {};
}

function activityCellText(row, index) {
  return cellText(row[index]).trim();
}

// A number, or null for a blank cell.
function activityCellNumber(row, index) {
  return (row[index] !== undefined && row[index] !== '') ? Number(row[index]) : null;
}

function activityFromSheetRow(row, i) {
  const unit = activityCellText(row, 3).toLowerCase();
  const { amount, rest, restSec } = splitAmountAndRest(row[4]);
  return {
    // The sheet row an edit or delete addresses.
    row: i + ACTIVITY_FIRST_ROW,
    category: activityCellText(row, 0),
    group: activityCellText(row, 1),
    name: activityCellText(row, 2),
    unit,
    amount,
    rest,
    restSec,
    quantity: parseActivityAmount(amount, unit),
    image: activityCellText(row, 5),
    met: activityCellNumber(row, 6),
    muscleGroup: activityCellText(row, 7),
    weight: activityCellText(row, 8),
    // Desired sessions/week for the row's Group (Activity Rotation chart). Every
    // row in a Group carries it; see trackedActivityGroups.
    weeklyDesired: activityCellNumber(row, 9),
    // Seconds one rep or step takes; null uses Setting's pace (activeSecondsForNoteLine).
    unitSec: activityCellNumber(row, 10),
    // 'Each side', 'Total' or blank (loadIsEachSide).
    loadCountsAs: activityCellText(row, 11),
  };
}

// Whether Load is one side's weight of two (a dumbbell in each hand, a bar's plates). Left blank, a
// dumbbell's is.
function loadIsEachSide(activity) {
  if (!activity) return false;
  return activity.loadCountsAs ? /^each/i.test(activity.loadCountsAs) : /dumbbell/i.test(`${activity.group} ${activity.name}`);
}

async function initActivities(forceRefresh = false) {
  if (!activityListenersAttached) {
    activityListenersAttached = true;
    ['add-activity-btn', 'setting-add-activity-btn'].forEach((id) => {
      document.getElementById(id).addEventListener('click', () => openActivityForm(null));
    });
    // activity/<group>/ opens the group's cards, activity/<name>/ that activity's Edit,
    // …/duplicate/ its 📋. Setting's Activity has the last two, and no cards.
    registerRecordRoute('activity', (slug, sub) => (sub || window.healthSectionPage.section === 'setting' ? null : openGuideGroup(slug)));
    registerRecordRoute('activity', (slug, sub) => {
      const activity = allActivities.find((a) => activityRouteStep(a).slug === slug);
      if (!activity || (sub && sub !== 'duplicate')) return null;
      openActivityForm(activity, Boolean(sub));
      return activity.name;
    });
    initDesiredActivity();
    registerPageShow('activity', (panel) => { if (panel.id === 'setting-activity-panel') renderDesiredActivity(); });
    document.getElementById('activity-cancel-btn').addEventListener('click', closeActivityForm);
    document.getElementById('activity-log-btn').addEventListener('click', logActivityFromForm);
    onAsyncClick('activity-update-btn', updateActivityAndPropagate);
    onFormSubmit('activity-form', submitActivityForm);
    // Live, so a pasted path previews before Save.
    document.getElementById('activity-image').addEventListener('input', renderActivityImagePreview);
    // A path to nothing hides the preview rather than showing a broken image.
    document.getElementById('activity-image-preview').addEventListener('error', () => {
      document.getElementById('activity-image-preview').hidden = true;
    });
  }

  // Re-resolved on use, so a spreadsheet switch can't keep the old tab's id.
  activitiesSheetId = null;
  const resp = await getValues(ACTIVITIES_RANGE, VALUE_PARAMS);
  allActivities = (resp.values || []).map(activityFromSheetRow).filter((a) => a.name);
  activitiesByName = new Map(allActivities.map((a) => [a.name.toLowerCase(), a]));
  activitiesDataLoaded = true;

  renderActivityPlanTables();
  // A changed Walk row changes its MET. The first load draws it once the log is in too.
  if (dashboardDataLoaded) renderDesiredActivity();
  renderInstructionList();
}

// Case-insensitive, since note lines are typed by hand.
function activityByName(name) {
  return activitiesByName.get(String(name || '').toLowerCase()) ?? null;
}

// What the Physical Activity chart stacks by; 'Other' for a name the sheet lacks.
function activityCategory(name) {
  return activityByName(name)?.category || 'Other';
}

// The exercise's MET. health-math.js's activityMet() is the day's desired intensity.
function exerciseMet(name) {
  const met = activityByName(name)?.met;
  return Number.isFinite(met) ? met : EXERCISE_MET_FALLBACK;
}

function activityMuscleGroup(name) {
  return activityByName(name)?.muscleGroup || '';
}

// Every muscle group the sheet names, in sheet order, so a new one reports
// without a code change.
function activityMuscleGroups() {
  const groups = [];
  allActivities.forEach((a) => {
    if (a.muscleGroup && !groups.includes(a.muscleGroup)) groups.push(a.muscleGroup);
  });
  return groups;
}

// --- Activity Plan table ------------------------------------------------
//
// Each row's checkbox carries the quantity health-activity.js reads.

function groupInOrder(items, key) {
  const groups = new Map();
  items.forEach((item) => {
    if (!groups.has(item[key])) groups.set(item[key], []);
    groups.get(item[key]).push(item);
  });
  return groups;
}

// Copied onto the checkbox's dataset when present, in this order.
// Seated Row's "Rhomboids, Trapezius, Latissimus Dorsi" would widen the column;
// the full text stays in the title.
const ACTIVITY_MUSCLE_GROUP_DISPLAY_MAX = 16;

function truncateMuscleGroup(text) {
  return text.length > ACTIVITY_MUSCLE_GROUP_DISPLAY_MAX
    ? `${text.slice(0, ACTIVITY_MUSCLE_GROUP_DISPLAY_MAX)}…`
    : text;
}

// Muscle Group, Rest and Load show only when some row fills them, so no column
// renders permanently empty.
function activityPlanColumnVisibility(activities) {
  return {
    muscleGroup: activities.some((a) => a.muscleGroup),
    rest: activities.some((a) => a.rest),
    weight: activities.some((a) => a.weight),
  };
}

// The columns after Activity. `visibleKey` names an optional one's
// columnVisibility flag; Amount always shows.
const ACTIVITY_PLAN_META_COLUMNS = [
  { visibleKey: 'muscleGroup', label: 'Muscle Group', className: 'workout-muscle-group-cell',
    cell: (a) => makeCell(truncateMuscleGroup(a.muscleGroup), a.muscleGroup) },
  { visibleKey: 'weight', label: 'Load', cell: (a) => makeCell(a.weight) },
  { label: 'Amount', cell: (a) => makeCell(a.amount) },
  { visibleKey: 'rest', label: 'Rest', cell: (a) => makeCell(a.rest) },
];

// The route step for an activity's own form page. One named as a group makes way for it.
function activityRouteStep(activity) {
  const slug = routeSlug(activity.name);
  return { slug: guideGroupName(slug) === null ? slug : `${slug}-exercise`, label: activity.name };
}

// Opens an activity's Edit (or Duplicate) as a routed page.
function openActivityFormPage(activity, duplicate = false) {
  const extra = duplicate ? [{ slug: 'duplicate', label: 'Duplicate' }] : [];
  routeRecordEdit('activity', activityRouteStep(activity), ...extra);
  openActivityForm(activity, duplicate);
}

// One table for every activity, Category and Group first. The mobile rules find
// cells by class, not position.
function makeActivityTable(rows, columnVisibility) {
  const table = document.createElement('table');
  table.className = 'table-compact workout-table-strength';

  const metaColumns = ACTIVITY_PLAN_META_COLUMNS
    .filter((c) => !c.visibleKey || columnVisibility[c.visibleKey]);
  const headers = [
    { label: 'Category', className: 'workout-category-cell' },
    { label: 'Group' },
    { label: 'Activity' },
    ...metaColumns.map((c) => ({ label: c.label, className: c.className ? `workout-meta-cell ${c.className}` : 'workout-meta-cell' })),
    { label: '' },
  ];

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  headers.forEach(({ label, className }) => {
    const th = document.createElement('th');
    th.textContent = label;
    if (className) th.className = className;
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);

  const tbody = document.createElement('tbody');
  rows.forEach((activity, i) => {
    const tr = document.createElement('tr');
    // A line where the Group changes, as Breakdown does per Category.
    if (i > 0 && activity.group !== rows[i - 1].group) tr.classList.add('workout-group-start');

    const category = makeCell(activity.category);
    category.className = 'workout-category-cell';
    tr.append(category, makeCell(activity.group), makeCell(activity.name));

    tr.append(...metaColumns.map((c) => {
      const cell = c.cell(activity);
      if (c.className) cell.classList.add(c.className);
      cell.classList.add('workout-meta-cell');
      return cell;
    }));

    const actionsCell = document.createElement('td');
    actionsCell.className = 'workout-actions-cell';
    actionsCell.append(
      makeRowActionButton({ emoji: '✏️', title: 'Edit', onClick: () => openActivityFormPage(activity) }),
      makeRowActionButton({ emoji: '📋', title: 'Duplicate', onClick: () => openActivityFormPage(activity, true) }),
      makeRowActionButton({ emoji: '🗑️', title: 'Delete', onClick: () => deleteActivity(activity) }),
    );
    tr.appendChild(actionsCell);

    tbody.appendChild(tr);
  });

  table.append(thead, tbody);
  return table;
}

// Least-done Group (biggest rotation gap) first; untracked Groups last, in
// sheet order.
function sortActivitiesByRotation(activities) {
  const { from, to } = healthDateRange();
  const rotationRows = computeActivityRotationRows(from, to);
  const groupRank = new Map(rotationRows.map((r, i) => [r.name, i]));
  return [...activities].sort((a, b) => {
    const ra = groupRank.has(a.group) ? groupRank.get(a.group) : Infinity;
    const rb = groupRank.has(b.group) ? groupRank.get(b.group) : Infinity;
    return ra - rb;
  });
}

function noActivitiesHint() {
  const empty = document.createElement('p');
  empty.className = 'hint';
  empty.textContent = `No activities yet — click ➕ below, or add rows to the "${CONFIG.SHEETS.ACTIVITIES}" tab directly (Category, Group, Name, Unit, "Sets x Reps, Rest", Image, MET, Muscle Group, Weight, Weekly Desired, ${Object.values(ACTIVITY_ADDED_HEADERS).join(', ')}).`;
  return empty;
}

// --- Desired Activity -----------------------------------------------------
//
// Setting → Activity's first card: the activity part of today's plan, the same values as Plan's.
// MET is the Walk row's, so 💾 writes it there.

// Typed and not saved: a refresh leaves the boxes alone.
let desiredActivityEdited = false;
// Which of τ and AEE was typed last; the other follows it, as on Plan.
let desiredActivityKnown = 'min';

const desiredActivityBox = (id) => document.getElementById(`desired-activity-${id}`);
// AEE reads as −, energy leaving the body, and counts the same typed without it.
const desiredActivityNumber = (id) => {
  const typed = typedNumber(desiredActivityBox(id));
  return id === 'kcal' && typed !== null ? Math.abs(typed) : typed;
};

function renderDesiredActivity() {
  if (desiredActivityEdited) return;
  desiredActivityKnown = 'min';
  desiredActivityBox('min').value = roundPlaces(activityDesiredMin(), 1);
  desiredActivityBox('met').value = activityMet();
  desiredActivityBox('o2').value = metMlO2PerKgMin();
  desiredActivityBox('yield').textContent = ML_O2_PER_KCAL;
  syncDesiredActivityPair();
  // AEE is saved as its τ, so it is only changed with it.
  markSaved('desired-activity-card', { exempt: (field) => field === desiredActivityBox('kcal') && !fieldChanged('desired-activity-card', desiredActivityBox('min')) });
}

// τ and AEE from each other, at the MET and κ typed and the average body mass.
function syncDesiredActivityPair() {
  const bodyMassKg = planBodyMassKg(physiqueAsHealthEntries());
  const perMin = desiredActivityNumber('met') * (bodyMassKg ?? 0) * desiredActivityNumber('o2') / ML_O2_PER_KCAL;
  desiredActivityBox('kcal').readOnly = bodyMassKg === null;
  const [known, other, figure] = desiredActivityKnown === 'kcal'
    ? ['kcal', 'min', (kcal) => roundPlaces(kcal / perMin, 1)] : ['min', 'kcal', (minutes) => outText(Math.round(minutes * perMin))];
  const typed = desiredActivityNumber(known);
  desiredActivityBox(other).value = typed !== null && perMin > 0 ? figure(typed) : '';
}

async function saveDesiredActivity() {
  clearFieldError('desired-activity-status');
  try {
    const [minutes, met, o2] = ['min', 'met', 'o2'].map(desiredActivityNumber);
    if (minutes === null || minutes < 0 || minutes > 1440) throw new Error('τ must be from 0 to 1,440 minutes a day.');
    if (!(met > 0 && met <= 30)) throw new Error('MET must be above 0 and at most 30.');
    if (!(o2 >= 0.1 && o2 <= 10)) throw new Error('κ must be from 0.1 to 10.');
    if (offlineNow() || usingOfflineCopy()) throw new Error('This change needs a connection.');

    const values = {};
    if (minutes !== roundPlaces(activityDesiredMin(), 1)) values.ACTIVITY_DESIRED_MIN = minutes;
    if (o2 !== metMlO2PerKgMin()) values.KCAL_PER_MET_KG_MIN = o2;
    const metChanged = met !== activityMet();
    const walk = activityByName('Walk');
    if (metChanged && !walk) throw new Error('MET is the Walk activity\'s: add one named Walk to the table first.');
    // A burn pinned on Plan is the one typed here.
    const preview = { [ACTIVITY_MET_PREVIEW_KEY]: met };
    const kcal = desiredActivityNumber('kcal');
    if (pinnedActivityDesiredKcal() !== null && kcal !== null && (metChanged || Object.keys(values).length)) values[ACTIVITY_DESIRED_PIN_KEY] = kcal;
    const toSave = withMacroTargets(values, preview);

    if (metChanged) await updateValues(sheetRange(CONFIG.SHEETS.ACTIVITIES, `G${walk.row}`), [[met]], 'RAW');
    if (Object.keys(toSave).length) await saveSettingValues(toSave);
    desiredActivityEdited = false;
    if (metChanged) await initActivities(true);
    renderDesiredActivity();
    renderHealthCharts(physiqueAsHealthEntries());
    showToast('Saved');
  } catch (err) {
    showFieldError('desired-activity-status', err.message);
  }
}

function initDesiredActivity() {
  onAsyncClick('desired-activity-save-btn', saveDesiredActivity);
  document.getElementById('desired-activity-card').addEventListener('input', ({ target }) => {
    desiredActivityEdited = true;
    if (target === desiredActivityBox('kcal')) desiredActivityKnown = 'kcal';
    else if (target === desiredActivityBox('min')) desiredActivityKnown = 'min';
    syncDesiredActivityPair();
  });
}

// Setting → Activity: the whole plan in one table, in the sheet's order.
function renderActivityPlanTables() {
  const container = document.getElementById('activity-plan-tables');
  container.innerHTML = '';

  if (!allActivities.length) {
    container.appendChild(noActivitiesHint());
    return;
  }

  // Category, then Group.
  const rows = [...groupInOrder(allActivities, 'category').values()]
    .flatMap((categoryRows) => [...groupInOrder(categoryRows, 'group').values()].flat());

  const day = document.createElement('div');
  day.className = 'workout-day panel-section card';
  const heading = document.createElement('h3');
  heading.textContent = 'Plan';
  day.appendChild(heading);
  const wrap = document.createElement('div');
  wrap.className = 'table-responsive';
  wrap.appendChild(makeActivityTable(rows, activityPlanColumnVisibility(rows)));
  day.appendChild(wrap);
  container.appendChild(day);
}

// --- Add / Edit / Duplicate / Delete --------------------------------------
//
// Same shape as Nutrition's ingredient form (health-nutrition.js).

function openActivityForm(activity, duplicate = false) {
  editingActivityRow = (activity && !duplicate) ? activity.row : null;
  editingActivityEntry = (activity && !duplicate) ? activity : null;
  // Update needs a saved row to propagate from.
  document.getElementById('activity-update-btn').hidden = !editingActivityEntry;

  setActivityField('category', activity?.category);
  setActivityField('group', activity?.group);
  // Name is the join key, so a duplicate needs a different one.
  setActivityField('name', activity ? (duplicate ? `${activity.name} (copy)` : activity.name) : '');
  setActivityField('unit', activity?.unit || 'x');
  setActivityField('amount', activity?.amount);
  setActivityField('rest', activity?.rest);
  setActivityField('met', activity?.met);
  setActivityField('image', activity?.image);
  setActivityField('muscle-group', activity?.muscleGroup);
  setActivityField('weight', activity?.weight);
  setActivityField('load-counts-as', /^(each|total)/i.test(activity?.loadCountsAs ?? '') ? (loadIsEachSide(activity) ? 'Each side' : 'Total') : '');
  setActivityField('weekly-desired', activity?.weeklyDesired);
  setActivityField('unit-sec', Number.isFinite(activity?.unitSec) ? `${activity.unitSec} sec` : '');
  renderActivityImagePreview();

  renderActivityDatalist('activity-category-options', 'category');
  renderActivityDatalist('activity-group-options', 'group');
  renderActivityDatalist('activity-muscle-group-options', 'muscleGroup');

  markSaved('activity-form', duplicate ? { values: {} } : {});
  updateActivityLogButtonLabel();
  clearFieldError('activity-form-error');
  document.getElementById('activity-modal').hidden = false;
}

// Always 📝; the hover says whether today's workout already has lines.
function updateActivityLogButtonLabel() {
  const btn = document.getElementById('activity-log-btn');
  // Logging is the Activity page's; Setting only edits the plan.
  btn.hidden = window.healthSectionPage.section === 'setting';
  const hasToday = loggedWorkoutQuantities().size > 0;
  btn.textContent = '📝';
  btn.title = hasToday
    ? "Add this activity to today's workout"
    : "Log this activity as today's workout";
}

// The note-line quantity ("30x", "6000step") for a Unit and amount. No space before
// the unit, or the estimator won't parse it back.
function workoutNoteQuantityForForm(unit, amount) {
  const { sets, reps, hold, steps, minutes } = parseActivityAmount(amount, unit);
  if (steps !== undefined) return `${steps}step`;
  if (minutes !== undefined) return `${minutes}min`;
  if (hold !== undefined) return `${sets * hold}sec`;
  if (reps !== undefined) return `${sets * reps}x`;
  // Decimal sets/reps ("2.5 x 4") total up too.
  const totalReps = totalRepsFromSetsCell(amount);
  if (totalReps !== null) return `${totalReps}x`;
  return amount.trim().replace(REPS_SEPARATOR_PATTERN, 'x');
}

// An activity's line for today, at the Load it has now; the day keeps it when Load changes.
function plannedWorkoutLine({ unit, amount, name, weight }) {
  return workoutLineText(workoutNoteQuantityForForm(unit, amount), name, parseActivityLoad(weight));
}

// The form's Log button: logs what's typed as one line of today's workout,
// saved to the catalogue or not.
function logActivityFromForm() {
  const name = activityFieldValue('name');
  const amount = activityFieldValue('amount');
  if (!name || !amount) {
    showFieldError('activity-form-error', 'Enter a Name and Sets x Reps (or an amount) before logging.');
    return;
  }

  const weight = activityFieldValue('weight');
  if (isLoggedToday({ name, weight })) {
    showToast(`"${name}" is already in today's workout — edit that line from the Log page to change it.`);
    return;
  }

  const line = plannedWorkoutLine({ unit: activityFieldValue('unit'), amount, name, weight });
  // Set before the close, so this form hands its history entry to the day's.
  routeRecordEdit('log', todayPhysiqueRouteStep());
  closeActivityForm();
  applyWorkoutLines([line]);
}

function setActivityField(id, value) {
  document.getElementById(`activity-${id}`).value =
    (value === null || value === undefined) ? '' : String(value);
}

function activityFieldValue(id) {
  return document.getElementById(`activity-${id}`).value.trim();
}

// Previews the typed Image path under the field.
function renderActivityImagePreview() {
  const img = document.getElementById('activity-image-preview');
  const src = activityFieldValue('image');
  if (!src) {
    img.hidden = true;
    img.removeAttribute('src');
    return;
  }
  img.src = src;
  img.hidden = false;
}

// Values already in use for a free-text column, most-used first, so "Push"
// doesn't fragment into "push" and "Pusg".
function renderActivityDatalist(datalistId, key) {
  const counts = new Map();
  allActivities.forEach((a) => {
    if (a[key]) counts.set(a[key], (counts.get(a[key]) || 0) + 1);
  });

  const dl = document.getElementById(datalistId);
  dl.innerHTML = '';
  [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .forEach(([value]) => {
      const opt = document.createElement('option');
      opt.value = value;
      dl.appendChild(opt);
    });
}

function closeActivityForm() {
  document.getElementById('activity-modal').hidden = true;
  editingActivityRow = null;
  editingActivityEntry = null;
}

// An optional numeric field: its value (null when blank) and whether what's
// typed failed to parse.
function readActivityNumberField(id, raw = activityFieldValue(id)) {
  const value = raw ? evaluateNumberExpression(raw) : null;
  return { value, invalid: Boolean(raw) && value === null };
}

// Reads and validates the form for Save and Update alike. Shows the first
// problem and returns { ok: false }.
function readActivityFormFields() {
  const name = activityFieldValue('name');
  const category = activityFieldValue('category');
  const group = activityFieldValue('group');

  if (!name || !category || !group) {
    showFieldError('activity-form-error', 'Category, Group and Name are all required — Group is the sub-table this row renders into.');
    return { ok: false };
  }

  // Name is the join key, so a second row under it would be invisible.
  const clash = allActivities.find((a) => a.row !== editingActivityRow
    && a.name.toLowerCase() === name.toLowerCase());
  if (clash) {
    showFieldError('activity-form-error', `"${clash.name}" is already in the plan — Name is what every logged line matches on, so it has to be unique. Edit that row, or give this one a different name.`);
    return { ok: false };
  }

  const met = readActivityNumberField('met');
  if (met.invalid) {
    showFieldError('activity-form-error', 'MET must be a number (e.g. 5 or 3.8), or blank to use the default.');
    return { ok: false };
  }

  const weeklyDesired = readActivityNumberField('weekly-desired');
  if (weeklyDesired.invalid) {
    showFieldError('activity-form-error', 'Weekly Desired must be a number (e.g. 7), or blank to leave this Group out of Activity Rotation.');
    return { ok: false };
  }

  // "3", "3 sec" or "525/1000 sec".
  const unitSec = readActivityNumberField('unit-sec', activityFieldValue('unit-sec').replace(/\s*(?:s|secs?|seconds?)$/i, ''));
  if (unitSec.invalid || (unitSec.value !== null && unitSec.value <= 0)) {
    showFieldError('activity-form-error', 'Time per Unit must be the seconds one rep or step takes (e.g. 3 sec), or blank to use the pace on the Setting page.');
    return { ok: false };
  }

  // Column E holds both halves, split on its last comma, so join them the same way.
  const amountAndRest = [activityFieldValue('amount'), activityFieldValue('rest')].filter(Boolean).join(', ');

  const values = [
    category,
    group,
    name,
    activityFieldValue('unit'),
    amountAndRest,
    activityFieldValue('image'),
    met.value ?? '',
    activityFieldValue('muscle-group'),
    activityFieldValue('weight'),
    weeklyDesired.value ?? '',
    unitSec.value ?? '',
    activityFieldValue('load-counts-as'),
  ];

  return { ok: true, name, met: met.value, values };
}

// A sheet from before Time per Unit or Load Counts As: widened to hold them (Sheets rejects writes
// past the grid) and their headers written, once per spreadsheet.
let activityColumnsIn = null;
async function ensureActivityColumns() {
  const spreadsheetId = getActiveSpreadsheetId();
  if (activityColumnsIn === spreadsheetId) return;
  const metadata = await getSpreadsheetMetadata();
  const sheetId = findSheetId(metadata, CONFIG.SHEETS.ACTIVITIES);
  const { columnCount } = metadata.sheets.find((s) => s.properties.sheetId === sheetId).properties.gridProperties;
  if (columnCount < ACTIVITY_COLUMN_COUNT) {
    await batchUpdate([{ appendDimension: { sheetId, dimension: 'COLUMNS', length: ACTIVITY_COLUMN_COUNT - columnCount } }]);
  }
  for (const [cell, title] of Object.entries(ACTIVITY_ADDED_HEADERS)) {
    const header = sheetRange(CONFIG.SHEETS.ACTIVITIES, cell);
    if (!(await getValues(header, VALUE_PARAMS)).values?.[0]?.[0]) await updateValues(header, [[title]], 'RAW');
  }
  activityColumnsIn = spreadsheetId;
}

// Writes `values` over editingActivityRow, or appends a new row. RAW: nothing is a
// date or formula, so "3-4" or "-20 lbs" stays as typed.
async function saveActivityFormFields(values) {
  await ensureActivityColumns();
  if (editingActivityRow !== null) {
    await updateValues(sheetRange(CONFIG.SHEETS.ACTIVITIES, `A${editingActivityRow}:L${editingActivityRow}`), [values], 'RAW');
  } else {
    await appendValues(ACTIVITIES_RANGE, [values], 'RAW');
  }
}

async function submitActivityForm(event) {
  event.preventDefault();

  const fields = readActivityFormFields();
  if (!fields.ok) return;

  try {
    const editingRow = editingActivityRow;
    await saveActivityFormFields(fields.values);
    await initActivities(true);
    // A name saved from a day's Workout table now prices from the sheet, not its AI guess.
    forgetActivityGuess(fields.name);
    if (!document.getElementById('physique-modal').hidden) runPhysiqueWorkoutCalc(false);
    const name = fields.name;
    const saved = allActivities.find((a) => a.row === editingRow)
      || allActivities.filter((a) => a.name === name).at(-1);
    if (saved) {
      openActivityForm(saved);
      stayOnSavedForm('activity-modal', activityRouteStep(saved));
    }
    showFormSaved('activity-form-error');
  } catch (err) {
    showFieldError('activity-form-error', err.message);
  }
}

// --- Update: propagate an edited activity into Physique -------------------
//
// Calculate never re-checks an unchanged day, so a renamed, re-MET'd or re-timed exercise
// would leave past days wrong. Update renames every Workout line under the OLD
// name and reprices those days locally (no AI call).

// "1 line", "3 lines".
function pluralCount(count, noun) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

// A note line rebuilt under a new name, keeping its quantity and load; null if it doesn't parse.
function renamedWorkoutLine(line, newName) {
  const [parsed] = parseWorkoutNoteLines(line);
  if (!parsed) return null;
  return workoutLineText(workoutNoteQuantityForLine(parsed), newName, parsed.load);
}

async function updateActivityAndPropagate() {
  if (editingActivityRow === null || !editingActivityEntry) return;
  const oldName = editingActivityEntry.name;

  const fields = readActivityFormFields();
  if (!fields.ok) return;

  clearFieldError('activity-form-error');
  try {
    await saveActivityFormFields(fields.values);
  } catch (err) {
    showFieldError('activity-form-error', err.message);
    return;
  }

  // Catalogue first, so exerciseMet() reads the saved MET.
  await initActivities(true);
  await refreshPhysique();

  const newName = fields.name;
  // A day's own body mass, else the latest logged; null means rename only.
  const latestBodyMassKg = physiqueBodyMassKgFromLog();
  const candidates = allPhysiqueEntries.filter((p) => p.workout.trim());
  showToast(`Checking ${pluralCount(candidates.length, 'logged day')}…`);

  let linesRenamed = 0;
  const edits = candidates.map((p) => {
    let mentions = false;
    const newLines = p.workout.split('\n').map((raw) => {
      const line = raw.trim();
      const [parsed] = parseWorkoutNoteLines(line);
      if (!parsed || parsed.name.toLowerCase() !== oldName.toLowerCase()) return raw;
      mentions = true;
      const rebuilt = renamedWorkoutLine(line, newName);
      if (rebuilt === line) return raw;
      linesRenamed += 1;
      return rebuilt;
    });
    if (!mentions) return null;

    const newWorkoutText = newLines.join('\n');
    const textChanged = newWorkoutText !== p.workout;
    const bodyMassKg = p.bodyMass ?? latestBodyMassKg;

    // A MET-only edit with no body mass to price against changes nothing.
    if (!textChanged && bodyMassKg === null) return null;

    const day = physiqueDayCopy(p);
    if (bodyMassKg !== null) repriceWorkoutDay(day, newWorkoutText, bodyMassKg);
    // Rename only: a later Calculate reprices once a body mass exists.
    else day.workout = newWorkoutText;

    return { row: p.row, day, snapshot: physiqueDayCopy(p) };
  }).filter(Boolean);

  if (!edits.length) {
    closeActivityForm();
    showToast(`Saved "${newName}" — no logged day mentions "${oldName}" yet.`);
    return;
  }

  let done = 0;
  const succeeded = [];
  const results = await Promise.allSettled(edits.map(async (e) => {
    try {
      await writePhysiqueRow(e.row, e.day);
      succeeded.push({ row: e.row, values: e.snapshot });
    } finally {
      done += 1;
      showToast(`Updating ${done}/${edits.length} logged days…`);
    }
  }));

  closeActivityForm();
  await refreshPhysique(true);

  const renameNote = linesRenamed ? ` (${pluralCount(linesRenamed, 'line')} renamed)` : '';
  // Reported like bulk Calculate's, so a failed day isn't taken as repriced.
  const failed = results.filter((r) => r.status === 'rejected').length;
  const failedNote = failed ? `, ${failed} failed` : '';
  showUndoToast(
    `"${newName}" updated — ${pluralCount(succeeded.length, 'logged day')} repriced${renameNote}${failedNote}.`,
    () => restorePhysiqueSnapshots(succeeded),
  );
}

// Logged days keep their lines; they just fall to the default MET and 'Other'.
async function deleteActivity(activity) {
  await confirmAndDelete(
    `Delete "${activity.name}" from the Activity Plan? Days already logged against it keep their lines, but will be priced at the default MET if recalculated.`,
    async () => {
      if (activitiesSheetId === null) activitiesSheetId = await fetchActivitiesSheetId();
      await batchUpdate([sheetRowDeleteRequest(activitiesSheetId, activity.row)]);
      await initActivities(true);
    },
    "Couldn't delete activity",
  );
}

// "45 lbs · 3 x 10 · 90 sec rest": Load first, then amount and rest; a missing
// part drops out with its separator.
function instructionPrescription(activity) {
  const prescription = activity.amount
    ? (activity.rest ? `${activity.amount} · ${activity.rest} rest` : activity.amount)
    : '';
  return [activity.weight, prescription].filter(Boolean).join(' · ');
}

// --- The cards ------------------------------------------------------------
//
// The Activity page as cards: one tile per Group, and a group's exercises on a page of
// their own, …/activity/<group>/.
let guideGroupSlug = null; // the group shown last

const GUIDE_TICKED_SELECTOR = '#instruction-body .instruction-check:checked';
const NO_GROUP_NAME = 'Other';

// A Group's emoji (no emoji is a dumbbell, so that one is drawn), by a word in its name ("Leg", "Leg Day"); any other gets the page's own.
const GROUP_ICONS = { cardio: '🏊', pull: '🧲', push: '🫸', neat: '🚶', dumbbell: 'asset/image/dumbbell.svg', leg: '🦵', bodyweight: '🧗' };
function groupIcon(group) {
  const name = group.toLowerCase();
  return Object.entries(GROUP_ICONS).find(([word]) => name.includes(word))?.[1] ?? '💪';
}

// Group name -> its activities, the group most behind first; those without one last.
function guideGroups() {
  const groups = groupInOrder(sortActivitiesByRotation(allActivities), 'group');
  const without = groups.get('');
  if (!without) return groups;
  groups.delete('');
  return groups.set(NO_GROUP_NAME, [...(groups.get(NO_GROUP_NAME) ?? []), ...without]);
}

// The group an address names, or null.
function guideGroupName(slug) {
  return [...guideGroups().keys()].find((g) => routeSlug(g) === slug) ?? null;
}

// Opens a group's page; its name, or null when there is no such group.
function openGuideGroup(slug) {
  const name = guideGroupName(slug);
  if (name === null) return null;
  guideGroupSlug = slug;
  renderInstructionList();
  document.getElementById('activity-instruction-modal').hidden = false;
  return name;
}

// The figure, or an empty box of the same size when there's no image or it 404s.
function makeInstructionFigure(activity) {
  const blank = () => {
    const box = document.createElement('div');
    box.className = 'instruction-figure';
    return box;
  };
  if (!activity.image) return blank();
  const figure = document.createElement('img');
  figure.className = 'instruction-figure';
  figure.src = activity.image;
  figure.alt = `${activity.name}, movement guide`;
  figure.loading = 'lazy';
  figure.addEventListener('error', () => figure.replaceWith(blank()), { once: true });
  return figure;
}

// How an activity went over the last months: its heaviest Load each day, or for one without a Load
// its reps, steps or time, a week's days averaged. Null under two days to compare.
const ACTIVITY_TREND_DAYS = 90; // and today: 13 whole weeks
const ACTIVITY_TREND_STEADY = 0.05; // of steps, reps or time; a Load's every change counts
const KG_PER_LB = 0.45359237;
function activityTrend({ name, weight }) {
  const from = isoFromDate(daysAfter(new Date(), -ACTIVITY_TREND_DAYS));
  const today = isoFromDate(new Date());
  const days = allPhysiqueEntries
    .filter((p) => p.date >= from && p.date <= today && p.workout.toLowerCase().includes(name.toLowerCase()))
    .map((p) => ({ date: p.date, lines: parseWorkoutNoteLines(p.workout).filter((line) => line.name.toLowerCase() === name.toLowerCase()) }))
    .filter((day) => day.lines.length)
    .sort((a, b) => a.date.localeCompare(b.date));

  const hasLoad = Boolean(parseActivityLoad(weight)) || days.some((day) => day.lines.some((line) => line.load));
  let points;
  let unit;
  if (hasLoad) {
    // In the unit of the latest one.
    unit = days.flatMap((day) => day.lines).findLast((line) => line.load)?.load.unit;
    const inUnit = ({ value, unit: own }) => (own === unit ? value : own === 'lb' ? value * KG_PER_LB : value / KG_PER_LB);
    points = days.map(({ date, lines }) => ({ date, loads: lines.filter((line) => line.load).map((line) => inUnit(line.load)) }))
      .filter(({ loads }) => loads.length).map(({ date, loads }) => ({ date, value: Math.max(...loads) }));
  } else {
    const type = days.at(-1)?.lines[0].type;
    const amount = { reps: 'reps', steps: 'steps', duration: 'minutes', hold: 'seconds' }[type];
    unit = { reps: ' reps', steps: ' steps', duration: ' min', hold: ' sec' }[type];
    points = days.map(({ date, lines }) => ({ date, lines: lines.filter((line) => line.type === type) }))
      .filter(({ lines }) => lines.length).map(({ date, lines }) => ({ date, value: lines.reduce((sum, line) => sum + line[amount], 0) }));
    // One day against another says little of a daily walk.
    if (points.length > 1 && daysBetween(points[0].date, points.at(-1).date) >= 14) points = weeklyMeans(points);
  }
  if (points.length < 2) return null;

  const [first, last] = [points[0], points.at(-1)];
  const steady = !hasLoad && last.value !== first.value && Math.abs(last.value - first.value) < first.value * ACTIVITY_TREND_STEADY;
  const change = steady ? 0 : roundPlaces(last.value - first.value, 1);
  const span = trendSpan(daysBetween(first.date, last.date));
  const size = `${formatThousands(Math.abs(change), Number.isInteger(change) ? 0 : 1)}${unit}`;
  // Minus is help from the machine, so less of it is a gain.
  const isHelp = hasLoad && first.value < 0 && last.value < 0;
  const text = steady ? `about the same for ${span}`
    : !change ? (points.every((p) => p.value === last.value) ? `same for ${span}` : `same as ${span} ago`)
    : isHelp ? `${size} ${change > 0 ? 'less' : 'more'} help in ${span}` : `${change > 0 ? '+' : '-'}${size} in ${span}`;
  return { points, text, tone: change > 0 ? 'up' : change < 0 ? 'down' : 'same' };
}

// One point a week, counted back from the last: the mean of its days, on the latest of them.
function weeklyMeans(points) {
  const weeks = new Map();
  points.forEach((point) => {
    const week = Math.floor(daysBetween(point.date, points.at(-1).date) / 7);
    weeks.set(week, [...(weeks.get(week) ?? []), point]);
  });
  return [...weeks.values()].map((days) => ({ date: days.at(-1).date, value: Math.round(meanDailyValues(days.map((d) => d.value))) }));
}

// Days, then weeks, then months.
function trendSpan(days) {
  if (days < 14) return pluralCount(days, 'day');
  return days < 60 ? pluralCount(Math.round(days / 7), 'week') : pluralCount(Math.round(days / 30.4), 'month');
}

// The trend as a line across the card, its words below.
function makeActivityTrend({ points, text, tone }) {
  const box = document.createElement('div');
  box.className = `instruction-trend is-${tone}`;
  const values = points.map((p) => p.value);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const days = daysBetween(points[0].date, points.at(-1).date);
  const at = ({ date, value }) => `${roundPlaces((daysBetween(points[0].date, date) / days) * 100, 2)},${high === low ? 10 : roundPlaces(18 - ((value - low) / (high - low)) * 16, 2)}`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 20');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  line.setAttribute('points', points.map(at).join(' '));
  svg.append(line);
  const label = document.createElement('span');
  label.textContent = text;
  box.append(svg, label);
  return box;
}

// One activity's card: tick and ✏️ in the corners, name, prescription, figure.
function makeInstructionCard(activity, isLogged) {
  const li = document.createElement('li');
  li.className = 'card';
  // A card already in today's workout is tinted and can't be ticked.
  li.classList.toggle('instruction-logged', isLogged);
  const tick = document.createElement('input');
  tick.type = 'checkbox';
  tick.className = 'instruction-check';
  tick.dataset.name = activity.name;
  tick.disabled = isLogged;
  tick.title = isLogged ? "Already in today's workout" : 'Tick to log with 📝';
  tick.setAttribute('aria-label', `Log ${activity.name}`);
  tick.addEventListener('change', updateGuideLogButton);
  const edit = makeRowActionButton({ emoji: '✏️', title: 'Edit', onClick: (event) => {
    event.stopPropagation();
    openActivityFormPage(activity);
  } });
  edit.classList.add('instruction-edit');
  li.append(tick, edit);
  // The whole card toggles its tick: one tap per activity at the gym.
  li.addEventListener('click', (event) => {
    if (event.target === tick || tick.disabled) return;
    tick.checked = !tick.checked;
    updateGuideLogButton();
  });

  const figure = makeInstructionFigure(activity);
  const label = document.createElement('h3');
  label.textContent = activity.name;
  li.append(label);

  // Read mid-set, so it's in the text colour, not muted.
  const prescription = instructionPrescription(activity);
  if (prescription) {
    const meta = document.createElement('span');
    meta.className = 'instruction-activity-meta instruction-activity-prescription';
    meta.textContent = prescription;
    li.appendChild(meta);
  }

  const trend = activityTrend(activity);
  if (trend) li.append(makeActivityTrend(trend));

  li.appendChild(figure);
  return li;
}

function renderInstructionList() {
  const tiles = document.getElementById('instruction-groups');
  const body = document.getElementById('instruction-body');
  tiles.innerHTML = '';
  body.innerHTML = '';
  const groups = guideGroups();
  if (!groups.size) tiles.append(noActivitiesHint());

  groups.forEach((rows, group) => {
    const slug = routeSlug(group);
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'page-tile';
    const title = document.createElement('span');
    title.className = 'page-tile-title';
    title.textContent = group;
    tile.appendChild(title);
    addTileIcon(tile, groupIcon(group));
    tile.addEventListener('click', () => {
      routeRecordEdit('activity', { slug, label: group });
      openGuideGroup(slug);
    });
    tiles.appendChild(tile);
  });

  groups.forEach((rows, group) => {
    if (routeSlug(group) !== guideGroupSlug) return;

    const list = document.createElement('ul');
    list.className = 'instruction-activities';
    rows.forEach((activity) => list.appendChild(makeInstructionCard(activity, isLoggedToday(activity))));
    body.append(list);
  });
  updateGuideLogButton();
}

// A group page's 📝 is live once something is ticked.
function updateGuideLogButton() {
  const btn = document.getElementById('guide-log-btn');
  const ticked = document.querySelectorAll(GUIDE_TICKED_SELECTOR).length;
  btn.disabled = ticked === 0;
  btn.title = ticked ? `Log ${ticked} ticked to today's workout` : 'Tick activities to log them';
  placeMusicButton();
}

// Saves the ticked activities straight into today's workout; the page stays put. One
// alone was just begun, so its rest timer starts; several are a session already done.
async function logGuideTicks() {
  const btn = document.getElementById('guide-log-btn');
  const activities = [...document.querySelectorAll(GUIDE_TICKED_SELECTOR)]
    .map((box) => activityByName(box.dataset.name))
    .filter(Boolean);
  const lines = activities.map(plannedWorkoutLine);
  const unread = activities.filter((a) => a.weight && !parseActivityLoad(a.weight) && !/^0\b/.test(a.weight)).map((a) => a.weight);
  if (!lines.length) return;
  prepareRestBeep();
  try {
    await withButtonBusy(btn, () => quickLogWorkoutLines(lines, unread.length ? ` ⚠️ Load not read, so not kept: ${unread.join(', ')}.` : ''));
    if (activities.length === 1) startRestTimer(activities[0]);
  } catch (err) {
    showToast(`Not logged: ${err.message}`, true);
  } finally {
    renderInstructionList();
  }
}
