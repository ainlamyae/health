// The profile, the settings Tune, DRI and AI save, and Insight's answers, kept in the sheet as
// a few JSON rows instead of one row each. The app still reads every setting by its own key: parseSettings() spreads the JSON
// over the keys, and a save gathers the keys back into it. TUNE_JSON holds every goal (goal.js).
//
// A sheet from before this has a row per key, or Tune's and DRI's in four rows. The first load of
// Setting, or the first save, writes the JSON from them (setting.js).

const DRI_MICRO_KEY = 'DRI_MICRO_JSON';
const AI_KEY = 'AI_JSON';
const PROFILE_KEY = 'PROFILE_JSON';
const DESIRED_LIST_KEY = 'MICRONUTRIENT_DAILY_DESIRED_JSON';

// Each field: its key, its place in the JSON, and its line on the Setting page (symbol, name,
// unit, what it is for). `choices` makes a dropdown, `fallback` is what a blank one runs on.

// What each phase has of its own.
const PHASE_FIELDS = [
  { key: 'BODY_MASS_GOAL_MODE', path: 'goal', name: 'goal', title: 'What the plan aims for', fallback: () => 'fat-loss', choices: { 'fat-loss': 'fat loss', maintenance: 'maintenance', 'lean-gain': 'lean gain', recomposition: 'recomposition' } },
  { key: 'TUNE_SOLVE_FOR', path: 'solve_for', name: 'solve for', title: 'What Tune works out from the rest when it opens', fallback: () => savedSolveFor(), choices: { EIN: 'calories', HEALTHY_MASS: 'healthy body mass', TAU: 'activity', FIXED_PCT: 'weekly fat loss %' } },
  { key: 'WEEKLY_FAT_LOSS_KG', path: 'weekly_fat_loss_kg', sym: 'Δm', name: 'weekly fat loss', unit: 'kg/week', min: -5, max: 5, title: 'Your desired rate of loss. Used unless a % or a daily intake is pinned' },
  { key: 'WEEKLY_FAT_LOSS_PCT', path: 'weekly_fat_loss_pct', sym: 'Δm%', name: 'pinned weekly fat loss', unit: '%/week', min: 0.01, max: 5, title: 'Holds the weekly loss at this share of your body mass, in place of the kilograms. Blank: not pinned' },
  { key: 'CALORIE_DESIRED_FIXED_KCAL', path: 'intake_kcal', sym: 'TEI', name: 'pinned daily intake', unit: 'kcal/day', min: 1, max: 10000, title: 'Holds the desired daily intake at this number. Blank: worked out from your plan' },
  { key: 'ACTIVITY_DESIRED_MIN', path: 'activity_min', sym: 'τ', name: 'daily activity', unit: 'min/day', min: 0, max: 1440, fallback: () => ACTIVITY_DESIRED_MIN_DEFAULT, title: 'Desired minutes of walking a day' },
  { key: 'ACTIVITY_DESIRED_FIXED_KCAL', path: 'activity_kcal', sym: 'AEE', name: 'pinned daily activity', unit: 'kcal/day', min: 1, max: 10000, title: 'Holds the desired activity burn at this number. Blank: worked out from the minutes' },
  { key: 'SLEEP_DESIRED_HOURS', path: 'sleep_desired_h', sym: 's_des', name: 'desired sleep', unit: 'h', min: 1, max: 24, fallback: () => SLEEP_DESIRED_HOURS_DEFAULT, title: 'The sleep line on the charts; less than this counts as sleep deprivation' },
  { key: 'PLAN_SLEEP_HOURS', path: 'plan_sleep_h', sym: 's', name: 'sleep the plan assumes', unit: 'h', min: 0, max: 24, title: 'Less than your desired sleep raises the deficit needed. Blank: your desired sleep' },
  { key: 'INTAKE_TOLERANCE_KCAL', path: 'intake_tolerance_kcal', name: 'intake tolerance', unit: '± kcal/day', min: 1, max: 2000, fallback: () => INTAKE_TOLERANCE_KCAL_DEFAULT, title: 'Maintenance, lean gain and recomposition: how far from the target still counts as on it' },
  { key: 'LEAN_GAIN_WEEKLY_PCT', path: 'lean_gain_weekly_pct', name: 'lean gain', unit: '%/week', min: 0.01, max: 5, fallback: () => LEAN_GAIN_WEEKLY_PCT_DEFAULT, title: 'Lean gain: how much body mass to add a week, as a share of it' },
  { key: 'RECOMPOSITION_MASS_KG', path: 'recomposition_mass_kg', name: 'recomposition body mass', unit: 'kg', min: 10, max: 500, title: 'Recomposition: the body mass to hold, your average when the phase was saved' },
  { key: 'BALANCE_WEEKLY_KG', path: 'balance_weekly_kg', sym: 'Δm', name: 'weekly change', unit: 'kg/week', min: -5, max: 5, title: 'Maintenance and Recomposition: your own weekly loss (− a gain)' },
  { key: 'BODY_MASS_HEALTHY_KG', path: 'body_mass_healthy_kg', sym: 'm_des', name: 'healthy body mass', unit: 'kg', min: 10, max: 500, fallback: () => BODY_MASS_HEALTHY_KG_DEFAULT, title: 'The body mass the plan heads for, or holds' },
  { key: 'NUTRIENT_LBM_KG', path: 'lbm_kg', sym: 'LBM', name: 'your own lean body mass', unit: 'kg', min: 1, max: 300, title: 'In place of the calculated one. Blank: calculated' },
  { key: 'NUTRIENT_TEI_KCAL', path: 'tei_kcal', sym: 'TEI', name: 'your own daily intake', unit: 'kcal/day', min: 1, max: 10000, title: 'In place of the plan\'s. Blank: the plan\'s' },
  // Daily grams of each macronutrient.
  ...['PROTEIN', 'FIBER', 'FAT', 'CARB'].flatMap((prefix) => ['MIN', 'MAX'].map((end) => (
    { key: `${prefix}_DESIRED_G_${end}`, path: `macro_g.${prefix.toLowerCase()}.${end.toLowerCase()}` }))),
];

// What the plan's equations run on, for every phase.
const PARAMETER_FIELDS = [
  { key: 'BMR_FORMULA', path: 'bmr_formula', name: 'BMR equation', title: 'The basal metabolic rate equation. Katch-McArdle uses lean body mass', fallback: () => BMR_FORMULA_DEFAULT, choices: { mifflin: 'Mifflin-St Jeor', katch: 'Katch-McArdle' } },
  { key: 'BMR_BASIS', path: 'bmr_basis', name: 'BMR in the plan', title: 'The equation as it is, calibrated from your logs, or adapted to dieting', fallback: () => BMR_BASIS_DEFAULT, choices: { bmr: 'equation', bmr_cal: 'calibrated', bmr_adp: 'adapted' } },
  { key: 'LBM_FORMULA', path: 'lbm_formula', name: 'lean body mass', title: 'By Boer from height and body mass, or by the U.S. Navy from your neck, waist and hip', fallback: () => 'boer', choices: { boer: 'Boer', navy: 'U.S. Navy' } },
  { key: 'BMR_CALIBRATION_PERIOD_COUNT', path: 'bmr_cal_period_count', sym: 'n_p', name: 'calibration periods', min: 1, max: 100, fallback: () => BMR_CALIBRATION_PERIOD_COUNT_DEFAULT, title: 'How many periods the calibrated BMR is measured over' },
  { key: 'BMR_CAL_LIMIT_PCT', path: 'bmr_cal_limit_pct', sym: 'lim', name: 'calibration limit', unit: '%', min: 0, max: 100, fallback: () => BMR_CAL_LIMIT_PCT_DEFAULT, title: 'The calibrated BMR never goes further than this past the two equations' },
  { key: 'BMR_CALIBRATION_PERIOD_DAYS', path: 'bmr_cal_period_days', sym: 'L_p', name: 'period length', unit: 'days', min: 1, max: 365, fallback: () => BMR_CALIBRATION_PERIOD_DAYS_DEFAULT, title: 'Days in each calibration period, and in the rolling average body mass' },
  { key: 'BMR_ADAPT_PCT_PER_WEEK', path: 'adaptation_pct_per_week', sym: 'λ', name: 'metabolic adaptation', unit: '%/week', min: 0, max: 100, fallback: () => ADAPT_PCT_PER_WEEK_DEFAULT, title: 'How much the adapted BMR falls each week of dieting' },
  { key: 'BMR_ADAPT_PCT_CAP', path: 'adaptation_pct_max', sym: 'λt_max', name: 'most adaptation', unit: '%', min: 0, max: 100, fallback: () => ADAPT_PCT_CAP_DEFAULT, title: 'The adapted BMR never falls more than this' },
  { key: 'SLEEP_DEPRIVATION_PCT_PER_HOUR', path: 'sleep_deprivation_pct_per_h', sym: 'γ', name: 'sleep deprivation', unit: '%/h', min: 0, max: 100, fallback: () => SLEEP_DEPRIVATION_PCT_PER_HOUR_DEFAULT, title: 'Fat-loss efficiency lost for each hour short of your desired sleep' },
  { key: 'KCAL_PER_MET_KG_MIN', path: 'met_ml_o2_per_kg_min', sym: 'κ', name: 'oxygen per MET', unit: 'ml/kg/min', min: 0.1, max: 10, fallback: () => MET_ML_O2_PER_KG_MIN_DEFAULT, title: 'Turns an activity\'s MET into calories' },
  { key: 'TEF_PERCENT_OF_INTAKE', path: 'tef_pct', sym: 'f', name: 'thermic effect of food', unit: '% of TEI', min: 0, max: 90, fallback: () => TEF_PERCENT_DEFAULT, title: 'Share of the calories eaten that digestion uses, in the plan' },
  { key: 'TEF_PROTEIN_PERCENT', path: 'tef_protein_pct', name: 'thermic effect, protein', unit: '%', min: 0, max: 100, fallback: () => TEF_PROTEIN_SHARE_DEFAULT, title: 'Share of protein\'s calories that digestion uses, for each logged day' },
  { key: 'TEF_CARB_PERCENT', path: 'tef_carb_pct', name: 'thermic effect, carbohydrate', unit: '%', min: 0, max: 100, fallback: () => TEF_CARB_SHARE_DEFAULT, title: 'Share of carbohydrate\'s calories that digestion uses, for each logged day' },
  { key: 'TEF_FAT_PERCENT', path: 'tef_fat_pct', name: 'thermic effect, fat', unit: '%', min: 0, max: 100, fallback: () => TEF_FAT_SHARE_DEFAULT, title: 'Share of fat\'s calories that digestion uses, for each logged day' },
  { key: 'GLYCOGEN_SWING_KG', path: 'glycogen_swing_kg', sym: 'ΔM_gly', name: 'glycogen and water swing', unit: '± kg', min: 0.01, max: 20, title: 'How far glycogen and its water can move the scale from day to day' },
  { key: 'WORKOUT_REP_SEC', path: 'rep_seconds', name: 'time per rep', unit: 's', min: 0.1, max: 60, fallback: () => WORKOUT_REP_SEC_DEFAULT, title: 'Turns logged reps into active minutes' },
  { key: 'WORKOUT_STEPS_PER_MIN', path: 'steps_per_min', name: 'walking pace', unit: 'steps/min', min: 1, max: 300, fallback: () => WORKOUT_STEPS_PER_MIN_DEFAULT, title: 'Turns logged steps into active minutes' },
];

// The rules behind the macronutrients' grams, for every phase.
const MACRO_RULE_FIELDS = [
  { key: 'PROTEIN_G_PER_KG_LBM_MIN', path: 'protein_g_per_kg_lbm.min', sym: 'p_min', name: 'protein, minimum', unit: 'g/kg LBM', min: 0, max: 10, fallback: () => PROTEIN_G_PER_KG_LBM_MIN_DEFAULT, title: 'Grams per kg of lean body mass' },
  { key: 'PROTEIN_G_PER_KG_LBM_MAX', path: 'protein_g_per_kg_lbm.max', sym: 'p_max', name: 'protein, maximum', unit: 'g/kg LBM', min: 0, max: 10, fallback: () => PROTEIN_G_PER_KG_LBM_MAX_DEFAULT, title: 'Grams per kg of lean body mass' },
  { key: 'PROTEIN_G_PER_KG_GAIN_MIN', path: 'protein_g_per_kg_lean_gain.min', sym: 'p_min', name: 'protein on lean gain, minimum', unit: 'g/kg', min: 0, max: 10, fallback: () => PROTEIN_G_PER_KG_GAIN_MIN_DEFAULT, title: 'Lean gain: grams per kg of body mass' },
  { key: 'PROTEIN_G_PER_KG_GAIN_MAX', path: 'protein_g_per_kg_lean_gain.max', sym: 'p_max', name: 'protein on lean gain, maximum', unit: 'g/kg', min: 0, max: 10, fallback: () => PROTEIN_G_PER_KG_GAIN_MAX_DEFAULT, title: 'Lean gain: grams per kg of body mass' },
  { key: 'FIBER_G_PER_1000_KCAL_MIN', path: 'fiber_g_per_1000_kcal.min', sym: 'b_min', name: 'fiber, minimum', unit: 'g/1000 kcal', min: 0, max: 100, fallback: () => FIBER_G_PER_1000_KCAL_MIN_DEFAULT, title: 'Grams per 1,000 kcal of your desired intake' },
  { key: 'FIBER_G_PER_KG_MAX', path: 'fiber_g_per_kg.max', sym: 'b_max', name: 'fiber, maximum', unit: 'g/kg', min: 0, max: 10, fallback: () => FIBER_G_PER_KG_MAX_DEFAULT, title: 'Grams per kg of body mass' },
  { key: 'FAT_PCT_OF_KCAL_MIN', path: 'fat_pct_of_kcal.min', sym: 'k_min', name: 'fat, minimum', unit: '% of TEI', min: 0, max: 100, fallback: () => FAT_PCT_OF_KCAL_MIN_DEFAULT, title: 'Share of your desired intake' },
  { key: 'FAT_PCT_OF_KCAL_MAX', path: 'fat_pct_of_kcal.max', sym: 'k_max', name: 'fat, maximum', unit: '% of TEI', min: 0, max: 100, fallback: () => FAT_PCT_OF_KCAL_MAX_DEFAULT, title: 'Share of your desired intake' },
  { key: 'CARB_PCT_OF_KCAL_MIN', path: 'carb_pct_of_kcal.min', sym: 'q_min', name: 'carbohydrate, minimum', unit: '% of TEI', min: 0, max: 100, fallback: () => CARB_PCT_OF_KCAL_MIN_DEFAULT, title: 'Share of your desired intake' },
  { key: 'CARB_PCT_OF_KCAL_MAX', path: 'carb_pct_of_kcal.max', sym: 'q_max', name: 'carbohydrate, maximum', unit: '% of TEI', min: 0, max: 100, fallback: () => CARB_PCT_OF_KCAL_MAX_DEFAULT, title: 'Share of your desired intake' },
];

const SETTING_GROUPS = {
  [TUNE_KEY]: {
    note: 'Every phase with the date it starts, and what their plans run on, saved by Tune and Dietary Reference Intakes',
    fields: [...PHASE_FIELDS, ...PARAMETER_FIELDS, ...MACRO_RULE_FIELDS],
  },
  // What stays the same from day to day. Body mass, sleep and the like are the Log's.
  [PROFILE_KEY]: {
    note: 'Your sex, birth date, height, measurements, diet and daily supplements, saved by Tune and Dietary Reference Intakes',
    fields: [
      { key: 'SEX', path: 'sex', text: true },
      { key: 'BIRTH_DATE', path: 'birth_date', text: true },
      { key: 'HEIGHT_CM', path: 'height_cm' },
      { key: 'NECK_CM', path: 'neck_cm' },
      { key: 'WAIST_CM', path: 'waist_cm' },
      { key: 'HIP_CM', path: 'hip_cm' },
      { key: 'NUTRIENT_DIET', path: 'diet', text: true },
      { key: 'NUTRIENT_SMOKING', path: 'smoking', text: true },
      { key: 'NUTRIENT_LIFE_STAGE', path: 'life_stage', text: true },
      { key: 'NUTRIENT_MENSTRUATION', path: 'menstruation', text: true },
      { key: 'DAILY_SUPPLEMENTS', path: 'supplements', json: true },
    ],
  },
  // Kept out of the offline copy for its API keys (setting.js, isSecretSettingKey).
  [AI_KEY]: {
    note: 'The AI provider with each one\'s API key and models, and the USDA API key, saved by AI',
    fields: [
      { key: 'AI_PROVIDER', path: 'provider', text: true },
      { key: 'GROQ_API_KEY', path: 'groq.api_key', text: true },
      { key: 'GROQ_MODELS', path: 'groq.models', json: true },
      { key: 'OPENROUTER_API_KEY', path: 'openrouter.api_key', text: true },
      { key: 'OPENROUTER_MODELS', path: 'openrouter.models', json: true },
      { key: 'USDA_FDC_API_KEY', path: 'usda.api_key', text: true },
    ],
  },
  // The desired list less the four macronutrients, which are each phase's own.
  [DRI_MICRO_KEY]: {
    note: 'Desired daily amount of each vitamin, mineral and other nutrient, saved by Dietary Reference Intakes: amount is the minimum (or the limit), max the most a day',
    fields: [{ key: DESIRED_LIST_KEY }],
  },
  // Insight's last answer in each mode and its time. `oldName`: what the key was called before.
  ...Object.fromEntries(Object.entries({
    ACTIVITY: 'ACTIVITY_INSIGHT', FOOD: 'FOOD_INSIGHT', MICRONUTRIENT: 'INSIGHT_MICRONUTRIENTS', PATTERN: 'INSIGHT_PATTERNS', PLAN: null, PROTEIN: null, WELLNESS: 'WELLNESS_INSIGHT',
  }).map(([mode, old]) => [`INSIGHT_${mode}_JSON`, {
    note: `Insight's last ${mode.toLowerCase()} answer and when it was generated`,
    fields: ['LAST_GENERATED_AT', 'LAST_RESULT'].map((path) => ({ key: `INSIGHT_${mode}_${path}`, path, text: true, oldName: old && `${old}_${path}` })),
  }])),
};

// The rows TUNE_JSON replaced, with the fields each held.
const OLD_TUNE_ROWS = {
  TUNE_GOAL_JSON: PHASE_FIELDS.filter(({ key, path }) => !/^(macro_g\.|lbm_kg|tei_kcal|balance_weekly_kg)/.test(path) && key !== 'BODY_MASS_HEALTHY_KG'),
  TUNE_PARAMETERS_JSON: PARAMETER_FIELDS,
  DRI_PARAMETERS_JSON: [...MACRO_RULE_FIELDS, ...PHASE_FIELDS.filter(({ path }) => /^(lbm_kg|tei_kcal)$/.test(path))],
  DRI_MACRO_JSON: PHASE_FIELDS.filter(({ path }) => path.startsWith('macro_g.')).map((field) => ({ ...field, path: field.path.slice('macro_g.'.length) })),
};

// Ledger reads and writes the first two as well, in a sheet both use: what is only in an old row
// is added to the JSON, and what this app doesn't know stays in it.
const SHARED_GROUPS = [PROFILE_KEY, AI_KEY];
// The rows deleted once the JSON row they went into is there.
const MERGED_KEYS = {
  [TUNE_KEY]: [...Object.keys(OLD_TUNE_ROWS), 'BODY_MASS_HEALTHY_KG'],
  ...Object.fromEntries(SHARED_GROUPS.map((groupKey) => [groupKey, SETTING_GROUPS[groupKey].fields.map(({ key }) => key)])),
};

const SETTING_GROUP_OF_KEY = Object.fromEntries(Object.entries(SETTING_GROUPS)
  .flatMap(([groupKey, { fields }]) => fields.map(({ key }) => [key, groupKey])));

// A cell's JSON object, or null when it holds anything else.
function parseJsonObject(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

const isBlankSetting = (value) => value === undefined || value === null || String(value).trim() === '';

// The entry a macronutrient's saved band stands for in the desired list, or null.
function macroDesiredEntry({ nutrient, prefix }, settings) {
  const [amount, max] = ['MIN', 'MAX'].map((end) => settings[`${prefix}_DESIRED_G_${end}`]);
  if (isBlankSetting(amount) || isBlankSetting(max)) return null;
  return { unit: 'g', amount: Number(amount), max: Number(max), kind: NUTRIENT_DAILY_DESIRED_DEFAULT[nutrient].kind };
}

const sameDesiredEntry = (a, b) => Object.keys({ ...a, ...b }).every((field) => a[field] === b[field]);

// Sets each field's key from its place in the JSON; one missing there is unset, unless `keepRows`.
function spreadSettingFields(settings, fields, json, keepRows = false) {
  fields.forEach(({ key, path, json: isJson }) => {
    const value = path.split('.').reduce((part, name) => part?.[name], json);
    if (!isBlankSetting(value)) settings[key] = isJson && typeof value === 'object' ? JSON.stringify(value) : value;
    else if (!keepRows) delete settings[key];
  });
}

// `value` for each field's key that `values` has, put in the JSON at its place; a blank one leaves it.
function putSettingFields(json, fields, values) {
  fields.filter(({ key }) => Object.hasOwn(values, key)).forEach(({ key, path, text, json: isJson }) => {
    const names = path.split('.');
    const last = names.pop();
    if (isBlankSetting(values[key])) {
      const part = names.reduce((at, name) => at?.[name], json);
      if (part) delete part[last];
      return;
    }
    const number = Number(values[key]);
    const typed = text || Number.isNaN(number) ? String(values[key]).trim() : number;
    names.reduce((at, name) => (at[name] ??= {}), json)[last] = isJson ? parseJsonObject(typed) ?? typed : typed;
  });
  return json;
}

// One phase over the keys, and the desired list, which takes the macronutrients from its bands.
function spreadPhase(settings, phase) {
  settings[PHASE_IN_FORCE] = phase.start;
  spreadSettingFields(settings, PHASE_FIELDS, phase);
  return spreadDesiredList(settings);
}

function spreadDesiredList(settings) {
  const list = parseJsonObject(settings[DRI_MICRO_KEY]);
  if (list) {
    const macros = MACRO_BANDS.map((band) => [band.nutrient, macroDesiredEntry(band, settings)]).filter(([, entry]) => entry);
    settings[DESIRED_LIST_KEY] = JSON.stringify({ ...Object.fromEntries(macros), ...list });
  }
  return settings;
}

// Spreads each JSON row over its keys. A key missing from the JSON is unset, whatever an old
// row says; without a JSON row, the old rows count.
function expandSettingGroups(settings) {
  Object.entries(SETTING_GROUPS).forEach(([groupKey, { fields }]) => {
    if (groupKey === TUNE_KEY || groupKey === DRI_MICRO_KEY) return;
    const json = parseJsonObject(settings[groupKey]);
    if (json) {
      spreadSettingFields(settings, fields, json, SHARED_GROUPS.includes(groupKey));
      return;
    }
    fields.filter(({ key, oldName }) => oldName && isBlankSetting(settings[key]) && !isBlankSetting(settings[oldName]))
      .forEach(({ key, oldName }) => { settings[key] = settings[oldName]; });
  });
  const tune = parseTune(settings[TUNE_KEY]);
  if (tune) {
    spreadSettingFields(settings, PARAMETER_FIELDS, tune.parameters);
    spreadSettingFields(settings, MACRO_RULE_FIELDS, tune.macro_rules);
    return spreadPhase(settings, phaseToday(tune.goals));
  }
  Object.entries(OLD_TUNE_ROWS).forEach(([rowKey, fields]) => {
    const json = parseJsonObject(settings[rowKey]);
    if (json) spreadSettingFields(settings, fields, json);
  });
  return spreadDesiredList(settings);
}

// One JSON row's text from the settings by key, or null when none of them is set.
function settingGroupJson(groupKey, settings) {
  const { fields } = SETTING_GROUPS[groupKey];
  let json = {};
  if (groupKey === DRI_MICRO_KEY) {
    json = parseJsonObject(settings[DESIRED_LIST_KEY]) ?? {};
    // One that isn't its band's own figures (its kind changed, say) keeps its entry.
    MACRO_BANDS.forEach((band) => {
      const entry = macroDesiredEntry(band, settings);
      if (entry && json[band.nutrient] && sameDesiredEntry(entry, json[band.nutrient])) delete json[band.nutrient];
    });
  } else {
    if (SHARED_GROUPS.includes(groupKey)) json = parseJsonObject(settings[groupKey]) ?? {};
    putSettingFields(json, fields, settings);
  }
  return Object.keys(json).length ? JSON.stringify(json) : null;
}

// What to write for `values`: each group's keys as its JSON, the rest as they are. `saved` is
// every setting by key; `phaseEdit` is editedTuneJson's `edit`, for a phase other than today's.
function gatherSettingGroups(values, saved, phaseEdit = null) {
  const next = { ...saved, ...values };
  const rows = Object.fromEntries(Object.entries(values).filter(([key]) => !SETTING_GROUP_OF_KEY[key]));
  const groups = new Set(Object.keys(values).map((key) => SETTING_GROUP_OF_KEY[key]).filter(Boolean));
  if (phaseEdit) groups.add(TUNE_KEY);
  // Its old rows are gone, so writing over a damaged one would lose the rest of it.
  const damaged = SHARED_GROUPS.find((key) => groups.has(key) && !isBlankSetting(saved[key]) && !parseJsonObject(saved[key]));
  if (damaged) throw new Error(damagedRow(damaged));
  groups.forEach((groupKey) => {
    rows[groupKey] = groupKey === TUNE_KEY ? editedTuneJson(values, saved, phaseEdit ?? {}) : settingGroupJson(groupKey, next) ?? '';
  });
  return rows;
}

const sameJson = (a, b) => JSON.stringify(parseJsonObject(a)) === JSON.stringify(parseJsonObject(b));

// The JSON rows but TUNE_JSON a sheet from before them still needs, as { key: JSON }.
function missingSettingGroups(saved) {
  return Object.fromEntries(Object.keys(SETTING_GROUPS)
    .filter((groupKey) => groupKey !== TUNE_KEY && (isBlankSetting(saved[groupKey]) || (SHARED_GROUPS.includes(groupKey) && parseJsonObject(saved[groupKey]))))
    .map((groupKey) => [groupKey, settingGroupJson(groupKey, saved)])
    .filter(([groupKey, json]) => json && !sameJson(json, saved[groupKey])));
}
