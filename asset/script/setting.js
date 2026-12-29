const SETTINGS_PANEL_RANGE = sheetRange(CONFIG.SHEETS.SETTINGS, 'A2:C');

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

// One at a time: its upkeep adds and deletes rows by number.
let settingsPanelLoad = null;

function initSettingsPanel(forceRefresh = false) {
  const load = settingsPanelLoad
    ? settingsPanelLoad.catch(() => {}).then(() => loadSettingsPanel(forceRefresh))
    : loadSettingsPanel(forceRefresh);
  settingsPanelLoad = load;
  load.catch(() => {}).then(() => { if (settingsPanelLoad === load) settingsPanelLoad = null; });
  return load;
}

async function loadSettingsPanel(forceRefresh) {
  // Asked for now, so it shares the load's one request; without the tab it isn't needed.
  const read = getValues(SETTINGS_PANEL_RANGE, VALUE_PARAMS);
  read.catch(() => {});
  const spreadsheet = await getSpreadsheetMetadata();
  const sheet = spreadsheet.sheets.find((s) => s.properties.title === CONFIG.SHEETS.SETTINGS);
  settingsSheetId = sheet ? sheet.properties.sheetId : null;
  settingsSheetMissing = settingsSheetId === null;

  document.getElementById('add-setting-btn').disabled = settingsSheetMissing;

  if (settingsSheetMissing) {
    if (window.healthSectionPage.section === 'setting') showFieldError('settings-status', missingSettingsTabMessage('use this page'));
  } else {
    await refreshSettingsList(forceRefresh, read);
    if (!usingOfflineCopy()) {
      await removeRetiredSettings();
      await mergeTuneRows();
      await writeMissingSettingGroups();
      await removeMergedRows();
      await fillBlankSettingNotes();
    }
  }

  if (!settingPanelListenersAttached) {
    settingPanelListenersAttached = true;
    document.getElementById('add-setting-btn').addEventListener('click', () => openSettingForm());
    document.getElementById('setting-cancel-btn').addEventListener('click', closeSettingForm);
    initSettingForms();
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

// What Health itself reads: the keys described in SETTING_DEFAULT_NOTES and
// the JSON rows of setting-group.js. Any other row, such as
// another app's in a shared sheet, is left alone in the sheet.
function isHealthSettingKey(key) {
  return Object.hasOwn(SETTING_DEFAULT_NOTES, key) || Object.hasOwn(SETTING_GROUPS, key);
}

// The key in lowercase, underscores kept (DISPLAY_JSON -> display_json).
function settingRouteSlug(setting) {
  return setting.key.trim().toLowerCase();
}

async function refreshSettingsList(forceRefresh = false, read = getValues(SETTINGS_PANEL_RANGE, VALUE_PARAMS)) {
  const resp = await read;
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

// Credential keys, left out of the offline copy (offline.js).
const SECRET_SETTING_KEY_PATTERN = /(API_KEY|_TOKEN|_SECRET)$/i;

function isSecretSettingKey(key) {
  return SECRET_SETTING_KEY_PATTERN.test(key);
}

function renderSettingsList() {
  renderSettingForms();
}

// --- The page's boxes -----------------------------------------------------------

// Typed and not saved: a refresh leaves the boxes alone.
let aiSettingsEdited = false;

// The AI page's boxes and 💾; none without a Setting tab in the sheet.
function renderSettingForms() {
  ['setting-ai', 'settings-save-btn'].forEach((id) => { document.getElementById(id).hidden = settingsSheetMissing; });
  if (!aiSettingsEdited) fillAiSettings();
  renderDisplayPage();
}

async function saveSettingForms() {
  clearFieldError('settings-status');
  try {
    const values = readAiSettings();
    if (Object.keys(values).length) await saveSettingValues(values);
    fillAiSettings();
    showToast('Saved');
  } catch (err) {
    showFieldError('settings-status', err.message);
  }
}

function initSettingForms() {
  document.getElementById('setting-ai').addEventListener('input', () => { aiSettingsEdited = true; });
  onAsyncClick('settings-save-btn', saveSettingForms);
  initDisplayPage();
}

// --- Shared boxes -------------------------------------------------------------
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

const changedSettingBoxes = (selector) => [...document.querySelectorAll(selector)].filter((box) => box.value.trim() !== box.dataset.saved);

// --- Supplements (DRI's) ------------------------------------------------------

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
  const remove = makeRowActionButton({ emoji: '🗑️', title: `Delete ${nutrientLabel(name)}`, onClick: () => deleteSupplement(row, name) });
  const row = settingFormRow({ name: nutrientLabel(name), unit: [unit, remove], title: 'Taken every day beside your food' }, input);
  return row;
}

// A supplement's box into the list: blank takes it out.
function setSupplement(supplements, box) {
  const { supplement, unit } = box.dataset;
  const typed = box.value.trim();
  if (typed) supplements[supplement] = { unit, ...supplements[supplement], amount: Number(typed) };
  else delete supplements[supplement];
}

const supplementsValue = (supplements) => (Object.keys(supplements).length ? JSON.stringify(supplements) : '');

// Takes one out of the saved list; one only just added isn't in it.
async function deleteSupplement(row, name) {
  const saved = () => parseJsonObject(getSettingString(DAILY_SUPPLEMENTS_KEY, null)) ?? {};
  if (!saved()[name]) {
    row.remove();
    return;
  }
  await confirmAndDelete(`Delete ${nutrientLabel(name)}?`, async () => {
    const { [name]: dropped, ...rest } = saved();
    await saveSettingValues({ [DAILY_SUPPLEMENTS_KEY]: supplementsValue(rest) });
    row.remove();
  });
}

// The line that adds one: a name suggested as you type, or any other, its amount and unit.
// `list` is the id of the list it adds to.
function createSupplementAdder({ id, list, statusId }) {
  const box = (part) => document.getElementById(`${id}-${part}`);
  const choice = () => {
    const typed = box('name').value.trim().toLowerCase();
    return nutrientChoices().find(({ name, label }) => [name, label].some((text) => text.toLowerCase() === typed)) ?? null;
  };
  const clear = () => ['name', 'amount'].forEach((part) => { box(part).value = ''; });

  // False when what's typed can't be added.
  function submit() {
    const typed = box('name').value.trim();
    const amount = box('amount').value.trim();
    if (!typed && !amount) return true;
    const known = choice();
    const name = known?.name ?? typed;
    const unit = box('unit').value;
    const listed = document.querySelector(`#${list} [data-supplement="${CSS.escape(name)}"]`);
    const error = !typed ? 'Type its name.'
      : listed ? `${nutrientLabel(name)} is already listed: change its amount.`
        : !amount || !(Number(amount) >= 0) ? `Enter how much ${known?.label ?? typed} a day.`
          : known && convertNutrientAmount(name, 1, unit, known.unit) === null ? `${known.label} is counted in ${known.unit}.`
            : null;
    if (error) {
      showFieldError(statusId, error);
      listed?.focus();
      return false;
    }
    const row = supplementRow(name, unit, amount);
    row.querySelector('input').dataset.saved = '';
    document.getElementById(list).appendChild(row);
    clearFieldError(statusId);
    clear();
    return true;
  }

  const autocomplete = createLineAutocomplete({
    field: () => box('name'),
    listId: `${id}-suggestions`,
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
    box('amount').addEventListener('keydown', (event) => { if (event.key === 'Enter') submit(); });
  }

  return { setup, submit, clear };
}

// --- AI -----------------------------------------------------------------------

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
  aiSettingsEdited = false;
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
        return settingFormRow({ name: `${role[0].toUpperCase()}${role.slice(1)} model`, title: `${title}. The model's id, as ${name} lists it` }, input);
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

// The AI boxes that differ from the sheet.
function readAiSettings() {
  const saved = savedSettings();
  const values = {};
  document.querySelectorAll('#setting-ai :is(input, select)').forEach((box) => {
    const typed = box.value.trim();
    const { key, models, role } = box.dataset;
    // The provider is written even at its default, so the sheet shows it.
    if (typed === box.dataset.saved && !(key === 'AI_PROVIDER' && isBlankSetting(saved[key]))) return;
    if (key) {
      values[key] = typed;
      return;
    }
    const { [role]: dropped, ...others } = parseJsonObject(values[models] ?? saved[models]) ?? {};
    const next = typed ? { ...others, [role]: typed } : others;
    values[models] = Object.keys(next).length ? JSON.stringify(next) : '';
  });
  return values;
}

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
  if (SETTING_GROUPS[key] && !(key === TUNE_KEY ? parseTune : parseJsonObject)(typedValue)) {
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
  applySavedDisplay();
}

// The note a save writes into a blank Notes cell (a typed note is kept).
const SETTING_DEFAULT_NOTES = {
  AI_PROVIDER: 'groq or openrouter',
  CALORIE_DESIRED_KCAL: 'Desired daily intake (kcal) while your profile is incomplete; after that Tune works it out',
  CARB_DESIRED_G: 'Desired daily carbohydrate (g), used until Dietary Reference Intakes saves a range',
  DAILY_SUPPLEMENTS: 'What you take every day beside your food, counted in the micronutrient totals',
  DISPLAY_JSON: 'Light or dark, and what shows on the home page, its pages and bottom bar, and in what order, saved by Display',
  FAT_DESIRED_G: 'Desired daily fat (g), used until Dietary Reference Intakes saves a range',
  FIBER_DESIRED_G: 'Desired daily dietary fiber (g), used until Dietary Reference Intakes saves a range',
  PROTEIN_DESIRED_G: 'Desired daily protein (g), used until Dietary Reference Intakes saves a range',
  PROTEIN_DESIRED_G_PER_KG: 'Desired protein, g per kg of healthy body mass, e.g. 1.6-2; used until Dietary Reference Intakes saves a range',
  PROTEIN_DESIRED_G_PER_KG_MAX: 'The most protein, g per kg of healthy body mass; used until Dietary Reference Intakes saves a range',
  PROTEIN_DESIRED_G_PER_KG_MIN: 'The least protein, g per kg of healthy body mass; used until Dietary Reference Intakes saves a range',
  BIRTH_DATE: 'Your birth date (YYYY-MM-DD); gives your age for the BMR formula and the Insight profile',
  BODY_MASS_HEALTHY_KG: 'Your healthy body mass, kg',
  GROQ_API_KEY: 'Groq API key for AI (Calculate, Scan, Insight) when AI_PROVIDER is groq',
  GROQ_MODELS: 'text and vision model ids for Groq',
  HEIGHT_CM: 'Your height, cm; for BMI, lean body mass and BMR',
  HIP_CM: 'Hip circumference (cm) at the widest point — U.S. Navy body fat, women only',
  NUTRIENT_DIET: 'Dietary Reference Intakes: mixed (omnivore, default) or vegetarian, which raises iron and zinc',
  NUTRIENT_LIFE_STAGE: 'Dietary Reference Intakes: none (default), pregnant or lactating',
  NUTRIENT_MENSTRUATION: 'Dietary Reference Intakes: auto (default, by age), yes or no; sets iron for women',
  NUTRIENT_SMOKING: 'Dietary Reference Intakes: no (non-smoker, default) or yes, which adds 35 mg vitamin C',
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

// `goalEdit` saves Tune's values in another goal than today's (goal.js, editedTuneJson).
function saveSettingValues(values, goalEdit = null) {
  const saving = settingsSaveChain.then(() => writeSettingValues(values, goalEdit));
  settingsSaveChain = saving.catch(() => {});
  return saving;
}

async function writeSettingValues(values, goalEdit) {
  await initSettingsPanel(true);
  if (settingsSheetMissing) {
    throw new Error(missingSettingsTabMessage('save this'));
  }
  if (offlineNow() || usingOfflineCopy()) throw new Error('This change needs a connection.');

  const existingByKey = new Map(allSettingRows.map((r) => [r.key, r]));
  const changedKeys = [];
  const updates = [];
  const newRows = [];

  const saved = savedSettings();
  Object.entries(values).forEach(([key, value]) => {
    if (String(saved[key] ?? '') !== String(value ?? '')) changedKeys.push(key);
  });
  const rows = gatherSettingGroups(values, saved, goalEdit);
  if (rows[TUNE_KEY]) {
    const tune = parseTune(rows[TUNE_KEY]);
    // The desired list's macronutrients are today's: another goal's grams stay in that goal.
    if (goalEdit && goalToday(tune.goals).start !== (goalEdit.start ?? goalEdit.from)) delete rows[DRI_MICRO_KEY];
    // Each day's Deprivation runs on its own goal's sleep.
    if (sleepByGoal(tune.goals) !== sleepByGoal(parseTune(saved[TUNE_KEY])?.goals ?? [{ sleep_desired_h: saved.SLEEP_DESIRED_HOURS }])) changedKeys.push('SLEEP_DESIRED_HOURS');
  }
  Object.entries(rows).forEach(([key, value]) => {
    const existing = existingByKey.get(key);
    const defaultNote = settingDefaultNote(key);
    if (existing) {
      updates.push({ range: settingRange(`A${existing.row}:C${existing.row}`), values: [[key, value, existing.notes || defaultNote]] });
    } else {
      newRows.push([key, value, defaultNote]);
    }
  });

  // One request, so a save is all written or not at all.
  if (updates.length) await batchUpdateValues(updates, 'RAW');
  if (newRows.length > 0) await appendValues(SETTINGS_PANEL_RANGE, newRows, 'RAW');

  const writtenKeys = new Set(Object.keys(rows));
  await reloadSettingsAfterWrite(() => allSettingRows.filter((r) => writtenKeys.has(r.key)).map((r) => r.row));
  // Stored per-day BMR/Deprivation follow a changed profile or BMR setting.
  return recomputeStoredPhysiqueBmr(changedKeys);
}

// Which sleep the goals desire from when, to tell whether a save changed any day's.
function sleepByGoal(goals) {
  const spans = goals.map(({ start, sleep_desired_h: hours }) => [start, Number(hours ?? SLEEP_DESIRED_HOURS_DEFAULT)]);
  return JSON.stringify(spans.filter(([, hours], i) => i === 0 || hours !== spans[i - 1][1]).map(([start, hours], i) => [i && start, hours])); // the first covers every day before it
}

// The first logged day, or today without one.
async function firstLoggedDate() {
  const { values = [] } = await readPhysique().values;
  const { date: at } = physiqueColumnsFromHeader(values[0] || []);
  const dates = values.slice(1).map((row) => PHYSIQUE_CELL_PARSERS.date(row[at])).filter(Boolean).sort();
  return dates[0] ?? isoFromDate(new Date());
}

// Once: the rows TUNE_JSON replaced become its first goal, from the first logged day.
async function mergeTuneRows() {
  const saved = savedSettings();
  if (!isBlankSetting(saved[TUNE_KEY]) || SETTING_GROUPS[TUNE_KEY].fields.every(({ key }) => isBlankSetting(saved[key]))) return;
  await writeNewRows([[TUNE_KEY, JSON.stringify(tuneFromKeys(saved, await firstLoggedDate())), settingDefaultNote(TUNE_KEY)]]);
}

// Fills the rows a sheet lacks, each [key, value, note], and checks that they read back whole.
async function writeNewRows(lines) {
  const rowOf = (key) => allSettingRows.find((setting) => setting.key.trim() === key);
  const kept = lines.filter(([key]) => rowOf(key));
  if (kept.length) await batchUpdateValues(kept.map((line) => ({ range: settingRange(`A${rowOf(line[0]).row}:C${rowOf(line[0]).row}`), values: [line] })), 'RAW');
  const added = lines.filter(([key]) => !rowOf(key));
  if (added.length) await appendValues(SETTINGS_PANEL_RANGE, added, 'RAW');
  await refreshSettingsList(true);
  const lost = lines.find(([key, value]) => rowOf(key)?.value !== value);
  if (lost) throw new Error(`${lost[0]} didn't save. Your settings are as they were.`);
}

// Deletes the rows a JSON row has taken in, while that row is there and valid.
async function removeMergedRows() {
  const valueOf = (key) => allSettingRows.find((setting) => setting.key.trim() === key)?.value;
  const keys = Object.entries(MERGED_KEYS)
    .flatMap(([key, merged]) => ((key === TUNE_KEY ? parseTune : parseJsonObject)(valueOf(key)) ? merged : []));
  if (await removeSettingRows(keys)) {
    currentSettings = await loadSettings();
    applySavedDisplay();
  }
}

// Keys the app no longer reads (the walking MET is the Activity sheet's Walk row,
// BMR_cal each Physique day's Derived cell, SHOW_BLOCKS went with Show blocks).
// Any row still holding one is deleted on load.
const RETIRED_SETTING_KEYS = ['ACTIVITY_MET', 'ACTIVITY_MET_DEFAULT', 'BMR_CALIBRATED_KCAL', 'BMR_CALIBRATED_OFFSET_KCAL', 'SHOW_BLOCKS'];

// A sheet with a row per profile or AI setting, nutrient list or Insight answer gets their JSON rows, once.
async function writeMissingSettingGroups() {
  const missing = missingSettingGroups(savedSettings());
  const lines = Object.entries(missing).map(([key, json]) => [key, json, SETTING_GROUPS[key].note]);
  if (lines.length) await writeNewRows(lines);
}

// A row with a blank Notes cell gets its key's default note, once, on load.
async function fillBlankSettingNotes() {
  const blanks = allSettingRows
    .map((setting) => ({ setting, note: settingDefaultNote(setting.key.trim()) }))
    .filter(({ setting, note }) => note && !String(setting.notes || '').trim());
  if (!blanks.length) return;
  await batchUpdateValues(blanks.map(({ setting, note }) => ({ range: settingRange(`C${setting.row}`), values: [[note]] })), 'RAW');
  console.info(`[settings] filled blank notes: ${blanks.map(({ setting }) => setting.key).join(', ')}`);
  await refreshSettingsList(true);
}

const removeRetiredSettings = () => removeSettingRows(RETIRED_SETTING_KEYS);

// Whether there was any to delete.
async function removeSettingRows(keys) {
  if (settingsSheetId === null || !allSettingRows.some((setting) => keys.includes(setting.key.trim()))) return false;
  // Read again, for the rows' numbers as they are now.
  await refreshSettingsList(true);
  const rows = allSettingRows
    .filter((setting) => keys.includes(setting.key.trim()))
    .map((setting) => setting.row)
    // Bottom-up, so each deletion leaves the rows still to delete where they were.
    .sort((a, b) => b - a);
  if (!rows.length) return false;
  await batchUpdate(rows.map((row) => sheetRowDeleteRequest(settingsSheetId, row)));
  console.info(`[settings] removed rows no longer read: ${keys.join(', ')}`);
  await refreshSettingsList(true);
  return true;
}
