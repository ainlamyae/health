const SETTINGS_PANEL_RANGE = sheetRange(CONFIG.SHEETS.SETTINGS, 'A2:C');
// Notes | Key | Value | actions.
const SETTING_COLUMN_COUNT = 4;

let allSettingRows = [];
let settingsSheetId = null;
let settingsSheetMissing = false;
let editingSettingRow = null;
let settingPanelListenersAttached = false;

function settingRange(cells) {
  return sheetRange(CONFIG.SHEETS.SETTINGS, cells);
}

function missingSettingsTabMessage(purpose) {
  return `No "${CONFIG.SHEETS.SETTINGS}" tab found — add one with columns Key | Value | Notes to ${purpose}.`;
}

async function initSettingsPanel(forceRefresh = false) {
  const spreadsheet = await getSpreadsheetMetadata();
  const sheet = spreadsheet.sheets.find((s) => s.properties.title === CONFIG.SHEETS.SETTINGS);
  settingsSheetId = sheet ? sheet.properties.sheetId : null;
  settingsSheetMissing = settingsSheetId === null;
  // Before the first render, so a /settings/<tab>/ load draws that tab at once.
  initSettingTabs();

  document.getElementById('add-setting-btn').disabled = settingsSheetMissing;

  if (settingsSheetMissing) {
    const tbody = document.getElementById('settings-body');
    tbody.innerHTML = '';
    tbody.appendChild(renderEmptyRow(SETTING_COLUMN_COUNT, missingSettingsTabMessage('use this panel')));
  } else {
    await refreshSettingsList(forceRefresh);
    if (!usingOfflineCopy()) {
      await removeRetiredSettings();
      await writeMissingSettingGroups();
      await fillBlankSettingNotes();
    }
  }

  if (!settingPanelListenersAttached) {
    settingPanelListenersAttached = true;
    document.getElementById('add-setting-btn').addEventListener('click', () => openSettingForm());
    document.getElementById('setting-cancel-btn').addEventListener('click', closeSettingForm);
    initProfileForm();
    onFormSubmit('setting-form', submitSettingForm);
    // <section>/settings/<key in lowercase>/ opens that setting's Edit.
    registerRecordRoute('settings', (slug, sub) => {
      const setting = allSettingRows.find((s) => settingRouteSlug(s) === slug);
      if (!setting || sub) return null;
      openSettingForm(setting);
      return setting.key;
    });
  }
}

// Slugs match the #settings-tabs buttons; a key is in the first tab that claims it.
// Profile is what only the user can tell, DRI what that page saves. Tune takes every
// key no other tab claims.
const SETTING_TABS = [
  { slug: 'all' },
  { slug: 'profile', pattern: /^(BIRTH_DATE|SEX|HEIGHT_CM|NECK_CM|WAIST_CM|HIP_CM|BODY_MASS_HEALTHY_KG|NUTRIENT_(DIET|LIFE_STAGE|MENSTRUATION|SMOKING))$/i },
  { slug: 'ai', pattern: /^AI_|(API_KEY|_TOKEN|_SECRET|_MODELS)$/i },
  { slug: 'tune' },
  { slug: 'dri', pattern: /^(DAILY_SUPPLEMENTS$|(DRI|PROTEIN|FIBER|FAT|CARB)_)/i },
  { slug: 'responses', pattern: /^INSIGHT_/i },
];

// Only what Health itself reads is listed: the keys described in SETTING_DEFAULT_NOTES and
// the JSON rows of setting-groups.js. Any other row, such as
// another app's in a shared sheet, is left alone in the sheet.
function isHealthSettingKey(key) {
  return Object.hasOwn(SETTING_DEFAULT_NOTES, key) || Object.hasOwn(SETTING_GROUPS, key);
}

let activeSettingTab = SETTING_TABS[0].slug;
let settingTabsAttached = false;

function settingTabIncludes(slug, key) {
  if (slug === 'all') return true;
  const claimed = SETTING_TABS.find((t) => t.pattern && t.pattern.test(key.trim()));
  return slug === (claimed ? claimed.slug : 'tune');
}

// Current tab is .btn-primary. All has no address of its own, so no data-route.
function renderSettingTabs() {
  document.querySelectorAll('#settings-tabs button').forEach((btn) => {
    const active = (btn.dataset.route ?? 'all') === activeSettingTab;
    btn.classList.toggle('btn-primary', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function showSettingTab(slug) {
  activeSettingTab = slug;
  renderSettingsList();
}

// Each tab is at /setting/<tab>/, All at the bare address.
function initSettingTabs() {
  if (settingTabsAttached) return;
  settingTabsAttached = true;
  const panel = document.getElementById('settings-tabs').closest('.panel');
  const view = currentRouteView(panel);
  if (view) activeSettingTab = view.dataset.route;
  document.querySelectorAll('#settings-tabs [data-route]').forEach((btn) => {
    btn.addEventListener('click', () => showSettingTab(btn.dataset.route));
  });
  document.getElementById('settings-tab-all').addEventListener('click', () => { if (activeSettingTab !== 'all') navigateSectionPage(panel); });
  registerViewReset(panel, () => showSettingTab('all'));
}

// The key in lowercase, underscores kept (BODY_MASS_HEALTHY_KG -> body_mass_healthy_kg).
function settingRouteSlug(setting) {
  return setting.key.trim().toLowerCase();
}

async function refreshSettingsList(forceRefresh = false) {
  const resp = await getValues(SETTINGS_PANEL_RANGE, VALUE_PARAMS);
  const values = resp.values || [];

  allSettingRows = values.map((row, i) => ({
    row: i + 2,
    // cellText: a stored 0 must read "0", not blank.
    key: cellText(row[0]),
    value: cellText(row[1]),
    notes: cellText(row[2]),
  }));

  renderSettingsList();
}

// A Value cell can hold a whole saved AI report; the table shows a stub, the full
// text is in the title and the edit form.
const SETTING_VALUE_DISPLAY_MAX = 32;

function truncateSettingValue(value) {
  return value.length > SETTING_VALUE_DISPLAY_MAX
    ? `${value.slice(0, SETTING_VALUE_DISPLAY_MAX)}…`
    : value;
}

// Credential keys, masked until revealed.
const SECRET_SETTING_KEY_PATTERN = /(API_KEY|_TOKEN|_SECRET)$/i;

function isSecretSettingKey(key) {
  return SECRET_SETTING_KEY_PATTERN.test(key);
}

// Secret keys revealed this session; in memory only.
const revealedSettingKeys = new Set();

// Not makeRowActionButton: reveal never writes the sheet, so it skips the sign-in gate.
function makeSecretRevealButton(key, revealed) {
  const btn = document.createElement('button');
  btn.className = 'btn';
  btn.textContent = revealed ? '🙈' : '👁️';
  btn.title = revealed ? 'Hide value' : 'Reveal value';
  btn.setAttribute('aria-label', btn.title);
  btn.addEventListener('click', () => {
    if (revealed) revealedSettingKeys.delete(key); else revealedSettingKeys.add(key);
    renderSettingsList();
  });
  return btn;
}

function renderSettingsList() {
  renderSettingTabs();
  renderSettingForms();
  const tbody = document.getElementById('settings-body');
  tbody.innerHTML = '';

  // Alphabetical by key, not the sheet's row order, so a key is found where you'd look.
  const rows = allSettingRows
    .filter((setting) => isHealthSettingKey(setting.key.trim()) && settingTabIncludes(activeSettingTab, setting.key))
    .sort((a, b) => a.key.localeCompare(b.key));
  if (rows.length === 0) {
    tbody.appendChild(renderEmptyRow(SETTING_COLUMN_COUNT, allSettingRows.length ? 'No settings in this tab.' : 'No settings yet — add your first one above.'));
  }

  rows.forEach((setting) => {
    const tr = document.createElement('tr');

    const isSecret = isSecretSettingKey(setting.key);
    const revealed = revealedSettingKeys.has(setting.key);

    const actionsCell = document.createElement('td');
    if (isSecret) actionsCell.appendChild(makeSecretRevealButton(setting.key, revealed));
    actionsCell.append(
      makeRowActionButton({ emoji: '✏️', title: 'Edit', onClick: () => {
        routeRecordEdit('settings', { slug: settingRouteSlug(setting), label: setting.key });
        openSettingForm(setting);
      } }),
      makeRowActionButton({ emoji: '🗑️', title: 'Delete', onClick: () => deleteSetting(setting.row) }),
    );

    // A key's value stays masked until revealed, with no hover-reveal.
    const shouldMask = isSecret && !revealed;
    const shown = truncateSettingValue(shouldMask ? maskText(setting.value) : setting.value);
    const fullTitle = (!shouldMask && shown !== setting.value) ? setting.value : undefined;

    const note = truncateSettingValue(setting.notes);
    tr.append(makeCell(note, note !== setting.notes ? setting.notes : undefined), makeCell(setting.key), makeCell(shown, fullTitle), actionsCell);
    tbody.appendChild(tr);
  });
}

// --- Profile ------------------------------------------------------------------
//
// The Profile tab's boxes, laid out as Tune's and DRI's. The other tabs keep the table,
// and All lists these keys too.

const PROFILE_NUMBERS = [
  { key: 'HEIGHT_CM', id: 'profile-height', label: 'height', unit: 'cm', min: 50, max: 250 },
  { key: 'NECK_CM', id: 'profile-neck', label: 'neck', unit: 'cm', min: 15, max: 100 },
  { key: 'WAIST_CM', id: 'profile-waist', label: 'waist', unit: 'cm', min: 30, max: 300 },
  { key: 'HIP_CM', id: 'profile-hip', label: 'hip', unit: 'cm', min: 30, max: 300 },
  { key: 'BODY_MASS_HEALTHY_KG', id: 'profile-healthy', label: 'healthy body mass', unit: 'kg', min: 10, max: 300 },
];

// A default stands in for a missing row; sex and birth date are never guessed.
const PROFILE_CHOICES = [
  { key: 'SEX', id: 'profile-sex', fallback: '' },
  { key: 'NUTRIENT_LIFE_STAGE', id: 'profile-life-stage', fallback: 'none' },
  { key: 'NUTRIENT_MENSTRUATION', id: 'profile-menstruation', fallback: 'auto' },
  { key: 'NUTRIENT_DIET', id: 'profile-diet', fallback: 'mixed' },
  { key: 'NUTRIENT_SMOKING', id: 'profile-smoking', fallback: 'no' },
];

// What DRI's saved daily amounts are worked out from.
const PROFILE_DRI_KEYS = ['SEX', 'BIRTH_DATE', 'HEIGHT_CM', ...PROFILE_CHOICES.map((choice) => choice.key)];

// The tabs with something typed and not saved: a refresh leaves their boxes alone.
const editedSettingForms = new Set();

function savedSettingValue(key) {
  return allSettingRows.find((setting) => setting.key.trim() === key)?.value.trim() ?? null;
}

// The saved birth date as the date box takes it (YYYY-MM-DD); '' when unset or unreadable.
function savedBirthDateIso() {
  const saved = savedSettingValue('BIRTH_DATE') || '';
  if (!saved || /^\d{4}-\d{2}-\d{2}$/.test(saved)) return saved;
  const date = new Date(saved);
  return Number.isNaN(date.getTime()) ? '' : isoFromDate(date);
}

function fillProfileForm() {
  editedSettingForms.delete('profile');
  PROFILE_NUMBERS.forEach(({ key, id }) => { document.getElementById(id).value = savedSettingValue(key) ?? ''; });
  PROFILE_CHOICES.forEach(({ key, id, fallback }) => setReferenceChoice(id, (savedSettingValue(key) ?? fallback).toLowerCase(), fallback));
  const birthDate = document.getElementById('profile-birth-date');
  birthDate.max = isoFromDate(new Date());
  birthDate.value = savedBirthDateIso();
  showProfileQuestions();
}

// Pregnancy and periods, only for whom they can change the amounts, as on DRI.
function showProfileQuestions() {
  const female = document.getElementById('profile-sex').value === 'female';
  const age = ageFromBirthDate(document.getElementById('profile-birth-date').value);
  document.getElementById('profile-life-stage-row').hidden = !female || (age !== null && age < 9);
  document.getElementById('profile-menstruation-row').hidden = !female || document.getElementById('profile-life-stage').value !== 'none' || !(age >= 19);
}

// Profile, AI & Keys, Tune and DRI show their boxes, 💾 and ♻️; the others the table and ➕.
function renderSettingForms() {
  const tab = settingsSheetMissing ? 'all' : activeSettingTab;
  const show = (id, shown) => { document.getElementById(id).hidden = !shown; };
  show('profile-form', tab === 'profile');
  show('setting-ai', tab === 'ai');
  show('setting-tune', tab === 'tune');
  show('setting-dri', tab === 'dri');
  ['profile-save-btn', 'profile-reset-btn'].forEach((id) => show(id, Object.hasOwn(SETTING_FORMS, tab)));
  const onTable = !Object.hasOwn(SETTING_FORMS, tab);
  document.getElementById('settings-table').parentElement.hidden = !onTable;
  show('add-setting-btn', onTable);
  clearFieldError('profile-status');
  Object.entries(SETTING_FORMS).filter(([slug]) => !editedSettingForms.has(slug)).forEach(([, form]) => form.fill());
}

// The boxes that differ from the sheet, as { values }, or { error }.
function readProfileForm() {
  const values = {};
  const birthDate = document.getElementById('profile-birth-date');
  if (birthDate.validity.badInput) return { error: 'Enter your whole birth date.' };
  if (birthDate.value) {
    const age = ageFromBirthDate(birthDate.value);
    if (age < 0 || age > 120) return { error: 'Check your birth date.' };
  }
  if (birthDate.value !== savedBirthDateIso()) values.BIRTH_DATE = birthDate.value;
  for (const { key, id, label, unit, min, max } of PROFILE_NUMBERS) {
    const typed = document.getElementById(id).value.trim();
    if (typed !== (savedSettingValue(key) ?? '')) {
      if (typed && !(Number(typed) >= min && Number(typed) <= max)) return { error: `Enter your ${label} in ${unit}, ${min} to ${max}, or leave it blank.` };
      values[key] = typed ? Number(typed) : '';
    }
  }
  PROFILE_CHOICES.forEach(({ key, id }) => {
    const { value } = document.getElementById(id);
    const row = document.getElementById(`${id}-row`);
    if (value && !row?.hidden && value !== savedSettingValue(key)) values[key] = value;
  });
  return { values };
}

async function saveProfile() {
  const { values, error } = readProfileForm();
  if (error) {
    showFieldError('profile-status', error);
    return;
  }
  clearFieldError('profile-status');
  try {
    // A default written for the first time changes no amount.
    const changesDri = Object.keys(values).some((key) => PROFILE_DRI_KEYS.includes(key)
      && String(values[key]) !== (savedSettingValue(key) ?? PROFILE_CHOICES.find((choice) => choice.key === key)?.fallback ?? ''));
    if (Object.keys(values).length) {
      await saveSettingValues(values);
      renderHealthCharts(physiqueAsHealthEntries());
    }
    fillProfileForm();
    showToast(changesDri && getSettingString(DESIRED_LIST_KEY, null)
      ? 'Saved — open DRI and press 💾 to update your daily amounts' : 'Saved');
  } catch (err) {
    showFieldError('profile-status', err.message);
  }
}

function initProfileForm() {
  const form = document.getElementById('profile-form');
  ['input', 'change'].forEach((type) => form.addEventListener(type, () => {
    editedSettingForms.add('profile');
    showProfileQuestions();
  }));
  ['tune', 'dri', 'ai'].forEach((slug) => document.getElementById(`setting-${slug}`).addEventListener('input', () => editedSettingForms.add(slug)));
  nutrientAdder.setup();
  supplementAdder.setup();
  document.getElementById('profile-reset-btn').addEventListener('click', () => {
    clearFieldError('profile-status');
    SETTING_FORMS[activeSettingTab].fill();
  });
  onAsyncClick('profile-save-btn', () => SETTING_FORMS[activeSettingTab].save());
}

// --- Tune and DRI -------------------------------------------------------------
//
// The saved values in boxes. Nothing is worked out here.

// Every setting by key, from the rows on hand.
function savedSettings() {
  return expandSettingGroups(parseSettings(allSettingRows.map(({ key, value }) => [key, value])));
}

// A line as on Tune: symbol, name, value, unit (text or elements).
function settingFormRow({ sym = '', name, unit = '', title }, control) {
  const row = document.createElement(control.matches('input, select') ? 'label' : 'div');
  row.className = 'formula-row';
  if (title) row.title = title;
  const span = (className, text) => Object.assign(document.createElement('span'), { className, textContent: text });
  row.append(span('formula-sym', sym), span('formula-name', name), control, span('formula-unit', ''));
  row.lastChild.append(...[unit].flat());
  return row;
}

function settingFormSection(label, content) {
  return [Object.assign(document.createElement('h4'), { textContent: label }), content];
}

function settingFormRows(rows) {
  const box = document.createElement('div');
  box.className = 'formula-inputs';
  box.append(...rows);
  return box;
}

// `dataset.saved` is what the box opened with, so only what was changed is written.
function settingFormInput(value, { choices, fallback }) {
  const input = document.createElement(choices ? 'select' : 'input');
  if (choices) {
    input.append(...Object.entries(choices).map(([choice, label]) => new Option(label, choice)));
    input.value = Object.hasOwn(choices, value) ? value : fallback();
  } else {
    Object.assign(input, { type: 'text', inputMode: 'decimal', value: isBlankSetting(value) ? '' : String(value) });
    if (fallback) input.placeholder = fallback();
  }
  input.dataset.saved = input.value;
  return input;
}

function fillTuneSettings() {
  editedSettingForms.delete('tune');
  const saved = savedSettings();
  document.getElementById('setting-tune').replaceChildren(...[TUNE_GOAL_KEY, TUNE_PARAMETERS_KEY]
    .flatMap((groupKey) => settingFormSection(SETTING_GROUPS[groupKey].label, settingGroupRows(groupKey, saved))));
}

function settingGroupRows(groupKey, saved) {
  return settingFormRows(SETTING_GROUPS[groupKey].fields.map((field) => {
    const input = settingFormInput(saved[field.key], field);
    input.dataset.key = field.key;
    return settingFormRow(field, input);
  }));
}

const changedSettingBoxes = (selector) => [...document.querySelectorAll(selector)].filter((box) => box.value.trim() !== box.dataset.saved);

// The changed boxes of settings kept by key, as { values }, or { error }.
function readSettingBoxes(selector) {
  const values = {};
  for (const box of changedSettingBoxes(selector)) {
    const typed = box.value.trim();
    const { key } = box.dataset;
    const { name = box.getAttribute('aria-label'), unit = '', min = 0, max = 10000, choices } = SETTING_GROUPS[SETTING_GROUP_OF_KEY[key]].fields.find((field) => field.key === key);
    if (!choices && typed && !(Number(typed) >= min && Number(typed) <= max)) return { error: `${name}: enter a number from ${min} to ${max}${unit ? ` ${unit}` : ''}, or leave it blank.` };
    values[key] = choices || !typed ? typed : Number(typed);
  }
  return { values };
}

// Writes what a tab's boxes gave and fills them again. `changesDri`: the keys DRI's saved
// amounts are worked out from.
async function saveSettingBoxes({ values, error }, fill, changesDri) {
  if (error) {
    showFieldError('profile-status', error);
    return;
  }
  clearFieldError('profile-status');
  try {
    if (Object.keys(values).length) {
      await saveSettingValues(values);
      renderHealthCharts(physiqueAsHealthEntries());
    }
    fill();
    showToast(Object.keys(values).some(changesDri) && getSettingString(DESIRED_LIST_KEY, null)
      ? 'Saved — open DRI and press 💾 to update your daily amounts' : 'Saved');
  } catch (err) {
    showFieldError('profile-status', err.message);
  }
}

// The boxes that were changed, as { values }, or { error }.
function readTuneSettings() {
  const saved = savedSettings();
  const { values, error } = readSettingBoxes('#setting-tune [data-key]');
  if (error) return { error };
  const next = { ...saved, ...values };
  const isSet = (key) => !isBlankSetting(next[key]);
  if (isSet('WEEKLY_FAT_LOSS_PCT') && isSet('CALORIE_DESIRED_FIXED_KCAL')) return { error: 'Pin the weekly fat loss or the daily intake, not both: clear one.' };
  if (next.TUNE_SOLVE_FOR === 'FIXED_PCT' && !isSet('WEEKLY_FAT_LOSS_PCT')) return { error: 'Solving for weekly fat loss % needs a pinned weekly fat loss.' };
  if ((next.BODY_MASS_GOAL_MODE || 'fat-loss') === 'fat-loss' && isSet('WEEKLY_FAT_LOSS_KG') && !(Number(next.WEEKLY_FAT_LOSS_KG) > 0)) return { error: 'Fat loss needs a weekly fat loss above 0: pick lean gain for a surplus.' };
  return { values };
}

// What the four macronutrient bands don't follow.
const TUNE_KEYS_OUTSIDE_DRI = /^(TUNE_SOLVE_FOR|WORKOUT_.*|TEF_(PROTEIN|CARB|FAT)_PERCENT|GLYCOGEN_SWING_KG|INTAKE_TOLERANCE_KCAL)$/;

async function saveTuneSettings() {
  await saveSettingBoxes(readTuneSettings(), fillTuneSettings, (key) => !TUNE_KEYS_OUTSIDE_DRI.test(key));
}

// --- DRI ----------------------------------------------------------------------

// A saved amount's box in the tables below; `data` says what it is.
function driAmountCell(value, label, data) {
  const td = document.createElement('td');
  const input = settingFormInput(value, {});
  Object.assign(input.dataset, data);
  input.setAttribute('aria-label', label);
  td.appendChild(input);
  return td;
}

// 🗑️ only for a nutrient DRI doesn't work out: its next save would bring the others back.
function driTableRow({ name, label, min, max, unit, removable }) {
  const row = document.createElement('tr');
  const actions = makeCell('');
  if (removable) actions.appendChild(makeRowActionButton({ emoji: '🗑️', title: `Delete ${label}`, onClick: () => deleteDriEntry(row, DESIRED_LIST_KEY, name) }));
  row.append(hoverNameCell(label, REFERENCE_NUTRIENT_NOTES[name] ?? []), min, max, makeCell(unit), actions);
  return row;
}

// A nutrient to stay under has no minimum: its amount is the maximum.
function driNutrientLine(name, label, { amount, max, unit, kind, maxFrom }) {
  const cell = (end, text) => driAmountCell(end === 'max' ? max : amount, `${label}, ${text}, ${unit}`, { nutrient: name, end, unit, kind });
  return {
    name, label, unit: maxFrom ? `${unit}, max ${DESIRED_MAX_FROM_LABELS[maxFrom]}` : unit,
    removable: !REFERENCE_NUTRIENTS.some((section) => section.rows.some((row) => row.name === name)),
    ...(kind === 'ceiling' ? { min: makeCell(''), max: cell('amount', 'maximum') } : { min: cell('amount', 'minimum'), max: cell('max', 'maximum') }),
  };
}

// Nutrient | Min | Max | Unit | 🗑️, a heading row per group when there is one.
function driSettingsTable(groups) {
  const table = document.createElement('table');
  table.className = 'table-compact';
  const head = table.createTHead().insertRow();
  ['Nutrient', 'Min', 'Max', '', ''].forEach((text) => head.appendChild(Object.assign(document.createElement('th'), { textContent: text })));
  const body = table.createTBody();
  groups.forEach(({ group, rows }) => {
    if (group) {
      const cell = makeCell(group);
      cell.colSpan = 5;
      const heading = body.insertRow();
      heading.className = 'reference-group-row';
      heading.appendChild(cell);
    }
    body.append(...rows.map(driTableRow));
  });
  const wrap = document.createElement('div');
  wrap.className = 'table-responsive';
  wrap.appendChild(table);
  return wrap;
}

function fillDriSettings() {
  editedSettingForms.delete('dri');
  const saved = savedSettings();
  const list = parseJsonObject(saved[DESIRED_LIST_KEY]) ?? {};
  const macroRows = MACRO_BANDS.map(({ nutrient, label, prefix }) => {
    const [min, max] = [['MIN', 'minimum'], ['MAX', 'maximum']].map(([end, text]) => {
      const key = `${prefix}_DESIRED_G_${end}`;
      return driAmountCell(saved[key], `${label}, ${text}, g`, { key });
    });
    return { name: nutrient, label, min, max, unit: 'g' };
  });

  // DRI's groups and names; a nutrient DRI doesn't work out comes last.
  const groups = REFERENCE_NUTRIENTS
    .map(({ group, rows }) => ({ group, rows: rows.filter(({ name }) => list[name]).map(({ name, label }) => driNutrientLine(name, label, list[name])) }))
    .sort((a, b) => REFERENCE_GROUP_ORDER.indexOf(a.group) - REFERENCE_GROUP_ORDER.indexOf(b.group));
  const grouped = [...REFERENCE_NUTRIENTS.flatMap((section) => section.rows.map((row) => row.name)), ...MACRO_BANDS.map((band) => band.nutrient)];
  groups.push({ group: 'Other', rows: Object.keys(list).filter((name) => !grouped.includes(name)).map((name) => driNutrientLine(name, name, list[name])) });
  const micronutrients = driSettingsTable(groups.filter(({ rows }) => rows.length));
  micronutrients.id = 'setting-micronutrients';

  const supplements = settingFormRows(Object.entries(parseJsonObject(saved[DAILY_SUPPLEMENTS_KEY]) ?? {})
    .map(([name, { unit, amount }]) => supplementRow(name, unit, amount)));
  supplements.id = 'setting-supplements';

  document.getElementById('setting-dri-boxes').replaceChildren(
    ...settingFormSection('Parameters', settingGroupRows(DRI_PARAMETERS_KEY, saved)),
    ...settingFormSection('Macronutrients', driSettingsTable([{ rows: macroRows }])),
    ...settingFormSection('Micronutrients', micronutrients),
  );
  document.getElementById('setting-supplement-boxes').replaceChildren(...settingFormSection('Supplements', supplements));
  nutrientAdder.clear();
  supplementAdder.clear();
}

// The boxes that were changed, as { values }, or { error }.
function readDriSettings() {
  const saved = savedSettings();
  const { values, error } = readSettingBoxes('#setting-dri-boxes [data-key]');
  if (error) return { error };
  // Nothing saved by DRI yet: a first nutrient joins the app's own list, not replaces it.
  const list = parseJsonObject(saved[DESIRED_LIST_KEY]) ?? structuredClone(nutrientDailyDesired());
  const supplements = parseJsonObject(saved[DAILY_SUPPLEMENTS_KEY]) ?? {};
  const changed = changedSettingBoxes('#setting-dri :is([data-nutrient], [data-supplement])');
  const invalid = changed.find((box) => (box.value.trim() ? !(Number(box.value) >= 0) : box.dataset.end === 'amount'));
  if (invalid) return { error: `${invalid.getAttribute('aria-label') ?? nutrientLabel(invalid.dataset.supplement)}: enter a number, 0 or more.` };

  changed.forEach((box) => {
    const { nutrient, end, supplement, unit, kind } = box.dataset;
    const typed = box.value.trim();
    if (supplement) {
      if (typed) supplements[supplement] = { unit, ...supplements[supplement], amount: Number(typed) };
      else delete supplements[supplement];
      values[DAILY_SUPPLEMENTS_KEY] = Object.keys(supplements).length ? JSON.stringify(supplements) : '';
      return;
    }
    // Marked as typed, as on DRI, so its next 💾 keeps it.
    const { [end]: old, custom = [], ...entry } = list[nutrient] ?? { unit, kind };
    const typedEnds = custom.filter((each) => each !== end).concat(typed ? end : []);
    list[nutrient] = { ...entry, ...(typed ? { [end]: Number(typed) } : {}), ...(typedEnds.length ? { custom: typedEnds } : {}) };
    values[DESIRED_LIST_KEY] = '';
  });

  // A macronutrient is in the list too.
  const next = { ...saved, ...values };
  const macros = MACRO_BANDS.map((band) => ({ ...band, entry: macroDesiredEntry(band, next) })).filter(({ entry }) => entry);
  macros.filter(({ prefix }) => ['MIN', 'MAX'].some((end) => `${prefix}_DESIRED_G_${end}` in values)).forEach(({ nutrient, entry }) => {
    if (!parseJsonObject(saved[DESIRED_LIST_KEY]) && !(DESIRED_LIST_KEY in values)) return;
    list[nutrient] = { ...entry, ...(list[nutrient]?.kind ? { kind: list[nutrient].kind } : {}) };
    values[DESIRED_LIST_KEY] = '';
  });
  const crossed = [...macros.map(({ nutrient, entry }) => [nutrient, entry]), ...Object.entries(list)]
    .find(([, { amount, max, kind, maxFrom }]) => kind !== 'ceiling' && !maxFrom && max !== undefined && amount > max);
  if (crossed) return { error: `${nutrientLabel(crossed[0])}: the minimum (${crossed[1].amount}) is above the maximum (${crossed[1].max}).` };
  if (DESIRED_LIST_KEY in values) values[DESIRED_LIST_KEY] = JSON.stringify(list);
  return { values };
}

async function saveDriSettings() {
  if (!nutrientAdder.submit() || !supplementAdder.submit()) return;
  await saveSettingBoxes(readDriSettings(), fillDriSettings, (key) => SETTING_GROUP_OF_KEY[key] === DRI_PARAMETERS_KEY);
}

// --- Supplements and new nutrients --------------------------------------------

// Every nutrient the app knows, as { name, label, unit }: DRI's by the names shown there,
// then the saved lists' and the foods' own.
function nutrientChoices() {
  const choices = new Map();
  const offer = (name, label, unit) => {
    if (!choices.has(name) && NUTRIENT_UNITS.includes(standardUnit(unit))) choices.set(name, { name, label, unit: standardUnit(unit) });
  };
  REFERENCE_NUTRIENTS.forEach((section) => section.rows.forEach(({ name, label, unit }) => offer(name, label, unit)));
  MACRO_BANDS.forEach(({ nutrient, label }) => offer(nutrient, label, 'g'));
  [nutrientDailyDesired(), dailySupplements(), ...allNutritionEntries.map((entry) => parseMicronutrients(entry.micronutrients) ?? {})]
    .forEach((list) => Object.entries(list).forEach(([name, entry]) => offer(name, name, entry?.unit)));
  return [...choices.values()];
}

const NUTRIENT_UNITS = ['g', 'mg', 'µg', 'IU'];
const nutrientLabel = (name) => nutrientChoices().find((choice) => choice.name === name)?.label ?? name;

function supplementRow(name, unit, amount) {
  const input = settingFormInput(amount, {});
  Object.assign(input.dataset, { supplement: name, unit });
  const remove = makeRowActionButton({ emoji: '🗑️', title: `Delete ${nutrientLabel(name)}`, onClick: () => deleteDriEntry(row, DAILY_SUPPLEMENTS_KEY, name) });
  const row = settingFormRow({ name: nutrientLabel(name), unit: [unit, remove], title: 'Taken every day beside your food' }, input);
  return row;
}

// Takes a supplement or a nutrient out of its saved list; one only just added has no saved one.
async function deleteDriEntry(row, listKey, name) {
  const saved = () => parseJsonObject(savedSettings()[listKey]) ?? {};
  if (!saved()[name]) {
    row.remove();
    return;
  }
  await confirmAndDelete(`Delete ${nutrientLabel(name)}?`, async () => {
    const { [name]: dropped, ...rest } = saved();
    await saveSettingValues({ [listKey]: Object.keys(rest).length ? JSON.stringify(rest) : '' });
    row.remove();
  });
}

// The line that adds one: a name suggested as you type, or any other, its amounts and unit.
// `selector` finds a listed one's box; add(name, unit, amounts) lists it, or says what's wrong.
function createNutrientAdder({ id, parts, selector, add }) {
  const box = (part) => document.getElementById(`setting-${id}-${part}`);
  const choice = () => {
    const typed = box('name').value.trim().toLowerCase();
    return nutrientChoices().find(({ name, label }) => [name, label].some((text) => text.toLowerCase() === typed)) ?? null;
  };
  const clear = () => ['name', ...parts].forEach((part) => { box(part).value = ''; });

  // False when what's typed can't be added.
  function submit() {
    const typed = box('name').value.trim();
    const amounts = Object.fromEntries(parts.map((part) => [part, box(part).value.trim()]));
    if (!typed && Object.values(amounts).every((amount) => !amount)) return true;
    const known = choice();
    const name = known?.name ?? typed;
    const unit = box('unit').value;
    const listed = document.querySelector(selector(name));
    const wrong = Object.values(amounts).some((amount) => amount && !(Number(amount) >= 0)) || Object.values(amounts).every((amount) => !amount);
    const error = !typed ? 'Type its name.'
      : listed ? `${nutrientLabel(name)} is already listed: change its amount.`
        : wrong ? `Enter how much ${known?.label ?? typed} a day.`
          : known && convertNutrientAmount(name, 1, unit, known.unit) === null ? `${known.label} is counted in ${known.unit}.`
            : add(name, unit, amounts);
    if (error) {
      showFieldError('profile-status', error);
      listed?.focus();
      return false;
    }
    clearFieldError('profile-status');
    clear();
    editedSettingForms.add('dri');
    return true;
  }

  const autocomplete = createLineAutocomplete({
    field: () => box('name'),
    listId: `setting-${id}-suggestions`,
    currentLine: () => ({ nameStart: 0, query: box('name').value.trim().toLowerCase() }),
    suggest: (query) => [...new Set(rankSuggestionNames(nutrientChoices().map(({ label }) => label), query))].slice(0, SUGGESTION_LIMIT),
  });

  function setup() {
    autocomplete.setup();
    box('unit').append(...NUTRIENT_UNITS.map((unit) => new Option(unit)));
    box('name').addEventListener('input', () => { box('unit').value = choice()?.unit ?? box('unit').value; });
    // The foods' nutrients, which this page doesn't load by itself.
    box('name').addEventListener('focus', () => {
      if (!nutritionDataLoaded) refreshNutrition().catch((err) => console.error('Reading the foods\' nutrients failed:', err));
    }, { once: true });
    box('add').addEventListener('click', submit);
    parts.forEach((part) => box(part).addEventListener('keydown', (event) => { if (event.key === 'Enter') submit(); }));
  }

  return { setup, submit, clear };
}

const supplementAdder = createNutrientAdder({
  id: 'supplement',
  parts: ['amount'],
  selector: (name) => `#setting-supplements [data-supplement="${CSS.escape(name)}"]`,
  add(name, unit, { amount }) {
    const row = supplementRow(name, unit, amount);
    row.querySelector('input').dataset.saved = '';
    document.getElementById('setting-supplements').appendChild(row);
    return null;
  },
});

const nutrientAdder = createNutrientAdder({
  id: 'nutrient',
  parts: ['min', 'max'],
  selector: (name) => {
    const band = MACRO_BANDS.find(({ nutrient }) => nutrient === name);
    return `#setting-dri-boxes ${band ? `[data-key="${band.prefix}_DESIRED_G_MIN"]` : `[data-nutrient="${CSS.escape(name)}"]`}`;
  },
  // Only a maximum: something to stay under.
  add(name, unit, { min, max }) {
    if (min && max && Number(min) > Number(max)) return 'The minimum is above the maximum.';
    const entry = min ? { unit, amount: min, max: max || undefined, kind: 'floor' } : { unit, amount: max, kind: 'ceiling' };
    const row = driTableRow(driNutrientLine(name, nutrientLabel(name), entry));
    row.querySelectorAll('input').forEach((input) => { input.dataset.saved = ''; });
    document.querySelector('#setting-micronutrients tbody').appendChild(row);
    return null;
  },
});

// --- AI & Keys ----------------------------------------------------------------

const AI_KEY_LINKS = {
  GROQ_API_KEY: 'https://console.groq.com/keys',
  OPENROUTER_API_KEY: 'https://openrouter.ai/keys',
  USDA_FDC_API_KEY: 'https://fdc.nal.usda.gov/api-key-signup',
};

// A key's box, hidden until 👁️, with where to get one.
function secretKeyRow(key, name, title, saved) {
  const input = settingFormInput(saved[key], {});
  Object.assign(input, { type: 'password', inputMode: 'text', autocomplete: 'off', spellcheck: false });
  input.dataset.key = key;
  const reveal = Object.assign(document.createElement('button'), { type: 'button', className: 'btn' });
  const show = (shown) => {
    input.type = shown ? 'text' : 'password';
    reveal.textContent = shown ? '🙈' : '👁️';
    reveal.title = shown ? 'Hide' : 'Show';
    reveal.setAttribute('aria-label', `${reveal.title} ${name}`);
  };
  show(false);
  reveal.addEventListener('click', () => show(input.type === 'password'));
  const link = Object.assign(document.createElement('a'), { href: AI_KEY_LINKS[key], target: '_blank', rel: 'noopener', textContent: 'get a key' });
  return settingFormRow({ name, title, unit: [reveal, ' ', link] }, input);
}

// Only the chosen provider's boxes show; the other's stay as saved.
function showAiProviderRows() {
  const chosen = document.getElementById('setting-ai-provider').value;
  document.querySelectorAll('#setting-ai [data-provider]').forEach((row) => { row.hidden = row.dataset.provider !== chosen; });
}

function fillAiSettings() {
  editedSettingForms.delete('ai');
  const saved = savedSettings();
  const provider = settingFormInput(String(saved.AI_PROVIDER ?? '').trim().toLowerCase(), {
    choices: Object.fromEntries(Object.entries(AI_PROVIDERS).map(([id, { name }]) => [id, name])), fallback: () => 'groq',
  });
  provider.id = 'setting-ai-provider';
  provider.dataset.key = 'AI_PROVIDER';
  provider.addEventListener('change', showAiProviderRows);
  const rows = Object.entries(AI_PROVIDERS).flatMap(([id, { name, keySetting, modelsSetting }]) => {
    const models = parseJsonObject(saved[modelsSetting]) ?? {};
    const lines = [
      secretKeyRow(keySetting, 'API key', 'For foods not in your table, photo scan and Insight', saved),
      ...[['text', 'Reads what you type, and writes Insight\'s answers'], ['vision', 'Reads your photos']].map(([role, title]) => {
        const input = settingFormInput(models[role], {});
        Object.assign(input, { inputMode: 'text', spellcheck: false });
        Object.assign(input.dataset, { models: modelsSetting, role });
        return settingFormRow({ name: `${role} model`, title: `${title}. The model's id, as ${name} lists it` }, input);
      }),
    ];
    lines.forEach((row) => { row.dataset.provider = id; });
    return lines;
  });
  document.getElementById('setting-ai').replaceChildren(
    settingFormRow({ name: 'AI provider', title: 'Who answers Calculate, Scan and Insight' }, provider), ...rows,
    secretKeyRow('USDA_FDC_API_KEY', 'USDA API key', 'For each food\'s calories, protein, vitamins and minerals', saved),
  );
  showAiProviderRows();
}

async function saveAiSettings() {
  const saved = savedSettings();
  const values = {};
  document.querySelectorAll('#setting-ai :is(input, select)').forEach((box) => {
    const typed = box.value.trim();
    const { key, models, role } = box.dataset;
    // The provider is written even at its default, so All lists it.
    if (typed === box.dataset.saved && !(key === 'AI_PROVIDER' && isBlankSetting(saved[key]))) return;
    if (key) {
      values[key] = typed;
      return;
    }
    const { [role]: dropped, ...others } = parseJsonObject(values[models] ?? saved[models]) ?? {};
    const next = typed ? { ...others, [role]: typed } : others;
    values[models] = Object.keys(next).length ? JSON.stringify(next) : '';
  });
  clearFieldError('profile-status');
  try {
    if (Object.keys(values).length) await saveSettingValues(values);
    fillAiSettings();
    showToast('Saved');
  } catch (err) {
    showFieldError('profile-status', err.message);
  }
}

// The tabs with boxes to save.
const SETTING_FORMS = {
  profile: { fill: fillProfileForm, save: saveProfile },
  ai: { fill: fillAiSettings, save: saveAiSettings },
  tune: { fill: fillTuneSettings, save: saveTuneSettings },
  dri: { fill: fillDriSettings, save: saveDriSettings },
};

function openSettingForm(setting) {
  editingSettingRow = setting ? setting.row : null;

  document.getElementById('setting-key').value = setting ? setting.key : '';
  document.getElementById('setting-value').value = setting ? setting.value : '';
  document.getElementById('setting-notes').value = setting ? setting.notes : '';

  clearFieldError('setting-form-error');
  document.getElementById('setting-modal').hidden = false;
}

function closeSettingForm() {
  document.getElementById('setting-modal').hidden = true;
  editingSettingRow = null;
}

async function submitSettingForm(event) {
  event.preventDefault();

  const key = document.getElementById('setting-key').value.trim();
  if (!key) {
    showFieldError('setting-form-error', 'Key is required.');
    return;
  }
  if (SETTING_GROUP_OF_KEY[key]) {
    showFieldError('setting-form-error', `${key} is part of ${SETTING_GROUP_OF_KEY[key]} now: change it there.`);
    return;
  }
  if (!isHealthSettingKey(key)) {
    showFieldError('setting-form-error', `Health has no setting called ${key}. Pick one from the list.`);
    return;
  }

  const typedValue = document.getElementById('setting-value').value.trim();
  if (SETTING_GROUPS[key] && !parseJsonObject(typedValue)) {
    showFieldError('setting-form-error', 'The value is not valid JSON: check the quotes, commas and braces.');
    return;
  }

  const values = [[
    key,
    // Trimmed: a stray trailing Enter in the multi-line box would be saved ("male\n").
    typedValue,
    // A blank note takes the key's default one.
    document.getElementById('setting-notes').value.trim() || settingDefaultNote(key),
  ]];

  try {
    // RAW, as in saveSettingValues.
    if (editingSettingRow) {
      await updateValues(settingRange(`A${editingSettingRow}:C${editingSettingRow}`), values, 'RAW');
    } else {
      await appendValues(SETTINGS_PANEL_RANGE, values, 'RAW');
    }
    // Re-saving a setting is enough to repair a date-stamped cell.
    await reloadSettingsAfterWrite(() => {
      const saved = allSettingRows.find((r) => r.key === key);
      return saved ? [saved.row] : [];
    });
    await recomputeStoredPhysiqueBmr(SETTING_GROUPS[key] ? SETTING_GROUPS[key].fields.map((field) => field.key) : [key]);
    const savedSetting = allSettingRows.find((r) => r.key === key);
    if (savedSetting) {
      openSettingForm(savedSetting);
      stayOnSavedForm('setting-modal', { slug: settingRouteSlug(savedSetting), label: savedSetting.key });
    }
    showFormSaved('setting-form-error');
  } catch (err) {
    showFieldError('setting-form-error', err.message);
  }
}

// A cell's number format outlives its value, so a once date-formatted Value cell
// keeps reading back as a date. Resetting the format repairs it in place.
async function clearSettingValueFormats(rowNumbers) {
  if (rowNumbers.length === 0 || settingsSheetId === null) return;

  await batchUpdate(rowNumbers.map((row) => ({
    repeatCell: {
      range: {
        sheetId: settingsSheetId,
        startRowIndex: row - 1,
        endRowIndex: row,
        startColumnIndex: 1, // column B, the Value cell
        endColumnIndex: 2,
      },
      // Named in `fields` but absent from `cell`: the API's way to delete it.
      cell: { userEnteredFormat: {} },
      fields: 'userEnteredFormat.numberFormat',
    },
  })));
}

// After a write: re-reads the tab, repairs the given rows' formats, then re-reads
// again so the list and currentSettings get the repaired values.
async function reloadSettingsAfterWrite(rowsToRepair) {
  await refreshSettingsList(true);
  await clearSettingValueFormats(rowsToRepair());
  await refreshSettingsList(true);
  currentSettings = await loadSettings(true);
}

// The note a save writes into a blank Notes cell (a typed note is kept).
const SETTING_DEFAULT_NOTES = {
  AI_PROVIDER: 'groq or openrouter',
  CALORIE_DESIRED_KCAL: 'Desired daily intake (kcal) while your profile is incomplete; after that Tune works it out',
  CARB_DESIRED_G: 'Desired daily carbohydrate (g), used until DRI saves a range',
  DAILY_SUPPLEMENTS: 'What you take every day beside your food, counted in the micronutrient totals',
  FAT_DESIRED_G: 'Desired daily fat (g), used until DRI saves a range',
  FIBER_DESIRED_G: 'Desired daily dietary fiber (g), used until DRI saves a range',
  PROTEIN_DESIRED_G: 'Desired daily protein (g), used until DRI saves a range',
  PROTEIN_DESIRED_G_PER_KG: 'Desired protein, g per kg of healthy body mass, e.g. 1.6-2; used until DRI saves a range',
  PROTEIN_DESIRED_G_PER_KG_MAX: 'The most protein, g per kg of healthy body mass; used until DRI saves a range',
  PROTEIN_DESIRED_G_PER_KG_MIN: 'The least protein, g per kg of healthy body mass; used until DRI saves a range',
  BIRTH_DATE: 'Your birth date (YYYY-MM-DD); gives your age for the BMR formula and the Insight profile',
  BODY_MASS_HEALTHY_KG: 'Your healthy body mass, kg',
  GROQ_API_KEY: 'Groq API key for AI (Calculate, Scan, Insight) when AI_PROVIDER is groq',
  GROQ_MODELS: 'text and vision model ids for Groq',
  HEIGHT_CM: 'Your height, cm; for BMI, lean body mass and BMR',
  HIP_CM: 'Hip circumference (cm) at the widest point — U.S. Navy body fat, women only',
  NUTRIENT_DIET: 'DRI: mixed (omnivore, default) or vegetarian, which raises iron and zinc',
  NUTRIENT_LIFE_STAGE: 'DRI: none (default), pregnant or lactating',
  NUTRIENT_MENSTRUATION: 'DRI: auto (default, by age), yes or no; sets iron for women',
  NUTRIENT_SMOKING: 'DRI: no (non-smoker, default) or yes, which adds 35 mg vitamin C',
  NECK_CM: 'Neck circumference (cm), just below the larynx — U.S. Navy body fat (Hodgdon & Beckett)',
  OPENROUTER_API_KEY: 'OpenRouter API key for AI (Calculate, Scan, Insight) when AI_PROVIDER is openrouter',
  OPENROUTER_MODELS: 'text and vision model ids for OpenRouter',
  SEX: 'Needed for the BMR formula\'s constant term',
  USDA_FDC_API_KEY: 'USDA FoodData Central API key, for looking up ingredient nutrition and micronutrients',
  WAIST_CM: 'Waist circumference (cm): at the navel for men, narrowest point for women — U.S. Navy body fat',
};

function settingDefaultNote(key) {
  return SETTING_DEFAULT_NOTES[key] ?? SETTING_GROUPS[key]?.note ?? '';
}

// Writes key/value pairs to the Setting tab (existing keys in place, new ones
// appended), then refreshes the list and currentSettings so callers see their write.
//
// RAW, not USER_ENTERED: Sheets parsed a written "2026-07-30" into a date, which
// date-formatted the cell and the rows appended beside it, so numbers there read
// back as date strings and getSetting() reported them as absent.
//
// One save at a time: two at once could both append a missing key, or one's
// row delete shift the rows the other updates.
let settingsSaveChain = Promise.resolve();

function saveSettingValues(values) {
  const saving = settingsSaveChain.then(() => writeSettingValues(values));
  settingsSaveChain = saving.catch(() => {});
  return saving;
}

async function writeSettingValues(values) {
  await initSettingsPanel(true);
  if (settingsSheetMissing) {
    throw new Error(missingSettingsTabMessage('save this'));
  }

  const existingByKey = new Map(allSettingRows.map((r) => [r.key, r]));
  const changedKeys = [];
  const updates = [];
  const newRows = [];

  const saved = savedSettings();
  Object.entries(values).forEach(([key, value]) => {
    if (String(saved[key] ?? '') !== String(value ?? '')) changedKeys.push(key);
  });
  const rows = gatherSettingGroups(values, saved);
  Object.entries(rows).forEach(([key, value]) => {
    const existing = existingByKey.get(key);
    const defaultNote = settingDefaultNote(key);
    if (existing) {
      updates.push(updateValues(settingRange(`A${existing.row}:C${existing.row}`), [[key, value, existing.notes || defaultNote]], 'RAW'));
    } else {
      newRows.push([key, value, defaultNote]);
    }
  });

  await Promise.all(updates);
  if (newRows.length > 0) await appendValues(SETTINGS_PANEL_RANGE, newRows, 'RAW');

  const writtenKeys = new Set(Object.keys(rows));
  await reloadSettingsAfterWrite(() => allSettingRows.filter((r) => writtenKeys.has(r.key)).map((r) => r.row));
  // Stored per-day BMR/Deprivation follow a changed profile or BMR setting.
  return recomputeStoredPhysiqueBmr(changedKeys);
}

// Keys the app no longer reads (the walking MET is the Activity sheet's Walk row,
// BMR_cal each Physique day's Derived cell, SHOW_BLOCKS went with Show blocks).
// Any row still holding one is deleted on load.
const RETIRED_SETTING_KEYS = ['ACTIVITY_MET', 'ACTIVITY_MET_DEFAULT', 'BMR_CALIBRATED_KCAL', 'BMR_CALIBRATED_OFFSET_KCAL', 'SHOW_BLOCKS'];

// A sheet with a row per Tune, DRI and Insight setting gets their JSON rows, once; the old rows stay.
async function writeMissingSettingGroups() {
  const missing = missingSettingGroups(savedSettings());
  const rowOf = (key) => allSettingRows.find((setting) => setting.key.trim() === key)?.row;
  const lines = Object.entries(missing).map(([key, json]) => [key, json, SETTING_GROUPS[key].note]);
  if (!lines.length) return;
  await Promise.all(lines.filter(([key]) => rowOf(key)).map((line) => updateValues(settingRange(`A${rowOf(line[0])}:C${rowOf(line[0])}`), [line], 'RAW')));
  const added = lines.filter(([key]) => !rowOf(key));
  if (added.length) await appendValues(SETTINGS_PANEL_RANGE, added, 'RAW');
  await refreshSettingsList(true);
}

// A row with a blank Notes cell gets its key's default note, once, on load.
async function fillBlankSettingNotes() {
  const blanks = allSettingRows
    .map((setting) => ({ setting, note: settingDefaultNote(setting.key.trim()) }))
    .filter(({ setting, note }) => note && !String(setting.notes || '').trim());
  if (!blanks.length) return;
  await Promise.all(blanks.map(({ setting, note }) => updateValues(settingRange(`C${setting.row}`), [[note]], 'RAW')));
  console.info(`[settings] filled blank notes: ${blanks.map(({ setting }) => setting.key).join(', ')}`);
  await refreshSettingsList(true);
}

async function removeRetiredSettings() {
  const rows = allSettingRows
    .filter((setting) => RETIRED_SETTING_KEYS.includes(setting.key.trim()))
    .map((setting) => setting.row)
    // Bottom-up, so each deletion leaves the rows still to delete where they were.
    .sort((a, b) => b - a);
  if (!rows.length || settingsSheetId === null) return;
  await batchUpdate(rows.map((row) => sheetRowDeleteRequest(settingsSheetId, row)));
  console.info(`[settings] removed retired keys: ${RETIRED_SETTING_KEYS.join(', ')}`);
  await refreshSettingsList(true);
}

async function deleteSetting(row) {
  await confirmAndDelete('Delete this setting?', async () => {
    await batchUpdate([sheetRowDeleteRequest(settingsSheetId, row)]);
    await refreshSettingsList(true);
    currentSettings = await loadSettings(true);
  });
}
