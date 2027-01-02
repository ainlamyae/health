// The DRI page (Dietary Reference Intakes): the daily requirement of each micronutrient for one person, from the
// tables in health-reference-table.js, recomputed as the profile changes. Save writes them
// to MICRONUTRIENT_DAILY_DESIRED_JSON, which every micronutrient table reads.

// The profile's own dropdowns: Setting key, element, default.
const REFERENCE_CHOICES = [
  { key: 'NUTRIENT_LIFE_STAGE', id: 'reference-life-stage', field: 'lifeStage', fallback: 'none' },
  { key: 'NUTRIENT_MENSTRUATION', id: 'reference-menstruation', field: 'menstruation', fallback: 'auto' },
  { key: 'NUTRIENT_DIET', id: 'reference-diet', field: 'diet', fallback: 'mixed' },
  { key: 'NUTRIENT_SMOKING', id: 'reference-smoking', field: 'smoking', fallback: 'no' },
];

// The page's equations. LBM and TEI are Plan's results, and their equations stay there.
const REFERENCE_EXPRESSION = `${MACRO_EXPRESSION}
Vitamins, minerals, fats and water — read from the reports' tables by age, sex, pregnancy and breastfeeding
    Min   =  RDA  or  Adequate Intake
    Max   =  UL,  the Tolerable Upper Intake Level, where there is one
Essential amino acids — the RDA is a rate per kg of body mass
    Min   =  RDA (mg/kg) × m̄ / 1000
Vitamin C for a smoker
    Min   =  RDA + ${REFERENCE_SMOKER_VITAMIN_C_MG} mg
Iron by periods, from 19 years, then by diet
    Min   =  ${REFERENCE_IRON_MENSTRUATING_MG} mg (has periods)  or  ${REFERENCE_IRON_NOT_MENSTRUATING_MG} mg (no periods)  or  RDA (by age)
    Min   =  the above × ${REFERENCE_IRON_VEGETARIAN_FACTOR}      (vegetarian)
Zinc for a vegetarian
    Min   =  RDA × ${REFERENCE_ZINC_VEGETARIAN_FACTOR}
An adjusted vitamin C, iron or zinc never passes its upper limit
    Min   =  min(Min, UL)
Limits to stay under
    Sodium   =  CDRR, from the table
    Caffeine =  ${REFERENCE_CAFFEINE_ADULT_MG} mg,  or  ${REFERENCE_CAFFEINE_PREGNANT_MG} mg when pregnant or breastfeeding
    Caffeine =  min(${REFERENCE_CAFFEINE_MINOR_MG_PER_KG} mg × m̄, the figure above)      (under 18)
    Alcohol  =  0
Gap — a nutrient is red while your daily average is short of its minimum by more than you allow
    average  <  r/100 × Min`;

// The amounts typed over the calculated ones: nutrient -> { amount, max }, either or both.
// null is a cleared box: that end isn't tracked.
let referenceEdits = {};

// LBM and TEI: calculated, unless the user types their own.
const REFERENCE_TYPED_FIELDS = [
  { id: 'reference-lbm', field: 'lbmKg', key: REFERENCE_LBM_KEY, saved: savedReferenceLbmKg, sym: 'LBM', unit: 'kg', max: 300 },
  { id: 'reference-tei', field: 'einKcal', key: REFERENCE_TEI_KEY, saved: savedReferenceTeiKcal, sym: 'TEI', unit: 'kcal/day', max: 10000 },
];
// The boxes holding the user's own figure rather than the calculated one.
const referenceTyped = new Set();

// This profile's lean mass, by Plan's saved lean-mass choice, and the desired
// intake of Plan's saved plan. `intakeIsDefault`: too little is known for a plan's figure.
function referenceEnergy({ sex, heightCm, age, bodyMassKg }) {
  return withFormulaOverrides({ SEX: sex, HEIGHT_CM: heightCm ?? '', BIRTH_DATE: birthDateForAge(Math.floor(age)) }, () => {
    const lbm = bodyMassKg === null || heightCm === null ? NaN : leanBodyMassKg(bodyMassKg, heightCm, sex);
    const planned = activeCalorieDesiredPin() ?? calculatedCalorieDesiredKcal(bodyMassKg);
    return {
      lbmKg: lbm > 0 ? Math.round(lbm * 10) / 10 : null,
      einKcal: Math.round(planned ?? flatCalorieDesiredKcal()),
      intakeIsDefault: planned === null,
    };
  });
}

// Protein, fiber, fat and carbohydrate from the rule boxes: their table rows and
// Calculations lines. Fills the LBM and TEI boxes.
function renderReferenceMacros(profile) {
  const calculated = referenceEnergy(profile);
  const energy = { ...calculated };
  const notes = [];
  REFERENCE_TYPED_FIELDS.forEach(({ id, field, sym, unit }) => {
    if (referenceTyped.has(id)) {
      energy[field] = formulaNumber(id);
      notes.push(`${sym} is your own figure${calculated[field] === null ? '' : `, not the calculated ${calculated[field]} ${unit}`}. Clear its box to go back.`);
    } else if (document.activeElement?.id !== id) {
      // Not while it's being cleared or typed in.
      setComputedField(id, calculated[field] ?? '');
    }
  });
  const rules = typedMacroRules();
  const bands = computeMacroBands({ rules, bodyMassKg: profile.bodyMassKg, ...energy });

  const { byBodyMass } = proteinRule();
  if (byBodyMass) notes.push('Your goal is Lean gain, so protein follows body mass, not lean mass.');
  if (byBodyMass && profile.bodyMassKg === null) notes.push('Protein needs your body mass.');
  if (!byBodyMass && energy.lbmKg === null) notes.push('Protein needs your lean body mass: enter your height and body mass, or your own LBM.');
  if (energy.intakeIsDefault && !referenceTyped.has('reference-tei')) notes.push(`TEI is the app's default of ${energy.einKcal} kcal until your height, body mass and plan are known.`);
  const { age, lifeStage } = profile;
  if (age < 19 || lifeStage !== 'none') {
    const reason = lifeStage === 'pregnant' ? 'pregnancy' : lifeStage === 'lactating' ? 'breastfeeding' : 'growth';
    notes.push(`Protein, fiber, fat and carbohydrate use adult formulas and your plan, which don't allow for ${reason}. Ask your clinician or dietitian for yours.`);
  }
  return {
    bands, rules, notes,
    lines: bands.flatMap(({ values }) => values?.rows ?? []),
    rows: bands.map(({ nutrient, label, group, basis, values, savedBand }) => ({
      name: nutrient, label, group, unit: 'g', kind: 'floor', basis, savedBand: savedBand(), fixed: true,
      amount: values?.minG ?? null, upper: values?.maxG ?? null, working: null,
    })),
  };
}

const REFERENCE_GROUP_ORDER = ['Protein and amino acids', 'Carbohydrate and fiber', 'Fats and water', 'Vitamins', 'Minerals', 'Stay under'];

// The table's groups, each band leading its own.
function referenceSections(macroRows, sections) {
  return REFERENCE_GROUP_ORDER.map((group) => ({
    group,
    rows: [...macroRows.filter((row) => row.group === group).sort((a, b) => a.label.localeCompare(b.label)), ...(sections.find((s) => s.group === group)?.rows ?? [])],
  }));
}

// Spelled out: "AI" reads as artificial intelligence.
const REFERENCE_BASIS_LABELS = { AI: 'Adequate Intake' };

const REFERENCE_SOURCES = [
  ['RDA', 'Recommended Dietary Allowance: the daily amount that covers 97–98% of healthy people in the group'],
  ['Adequate Intake', 'the National Academies\' own figure, from the same reports, for a nutrient without enough studies to set an RDA. It is based on what healthy people eat or on experiments'],
  ['Not covered', 'these are for healthy people. Illness, medicines, surgery, dialysis or a multiple pregnancy can change them: follow your clinician or dietitian'],
];

function setReferenceChoice(id, value, fallback) {
  const select = document.getElementById(id);
  select.value = [...select.options].some((option) => option.value === value) ? value : fallback;
}

// The daily supplements; 💾 saves them with the amounts.
const referenceSupplementAdder = createSupplementAdder({
  id: 'reference-supplement', list: 'reference-supplements', statusId: 'reference-status',
});

const savedSupplements = () => parseJsonObject(getSettingString(DAILY_SUPPLEMENTS_KEY, null)) ?? {};

function fillReferenceSupplements() {
  document.getElementById('reference-supplements').replaceChildren(
    ...Object.entries(savedSupplements()).map(([name, { unit, amount }]) => supplementRow(name, unit, amount)),
  );
  referenceSupplementAdder.clear();
}

// The changed supplements, as { values }, or { error }.
function readReferenceSupplements() {
  const changed = changedSettingBoxes('#reference-supplements [data-supplement]');
  const invalid = changed.find((box) => box.value.trim() && !(Number(box.value) >= 0));
  if (invalid) return { error: `${nutrientLabel(invalid.dataset.supplement)}: enter a number, 0 or more.` };
  if (!changed.length) return { values: {} };
  const supplements = savedSupplements();
  changed.forEach((box) => setSupplement(supplements, box));
  return { values: { [DAILY_SUPPLEMENTS_KEY]: supplementsValue(supplements) } };
}

// Fills the profile from Setting. Sex and age stay blank when unset: a guess here would
// be someone else's requirements.
function openReferenceIntakes() {
  const sex = getSettingString('SEX', null);
  document.getElementById('reference-sex').value = sex === 'male' || sex === 'female' ? sex : '';
  document.getElementById('reference-height').value = getSetting('HEIGHT_CM', null) ?? '';
  document.getElementById('reference-age').value = ageFromBirthDate(getSettingString('BIRTH_DATE', null)) ?? '';
  document.getElementById('reference-body-mass').value = planBodyMassKg(physiqueAsHealthEntries()) ?? '';
  MACRO_FORMULA_FIELDS.forEach((field) => { document.getElementById(field.inputId).value = formulaFieldValue(field); });
  document.getElementById('reference-gap-pct').value = nutrientGapPct();
  // Only the goal's own protein rule.
  const { byBodyMass } = proteinRule();
  document.querySelectorAll('#reference-intakes-panel [data-protein]').forEach((row) => { row.hidden = (row.dataset.protein === 'body-mass') !== byBodyMass; });
  REFERENCE_CHOICES.forEach(({ key, id, fallback }) => {
    setReferenceChoice(id, String(getSettingString(key, fallback)).trim().toLowerCase(), fallback);
  });
  referenceEdits = savedReferenceEdits();
  referenceTyped.clear();
  REFERENCE_TYPED_FIELDS.forEach(({ id, saved }) => {
    setComputedField(id, saved() ?? '');
    if (saved() !== null) referenceTyped.add(id);
  });
  fillReferenceSupplements();
  renderReferenceIntakes();
  markReferenceSaved();
}

// 💾 doesn't write the body mass, nor an LBM or TEI that is the calculated one.
function markReferenceSaved() {
  markSaved('reference-intakes-panel', {
    exempt: ({ id }) => ['reference-body-mass', 'reference-supplement-unit'].includes(id)
      || REFERENCE_TYPED_FIELDS.some((field) => field.id === id && !referenceTyped.has(id) && field.saved() === null),
  });
}

// The boxes as a profile, or { error } saying what is missing.
function readReferenceProfile() {
  const sex = document.getElementById('reference-sex').value;
  const age = formulaNumber('reference-age');
  const massText = document.getElementById('reference-body-mass').value.trim();
  const bodyMassKg = formulaNumber('reference-body-mass');
  if (!sex && age === null) return { error: 'Choose your sex and enter your age to see your requirements.' };
  if (!sex) return { error: 'Choose your sex to see your requirements.' };
  if (age === null) return { error: 'Enter your age in years to see your requirements.' };
  if (age < REFERENCE_AGE_MIN || age > REFERENCE_AGE_MAX) return { error: `Enter an age from ${REFERENCE_AGE_MIN} to ${REFERENCE_AGE_MAX} years. Infants have their own tables, not covered here.` };
  if (massText && !(bodyMassKg > 0 && bodyMassKg <= 500)) return { error: 'Enter your body mass in kg, or leave it blank.' };
  const heightCm = formulaNumber('reference-height');
  if (document.getElementById('reference-height').value.trim() && !(heightCm >= 50 && heightCm <= 250)) return { error: 'Enter your height in cm, or leave it blank.' };
  const badTyped = REFERENCE_TYPED_FIELDS.find(({ id, max }) => referenceTyped.has(id) && !(formulaNumber(id) > 0 && formulaNumber(id) <= max));
  if (badTyped) return { error: `Enter ${badTyped.sym} in ${badTyped.unit}, or clear the box to use the calculated one.` };
  if (bodyMassKg !== null && referenceTyped.has('reference-lbm') && formulaNumber('reference-lbm') >= bodyMassKg) return { error: 'LBM has to be below your body mass.' };
  const choices = Object.fromEntries(REFERENCE_CHOICES.map(({ id, field }) => [field, document.getElementById(id).value]));
  return { profile: { sex, heightCm, age, bodyMassKg, ...choices, smoker: choices.smoking === 'yes' } };
}

// Only the questions that can change this person's figures.
function showReferenceQuestions() {
  const sex = document.getElementById('reference-sex').value;
  const age = formulaNumber('reference-age');
  const lifeStage = document.getElementById('reference-life-stage').value;
  document.getElementById('reference-life-stage-row').hidden = sex !== 'female' || (age !== null && age < 9);
  document.getElementById('reference-menstruation-row').hidden = sex !== 'female' || lifeStage !== 'none' || !(age >= 19);
}

// The saved list's own typed-over ends (`custom`), in the units this page shows; one with no
// amount was cleared.
function savedReferenceEdits() {
  const units = Object.fromEntries(REFERENCE_NUTRIENTS.flatMap((s) => s.rows).map((row) => [row.name, row.unit]));
  const edits = {};
  Object.entries(nutrientDailyDesired()).forEach(([name, entry]) => {
    if (!units[name] || !Array.isArray(entry?.custom)) return;
    entry.custom.forEach((end) => {
      const value = inReferenceUnit(name, entry, end, units[name]);
      if (value !== null || (entry[end] ?? null) === null) edits[name] = { ...edits[name], [end]: value };
    });
  });
  return edits;
}

// A saved entry's `amount` or `max` in `unit`, or null.
function inReferenceUnit(name, entry, end, unit) {
  if (!Number.isFinite(entry?.[end])) return null;
  const value = convertNutrientAmount(name, entry[end], entry.unit, unit);
  return value === null ? null : roundThousandth(value);
}

// A row with the user's own ends laid over the calculated ones.
function referenceRowInForce(row) {
  const edits = referenceEdits[row.name] || {};
  return { ...row, amount: row.amount, max: row.upper, ...edits, custom: Object.keys(edits) };
}

// What Save writes for a row, over whatever the list held: unit included, since the saved
// entry may use another. A `kind` the user changed stays.
function referenceDesiredEntry(row, previous) {
  const { amount, max, custom, unit, kind, upperOf } = referenceRowInForce(row);
  const { amount: oldAmount, max: oldMax, maxFrom, custom: oldCustom, ...kept } = previous || {};
  return {
    ...kept, unit, ...(amount === null ? {} : { amount }),
    ...(max === null ? {} : { max }), ...(max !== null && upperOf ? { maxFrom: upperOf } : {}),
    kind: kept.kind || kind, ...(custom.length ? { custom } : {}),
  };
}

function referenceReportLink({ title, href }, text) {
  return Object.assign(document.createElement('a'), { href, title, target: '_blank', rel: 'noopener', textContent: text });
}

const referenceEndsText = (ends) => desiredAmountText(ends, nutrientAmountText);

// The Saved and Ref cells and the boxes' warning, redrawn alone so typing keeps its place.
function refreshReferenceRow(tr, row, saved) {
  const inForce = referenceRowInForce(row);
  const entry = saved[row.name];
  const [savedCell, basisCell] = [tr.cells[3], tr.cells[5]];
  const amount = inReferenceUnit(row.name, entry, 'amount', row.unit);
  // A band's own settings are what the tiles and charts read.
  const ends = row.savedBand
    ? { amount: row.savedBand.min, max: row.savedBand.max }
    : { amount, max: inReferenceUnit(row.name, entry, 'max', row.unit), maxFrom: entry?.maxFrom };
  const cleared = !!entry && (entry.amount ?? null) === null;
  savedCell.textContent = withCommas(ends.amount !== null || cleared ? referenceEndsText(ends) || 'Off' : (entry ? `${entry.amount} ${entry.unit}` : ''));
  const same = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) < 1e-6);
  const unsaved = !same(ends.amount, inForce.amount) || !same(ends.max, inForce.max) || !same(amount, inForce.amount)
    || (entry?.custom ?? []).join() !== inForce.custom.join();
  savedCell.classList.toggle('reference-changed', (inForce.amount !== null || inForce.custom.length > 0) && unsaved);

  const basis = REFERENCE_BASIS_LABELS[row.basis] || row.basis;
  const calculated = row.amount === null ? '—' : referenceEndsText({ amount: row.amount, max: row.upper, maxFrom: row.upperOf });
  const basisText = withCommas(inForce.custom.length ? `Yours; ${basis} ${calculated}`
    : row.upperOf && row.upper !== null ? `${basis}; max ${DESIRED_MAX_FROM_LABELS[row.upperOf]} only` : basis);
  const report = referenceReportOf(row.name);
  basisCell.replaceChildren(report ? referenceReportLink(report, basisText) : basisText);

  // Over the published limit is the user's call, but never an unmarked one.
  const limit = row.kind === 'ceiling' ? row.amount : (row.upperOf ? null : row.upper);
  tr.querySelectorAll('input').forEach((input) => {
    const typed = input.dataset.end === 'max' ? inForce.max : inForce.amount;
    const publishedMax = input.dataset.end === 'max' ? row.upper : limit;
    const over = !row.fixed && publishedMax !== null && typed !== null && typed > publishedMax;
    input.classList.toggle('formula-out-of-band', over || input.dataset.invalid === 'true');
    const usual = input.dataset.end === 'max' ? row.upper : row.amount;
    const off = typed === null && usual !== null && !row.fixed;
    input.placeholder = off ? 'Off' : '';
    input.title = over ? `Above the published limit of ${publishedMax} ${row.unit}`
      : off ? `Not tracked. Type ${usual} for the calculated amount.` : '';
  });
}

function renderReferenceRow(row, saved) {
  const tr = document.createElement('tr');
  tr.dataset.nutrient = row.name;
  // A nutrient to stay under has no minimum: its amount is the maximum.
  const boxCell = (end, label) => {
    const td = document.createElement('td');
    const input = document.createElement('input');
    const inForce = () => { const value = referenceRowInForce(row)[end]; return value === null ? '' : String(value); };
    Object.assign(input, { type: 'text', inputMode: 'decimal', value: inForce(), readOnly: !!row.fixed });
    input.dataset.end = end;
    input.dataset.field = `${row.name} ${end}`;
    input.setAttribute('aria-label', `${row.label}, ${label}, ${row.unit}`);
    input.addEventListener('input', () => {
      const text = input.value.trim();
      const value = Number(text);
      const valid = text === '' || (Number.isFinite(value) && value >= 0);
      input.dataset.invalid = String(!valid);
      const { [end]: dropped, ...rest } = referenceEdits[row.name] || {};
      const calculated = end === 'max' ? row.upper : row.amount;
      // Cleared: that end is off until an amount is typed again.
      const typed = text === '' ? null : value;
      const edits = valid && typed !== calculated ? { ...rest, [end]: typed } : rest;
      if (Object.keys(edits).length) referenceEdits[row.name] = edits;
      else delete referenceEdits[row.name];
      clearFieldError('reference-status');
      refreshReferenceRow(tr, row, saved);
    });
    td.appendChild(input);
    return td;
  };
  const ceiling = row.kind === 'ceiling';
  tr.append(hoverNameCell(row.label, REFERENCE_NUTRIENT_NOTES[row.name]), ceiling ? makeCell('') : boxCell('amount', 'minimum'),
    boxCell(ceiling ? 'amount' : 'max', 'maximum'), makeCell(''), makeCell(row.unit), makeCell(''));
  refreshReferenceRow(tr, row, saved);
  return tr;
}

function renderReferenceIntakes() {
  showReferenceQuestions();
  const { profile, error } = readReferenceProfile();
  const tbody = document.getElementById('reference-body');
  const calculations = document.getElementById('reference-calculations');
  tbody.innerHTML = '';
  calculations.innerHTML = '';
  document.getElementById('reference-save-btn').disabled = !!error;
  if (error) {
    REFERENCE_TYPED_FIELDS.filter(({ id }) => !referenceTyped.has(id)).forEach(({ id }) => setComputedField(id, ''));
    tbody.appendChild(renderEmptyRow(6, error));
    return;
  }

  const result = computeReferenceIntakes(profile);
  // Read once: it re-parses a Setting on every call.
  const saved = nutrientDailyDesired();
  const macros = renderReferenceMacros(profile);
  referenceSections(macros.rows, result.sections).forEach((section) => {
    const heading = document.createElement('tr');
    heading.className = 'reference-group-row';
    const cell = makeCell(section.group);
    cell.colSpan = 6;
    heading.appendChild(cell);
    tbody.append(heading, ...section.rows.map((row) => renderReferenceRow(row, saved)));
  });

  appendLabelledRows(calculations, [
    ...macros.lines,
    ['Group', `${result.group.label}. Every amount not listed here is read straight from its column.`],
    ...result.sections.flatMap((s) => s.rows).filter((row) => row.working).map((row) => [row.label, row.working]),
    ...[...macros.notes, ...result.notes].map((note) => ['Note', note]),
  ]);
  // The table's boxes are new ones.
  syncUnsaved();
}

// The saved list with this profile's amounts laid over it. A nutrient without an amount here
// keeps what it has, unless its box was cleared.
function referenceDesiredJson(sections) {
  const desired = { ...nutrientDailyDesired() };
  sections.flatMap((s) => s.rows).forEach((row) => {
    const { amount, custom } = referenceRowInForce(row);
    if (amount !== null || custom.includes('amount')) desired[row.name] = referenceDesiredEntry(row, desired[row.name]);
  });
  return JSON.stringify(desired);
}

// The first box that can't be saved, in words, or null.
function referenceEditsError(sections) {
  const invalid = document.querySelector('#reference-body input[data-invalid="true"]');
  if (invalid) return `${invalid.getAttribute('aria-label')}: enter a number, 0 or more, or clear the box.`;
  const crossed = sections.flatMap((s) => s.rows).map(referenceRowInForce)
    .find((row) => row.custom.length && !row.upperOf && row.kind !== 'ceiling' && row.max !== null && row.amount > row.max);
  return crossed ? `${crossed.label}: the minimum (${crossed.amount}) is above the maximum (${crossed.max} ${crossed.unit}).` : null;
}

async function saveReferenceIntakes() {
  const { profile: typed, error } = readReferenceProfile();
  if (error) {
    showFieldError('reference-status', error);
    return;
  }
  const { profile, group, sections } = computeReferenceIntakes(typed);
  const editsError = referenceEditsError(sections);
  if (editsError) {
    showFieldError('reference-status', editsError);
    return;
  }
  const gapPct = formulaNumber('reference-gap-pct');
  if (!(gapPct !== null && gapPct >= 0 && gapPct <= 100)) {
    showFieldError('reference-status', 'Enter the low threshold as a % of the minimum, from 0 to 100.');
    return;
  }
  // One typed but not yet added goes in too.
  if (!referenceSupplementAdder.submit()) return;
  const supplements = readReferenceSupplements();
  if (supplements.error) {
    showFieldError('reference-status', supplements.error);
    return;
  }
  const { bands, rules, rows } = renderReferenceMacros(profile);
  const all = referenceSections(rows, sections);
  const values = { SEX: profile.sex, ...macroBandSettings(bands, rules), MICRONUTRIENT_DAILY_DESIRED_JSON: referenceDesiredJson(all), [NUTRIENT_GAP_KEY]: gapPct, ...supplements.values };
  if (profile.heightCm !== null) values.HEIGHT_CM = profile.heightCm;
  // As in Plan: a real birth date isn't swapped for one made from the same age.
  if (Math.floor(profile.age) !== ageFromBirthDate(getSettingString('BIRTH_DATE', null))) {
    values.BIRTH_DATE = birthDateForAge(Math.floor(profile.age));
  }
  // Blanked when cleared; a sheet that never had one gains no row.
  REFERENCE_TYPED_FIELDS.forEach(({ id, key, saved }) => {
    if (referenceTyped.has(id)) values[key] = formulaNumber(id);
    else if (saved() !== null) values[key] = '';
  });
  // Every choice on screen is saved, so Setting lists it; a hidden one only if the sheet has it.
  REFERENCE_CHOICES.forEach(({ key, id, field }) => {
    if (!document.getElementById(`${id}-row`).hidden || getSettingString(key, null) !== null) values[key] = profile[field];
  });

  clearFieldError('reference-status');
  try {
    await saveSettingValues(values);
    // The settings are already refreshed; Micronutrient Gaps and the charts follow them. The
    // boxes stay as typed: a body mass tried here is no reading.
    renderHealthCharts(physiqueAsHealthEntries());
    fillReferenceSupplements();
    renderReferenceIntakes();
    markReferenceSaved();
    const count = all.flatMap((s) => s.rows).filter((row) => referenceRowInForce(row).amount !== null).length;
    showToast(`Saved — ${count} desired daily amounts · ${group.label}`);
  } catch (err) {
    showFieldError('reference-status', err.message);
  }
}

function initReferenceIntakes() {
  renderExpression(document.getElementById('reference-expression'), REFERENCE_EXPRESSION);
  const sources = document.getElementById('reference-sources');
  appendLabelledRows(sources, REFERENCE_SOURCES, String);
  REFERENCE_REPORTS.forEach((report) => {
    const p = document.createElement('p');
    p.append(referenceReportLink(report, report.title));
    sources.appendChild(p);
  });
  const panel = document.getElementById('reference-intakes-panel');
  // Reseeded from the sheet each time the page opens, as Plan is.
  let wasCollapsed = true;
  const reseed = () => {
    const collapsed = panel.classList.contains('collapsed');
    if (wasCollapsed && !collapsed) openReferenceIntakes();
    wasCollapsed = collapsed;
  };
  new MutationObserver(reseed).observe(panel, { attributes: true, attributeFilter: ['class'] });
  reseed();

  ['reference-height', 'reference-age', 'reference-body-mass', ...MACRO_FORMULA_FIELDS.map((f) => f.inputId)].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderReferenceIntakes);
  });
  REFERENCE_TYPED_FIELDS.forEach(({ id }) => {
    const input = document.getElementById(id);
    input.addEventListener('input', () => {
      if (input.value.trim() === '') referenceTyped.delete(id);
      else referenceTyped.add(id);
      renderReferenceIntakes();
    });
    // Left empty: the calculated figure comes back.
    input.addEventListener('blur', () => { if (!referenceTyped.has(id)) setTimeout(renderReferenceIntakes); });
  });
  ['reference-sex', ...REFERENCE_CHOICES.map((choice) => choice.id)].forEach((id) => {
    document.getElementById(id).addEventListener('change', renderReferenceIntakes);
  });
  referenceSupplementAdder.setup();
  document.getElementById('reference-reset-btn').addEventListener('click', openReferenceIntakes);
  onAsyncClick('reference-save-btn', saveReferenceIntakes);
}
