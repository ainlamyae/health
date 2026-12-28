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
  document.getElementById('profile-reset-btn').addEventListener('click', () => {
    clearFieldError('profile-status');
    SETTING_FORMS[activeSettingTab].fill();
  });
  onAsyncClick('profile-save-btn', () => SETTING_FORMS[activeSettingTab].save());
}

// Every setting by key, from the rows on hand.
function savedSettings() {
  return expandSettingGroups(parseSettings(allSettingRows.map(({ key, value }) => [key, value])));
}

// The tabs with boxes to save.
const SETTING_FORMS = {
  profile: { fill: fillProfileForm, save: saveProfile },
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
