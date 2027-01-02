// --- The phase history ---------------------------------------------------------

// The phase in the form: `from`, the start it is saved under (null before there is any), and `add`
// for a new one, still a copy of that phase.
let planPhaseEdit = { from: null, add: false };

// Runs fn with the settings of the phase in the form. Not across an await.
function withPlanPhase(fn) {
  const phase = phaseList().find(({ start }) => start === planPhaseEdit.from);
  return phase ? withPhase(phase, fn) : fn();
}

// The last day of the phase in the form once the next one has started; null while it runs or is new.
function planPhaseLastDay() {
  if (planPhaseEdit.add || !planPhaseEdit.from) return null;
  return endedPhaseLastDay(planPhaseEdit.from);
}

function endedPhaseLastDay(start) {
  const next = phaseList().find((phase) => phase.start > start);
  return next && next.start <= localIso() ? isoDatePlusDays(next.start, -1) : null;
}

// The log as the phase in the form saw it: nothing after its last day.
function planHealthEntries() {
  const last = planPhaseLastDay();
  const entries = physiqueAsHealthEntries();
  return last === null ? entries : entries.filter((e) => e.date <= last);
}

function renderPhaseHistory() {
  const phases = phaseList();
  const entries = physiqueAsHealthEntries();
  document.getElementById('phase-history').querySelector('.table-responsive').hidden = !phases.length;
  document.getElementById('phase-history-body').replaceChildren(...phases.toReversed().map((phase) => {
    const tr = document.createElement('tr');
    const last = endedPhaseLastDay(phase.start);
    const kcal = withPhase(phase, () => getCalorieDesiredKcal(entries, last === null ? undefined : phaseMassKg(entries, last)));
    const actions = document.createElement('td');
    actions.append(
      makeRowActionButton({ emoji: '✏️', title: 'Edit', onClick: () => editPlanPhase({ from: phase.start, add: false }) }),
      makeRowActionButton({ emoji: '🗑️', title: 'Delete', onClick: () => deletePhase(phase) }),
    );
    actions.lastChild.disabled = phases.length < 2;
    tr.classList.toggle('today-row', phase.start === planPhaseEdit.from && !planPhaseEdit.add);
    tr.append(makeCell(shortYearDate(phase.start)), makeCell(BODY_MASS_GOAL_LABELS[withPhase(phase, bodyMassGoal)]), makeCell(String(Math.round(kcal))), actions);
    return tr;
  }));
  document.getElementById('formula-phase-state').textContent = planPhaseEdit.add ? 'new' : '';
}

function editPlanPhase(edit) {
  planPhaseEdit = edit;
  loadPlanForm();
}

async function deletePhase({ start }) {
  await confirmAndDelete(`Delete the phase from ${shortYearDate(start)}? Its days go to the phase before it, or to the next one if it is the first.`, async () => {
    await saveSettingValues({}, { from: start, remove: true });
    renderHealthCharts(physiqueAsHealthEntries());
    if (planPhaseEdit.from === start) openFormulaPlayground();
    else renderPhaseHistory();
    showToast('Deleted');
  });
}

// --- The form -----------------------------------------------------------------

// τ, s and f, while none is saved, from their L_p-day logged averages ending yesterday. A box with
// no history is left as is, never blanked: all three are needed to compute Eᵢₙ.
function seedLoggedAverageFields(healthEntries, periodDays) {
  const bodyMassKg = formulaBodyMassKg();
  const unsaved = (key) => withPlanPhase(() => getSetting(key, null)) === null;

  const avgSleep = trailingSleepHours(healthEntries, periodDays);
  if (avgSleep !== null && unsaved('PLAN_SLEEP_HOURS')) document.getElementById('formula-plan-sleep-hours').value = Math.round(avgSleep * 10) / 10;

  // No m̄ yet means no kcal → minutes conversion.
  const avgActivityKcal = bodyMassKg ? trailingActivityKcal(healthEntries, bodyMassKg, periodDays) : null;
  const avgActivityMin = avgActivityKcal !== null ? activityMinutesFromKcal(avgActivityKcal, bodyMassKg) : null;
  if (avgActivityMin !== null && unsaved('ACTIVITY_DESIRED_MIN')) document.getElementById('formula-activity-min').value = Math.round(avgActivityMin);

  const avgTefPct = trailingTefPercent(healthEntries, periodDays);
  if (avgTefPct !== null && unsaved(TEF_PERCENT_KEY)) document.getElementById('formula-tef-pct').value = Math.round(avgTefPct * 10) / 10;
}

function loadFormulaInputsFromSettings() {
  ALL_FORMULA_FIELDS.forEach((field) => {
    document.getElementById(field.inputId).value = formulaFieldValue(field);
  });
  // m is the latest reading; m̄ is the charts' own average, over the L_p just loaded.
  const healthEntries = planHealthEntries();
  document.getElementById('formula-phase-start').value = planPhaseEdit.add || !planPhaseEdit.from ? localIso() : planPhaseEdit.from;
  document.getElementById('formula-body-mass').value = latestBodyMassKg(healthEntries) ?? PLAN_PROFILE_DEFAULTS.bodyMassKg;
  const periodDays = periodInputValue('formula-cal-period-days', bodyMassSmoothingDays());
  document.getElementById('formula-body-mass-smooth').value =
    smoothedBodyMassKg(healthEntries, periodDays) ?? PLAN_PROFILE_DEFAULTS.smoothBodyMassKg;
  // After m̄, which τ's seed reads off its box. A phase that has ended shows what it had.
  if (planPhaseLastDay() === null) seedLoggedAverageFields(healthEntries, periodDays);
  document.getElementById('formula-height').value = getSetting('HEIGHT_CM', null) ?? PLAN_PROFILE_DEFAULTS.heightCm;
  document.getElementById('formula-age').value = ageFromBirthDate(getSettingString('BIRTH_DATE', null)) ?? PLAN_PROFILE_DEFAULTS.age;
  // The formulas need one of the two; unset falls back to male.
  const sex = getSettingString('SEX', null);
  document.getElementById('formula-sex').value = sex === 'female' ? 'female' : 'male';
  // Eᵢₙ is seeded; t isn't. A pinned intake
  // wins, so opening Plan can't replace it; otherwise the plan's own figure.
  const pinnedEin = pinnedCalorieDesiredKcal();
  if (pinnedEin !== null) {
    document.getElementById('formula-ein').value = pinnedEin;
  } else {
    // With no history or profile yet: the default mass, then the default intake.
    const seedDetail = calorieDesiredDetail(planBodyMassKg(healthEntries) ?? PLAN_PROFILE_DEFAULTS.smoothBodyMassKg);
    document.getElementById('formula-ein').value = Math.round(seedDetail?.kcal ?? CALORIE_DESIRED_KCAL_DEFAULT);
  }
  loadRateFields();
}

// Δm and Δm% as the phase keeps them: Lean gain's own %, else Fat loss's kilograms, with the %
// only when pinned (the render derives it otherwise).
function loadRateFields() {
  const goal = planGoal();
  const field = FORMULA_FIELDS.find(({ key }) => key === 'WEEKLY_FAT_LOSS_KG');
  // A balance goal's Δm is blank until one is typed; its own correction then shows in gray.
  const box = document.getElementById(field.inputId);
  box.value = isBalancePlanGoal() ? getSetting(BALANCE_RATE_KEY, '') : formulaFieldValue(field);
  box.placeholder = '';
  const pctBox = document.getElementById('formula-weekly-loss-pct');
  pctBox.placeholder = '';
  if (isBalancePlanGoal()) {
    weeklyLossKnownField = 'kg';
    return;
  }
  const pct = goal === 'lean-gain' ? leanGainWeeklyPct() : pinnedWeeklyFatLossPct();
  if (pct !== null) pctBox.value = pct;
  if (goal === 'lean-gain') weeklyLossKnownField = 'pct';
  // Calories computes Eᵢₙ from Δm, so a pinned intake sets the Δm that gives it back.
  const pinnedEin = pinnedCalorieDesiredKcal();
  if (pinnedEin !== null && currentSolveFor() === 'EIN' && goal === 'fat-loss') seedLossFromIntake(pinnedEin);
}

// The rate rows in the goal's words: Δm%, Δm, D.
const GOAL_RATE_NAMES = {
  'fat-loss': ['weekly fat loss, as a share of body mass', 'weekly fat loss', 'daily energy deficit'],
  'lean-gain': ['weekly gain, as a share of body mass', 'weekly gain', 'daily energy surplus'],
  balance: ['weekly loss, as a share of body mass', 'weekly loss (− is a gain)', 'daily energy deficit (− is a surplus)'],
};
const GOAL_RATE_TITLES = {
  'lean-gain': [
    'How fast to gain. 0.25–0.5% of body mass a week suits novice to intermediate lifters (Iraki et al. 2019); faster adds mostly fat. Needs resistance training.',
    'How fast to gain, in kilograms: type it here or as a % above; the other follows. The scale counts lean and fat mass together.',
    'What the gain takes above maintenance: D = Δm × ρ / 7. An estimate: ρ is fat\'s energy density, and lean tissue holds less.',
  ],
  balance: [
    'How fast you want to change, as a share of body mass: 0 holds, above 0 loses, below 0 gains. Type it here or in kilograms below; the other follows.',
    'How fast you want to change: 0 holds, above 0 loses, below 0 gains. It stays as typed. Blank: the gray figure, which eases back to the target body mass.',
    'What Δm takes off maintenance: D = Δm × ρ / 7.',
  ],
};
const GOAL_RATE_IDS = ['formula-weekly-loss-pct', 'formula-weekly-loss', 'formula-deficit'];
let fatLossRateTitles = null;

// Shows only what the picked goal uses, in its own words.
function applyGoal() {
  const goal = planGoal();
  document.querySelectorAll('#health-plan-panel [data-goal]').forEach((el) => { el.hidden = el.dataset.goal !== goal; });
  // Adaptation is a deficit's; elsewhere it counts only when picked as the plan's BMR.
  const adapts = goal === 'fat-loss' || checkedRadioValue('formula-bmr-formula') === 'bmr_adp';
  document.querySelectorAll('#health-plan-panel [data-adaptation]').forEach((el) => { el.hidden = !adapts; });
  const rows = GOAL_RATE_IDS.map((id) => document.getElementById(id).closest('.formula-row'));
  fatLossRateTitles ??= rows.map((row) => row.title);
  const kind = GOAL_RATE_NAMES[goal] ? goal : 'balance';
  rows.forEach((row, i) => {
    row.querySelector('.formula-name').textContent = GOAL_RATE_NAMES[kind][i];
    row.title = (GOAL_RATE_TITLES[kind] ?? fatLossRateTitles)[i];
  });
}

// The Δm whose plan is `einKcal`, from the boxes as loaded: the deficit it leaves, over a kilogram's.
function seedLossFromIntake(einKcal) {
  const { preview, bodyMassKg } = readFormulaInputs();
  const perKg = withFormulaOverrides(
    { ...planLeanOverrides(), ...preview, WEEKLY_FAT_LOSS_KG: 1 }, () => calorieDesiredDetail(bodyMassKg),
  );
  if (perKg === null) return;
  const kg = (perKg.bmr + perKg.activityKcal - einKcal * perKg.tefDivisor) / perKg.deficit;
  if (Number.isFinite(kg)) document.getElementById('formula-weekly-loss').value = String(Math.round(kg * 10000) / 10000);
}

// What Solve for was at the last save. A sheet without it: the % when that is what's pinned.
const SOLVE_FOR_KEY = 'PLAN_SOLVE_FOR';
function savedSolveFor() {
  const pctPinned = pinnedWeeklyFatLossPct() !== null;
  // The other goals have no mass to reach and no fat-loss %.
  if (bodyMassGoal() !== 'fat-loss') return getSettingString(SOLVE_FOR_KEY, 'EIN') === 'TAU' ? 'TAU' : 'EIN';
  const saved = getSettingString(SOLVE_FOR_KEY, pctPinned ? 'FIXED_PCT' : 'EIN');
  // The % is only kept while it is pinned.
  if (saved === 'FIXED_PCT' && !pctPinned) return 'EIN';
  return FORMULA_COMPUTED_IDS[saved] || isDualSolveMode(saved) ? saved : 'EIN';
}

// Plan opens on today's phase.
function openFormulaPlayground() {
  editPlanPhase({ from: phaseToday()?.start ?? null, add: false });
}

function loadPlanForm() {
  withPlanPhase(fillPlanForm);
  renderPhaseHistory();
  markPlanSaved();
}

// Boxes only tried out here: 💾 leaves the reading and its average to the log, and MET to Activity.
const PLAN_TRIAL_IDS = ['formula-body-mass', 'formula-body-mass-smooth', 'formula-met'];
// A second unit of a saved box, which it only changes with.
const PLAN_UNIT_OF = {
  'formula-healthy-bmi': 'formula-healthy', 'formula-activity-kcal': 'formula-activity-min', 'formula-tef': 'formula-tef-pct',
};

function markPlanSaved() {
  const changed = (id) => fieldChanged('health-plan-panel', document.getElementById(id));
  markSaved('health-plan-panel', {
    exempt: ({ id }) => {
      if (PLAN_TRIAL_IDS.includes(id)) return true;
      const rate = weeklyLossPctIsTyped() ? 'formula-weekly-loss-pct' : 'formula-weekly-loss';
      const savedAs = ['formula-weekly-loss-pct', 'formula-weekly-loss'].includes(id) ? rate : PLAN_UNIT_OF[id];
      return Boolean(savedAs) && !changed(savedAs);
    },
  });
}

function fillPlanForm() {
  clearFieldError('formula-status');
  const pctPinned = pinnedWeeklyFatLossPct() !== null;
  // Each open starts fresh: every pair's known is whichever the sheet stores.
  dualKnownField.TAU = 'ein';
  weeklyLossKnownField = pctPinned ? 'pct' : 'kg';
  healthyMassKnownField = 'kg';
  activityKnownField = 'min';
  tefKnownField = 'pct';
  const check = (name, value) => { document.querySelector(`input[name="${name}"][value="${value}"]`).checked = true; };
  // The radios show what's saved; Save keeps the two pins exclusive.
  check('formula-pin-mode', pctPinned ? 'pct' : (pinnedCalorieDesiredKcal() !== null ? 'intake' : 'deficit'));
  check('formula-activity-pin-mode', pinnedActivityDesiredKcal() !== null ? 'calorie' : 'time');
  // The saved equation, or the saved basis layered on it.
  lastExplicitBmrFormula = bmrFormula();
  check('formula-bmr-formula', BMR_BASIS_RADIO_VALUES.includes(bmrBasis()) ? bmrBasis() : bmrFormula());
  check('formula-lbm-formula', lbmFormula());
  check('formula-goal-mode', bodyMassGoal());
  applyGoal();
  const solveFor = savedSolveFor();
  // Healthy body mass is solved from t, which isn't saved: the saved plan gives it first.
  const modes = solveFor === 'HEALTHY_MASS' ? ['EIN', solveFor] : [solveFor];
  check('formula-solve-for', modes[0]); // the load reads it
  loadFormulaInputsFromSettings();
  modes.forEach((mode) => {
    check('formula-solve-for', mode);
    applySolveForMode(mode);
    renderFormulaPreview();
  });
}

// Eᵢₙ as shown, typed or computed, so a pin is exactly the number on screen.
function formulaEinKcal() {
  const shown = evaluateNumberExpression(document.getElementById('formula-ein').value.trim());
  return (shown !== null && shown > 0) ? Math.round(shown) : null;
}

// What Save writes to the phase in the form, or null when a box stops it.
function readPlanForm() {
  const { overrides, invalid, bodyMassKg } = readFormulaInputs();
  if (invalid.length) return null;
  const start = document.getElementById('formula-phase-start').value;
  if (!start) {
    showFieldError('formula-status', 'Pick the date this phase starts.');
    return null;
  }

  // Pin the intake, the % or the deficit; each excludes the others. Pinning the deficit
  // blanks both keys, leaving WEEKLY_FAT_LOSS_KG in force. A key is only written when it
  // changes, so an unpinned sheet gains no blank rows.
  const goalMode = planGoal();
  const pinMode = goalMode === 'fat-loss' ? currentPinMode() : null; // the pins are Fat loss's
  const pinned = pinMode === 'intake';
  const pctPinned = pinMode === 'pct';
  const einKcal = formulaEinKcal();
  if (pinned && einKcal === null) {
    showFieldError('formula-status', "Can't pin a daily intake while TEI has no value — fill the other inputs in first, or pin the deficit instead.");
    return null;
  }
  const pctToPin = formulaNumber('formula-weekly-loss-pct');
  const goalChanged = goalMode !== bodyMassGoal();
  if (pctPinned && pctToPin === null) {
    showFieldError('formula-status', "Can't pin a fat-loss percentage while Δm% has no value — it needs a body mass and a weekly rate, or pin the deficit instead.");
    return null;
  }
  // Off Fat loss, Δm is the goal's own and the pins don't apply: Fat loss's saved ones are kept.
  if (goalMode === 'fat-loss') {
    if (pinned || pinnedCalorieDesiredKcal() !== null) {
      overrides[CALORIE_DESIRED_PIN_KEY] = pinned ? einKcal : '';
    }
    if (pctPinned || pinnedWeeklyFatLossPct() !== null) {
      overrides[WEEKLY_FAT_LOSS_PCT_PIN_KEY] = pctPinned ? pctToPin : '';
    }
    // A surplus is Lean gain's job; under Fat loss it would turn the cap into a floor.
    const lossInForce = pctPinned ? pctToPin : overrides.WEEKLY_FAT_LOSS_KG;
    if (lossInForce != null && lossInForce <= 0) {
      showFieldError('formula-status', 'Fat loss needs a weekly fat loss above 0 — pick Lean gain for a surplus.');
      return null;
    }
  }
  // Written once a goal other than Fat loss is picked, so a Fat loss sheet gains no row.
  if (goalMode !== 'fat-loss' || getSettingString(BODY_MASS_GOAL_MODE_KEY, null) !== null) {
    Object.assign(overrides, planGoalOverrides(bodyMassKg));
  }

  overrides[SOLVE_FOR_KEY] = currentSolveFor();

  // Activity: pin the burn the typed τ implies, or blank it so τ is held.
  const activityPinned = checkedRadioValue('formula-activity-pin-mode') === 'calorie';
  const activityKcalToPin = activityPinned
    ? Math.round(withFormulaOverrides(overrides, () => activityDesiredKcal(bodyMassKg)))
    : null;
  if (activityPinned || pinnedActivityDesiredKcal() !== null) {
    overrides[ACTIVITY_DESIRED_PIN_KEY] = activityPinned ? activityKcalToPin : '';
  }

  // The DRI page's protein, fiber, fat and carbohydrate follow this plan, on its saved rules.
  const macroRules = savedMacroRules();
  const bands = computeMacroBands({
    goal: goalMode, rules: macroRules, bodyMassKg,
    lbmKg: savedReferenceLbmKg() ?? readPlanLbm()?.lbmKg ?? null,
    einKcal: savedReferenceTeiKcal() ?? einKcal,
  });
  Object.assign(overrides, macroBandSettings(bands, macroRules, goalMode), macroDesiredList(bands));

  // Adaptation and girths: only boxes holding a number.
  [...ADAPT_FORMULA_FIELDS, ...NAVY_FORMULA_FIELDS].forEach((field) => {
    const value = formulaNumber(field.inputId);
    if (value !== null) overrides[field.key] = value;
  });

  // The BMR_cal window only; each day's BMR_cal lives in Physique's Derived column.
  const calibration = planBmrCalibration();
  if (calibration) {
    overrides[BMR_CALIBRATION_PERIOD_COUNT_KEY] = calibration.periodCount;
    overrides[BMR_CALIBRATION_PERIOD_DAYS_KEY] = calibration.periodDays;
  }
  Object.assign(overrides, planBmrCalLimit(), planIntakeLow());
  // The MET box is a preview-only what-if; the Activity sheet's Walk row is its home.
  delete overrides[ACTIVITY_MET_PREVIEW_KEY];
  // Plan's ΔM_gly becomes the swing every display reads (GLYCOGEN_SWING_KG); not at an ended phase's mass.
  const swing = planPhaseLastDay() === null ? readGlycogenSwingFormula() : null;
  if (swing) overrides[GLYCOGEN_SWING_KEY] = swing.swingKg;

  return { overrides, start, goalMode, goalChanged, pinned, pctPinned, pctToPin, einKcal, activityPinned, activityKcalToPin, calibration };
}

// A box's number (sums allowed); null when it is blank or not one.
function typedNumber(box) {
  const raw = box.value.trim();
  return raw === '' ? null : evaluateNumberExpression(raw);
}

// Some of the plan's values saved from another page (Setting → Sleep, Activity), with the
// macronutrients' grams beside them when they move the desired intake, as Plan's own Save has them.
function withMacroTargets(values, preview = {}) {
  const entries = physiqueAsHealthEntries();
  const bodyMassKg = planBodyMassKg(entries);
  const kcalNow = getCalorieDesired(entries).kcal;
  return withFormulaOverrides({ ...values, ...preview }, () => {
    const { kcal } = getCalorieDesired(entries);
    if (kcal === kcalNow || bodyMassKg === null || getSetting('PROTEIN_DESIRED_G_MIN', null) === null) return values;
    const { heightCm, sex } = bmrProfileFromSettings();
    const rules = savedMacroRules();
    const bands = computeMacroBands({
      rules, bodyMassKg,
      lbmKg: savedReferenceLbmKg() ?? (heightCm === null ? null : bmrLeanBodyMassKg(bodyMassKg, heightCm, sex)),
      einKcal: savedReferenceTeiKcal() ?? kcal,
    });
    return { ...values, ...macroBandSettings(bands, rules), ...macroDesiredList(bands) };
  });
}

// The desired list with the bands' grams in it, as a setting to save.
function macroDesiredList(bands) {
  const patch = Object.fromEntries(bands.filter((b) => b.values)
    .map(({ nutrient, values }) => [nutrient, { amount: values.minG, max: values.maxG }]));
  return Object.keys(patch).length ? { MICRONUTRIENT_DAILY_DESIRED_JSON: patchMicronutrientDailyDesiredAmounts(patch) } : {};
}

async function saveFormulaSettings() {
  const plan = withPlanPhase(readPlanForm);
  if (!plan) return;
  const { overrides, start, goalMode, goalChanged, pinned, pctPinned, pctToPin, einKcal, activityPinned, activityKcalToPin, calibration } = plan;

  const saveBtn = document.getElementById('formula-save-btn');
  const statusEl = document.getElementById('formula-status');
  saveBtn.disabled = true;
  Motion.iconBusy(saveBtn);
  clearFieldError('formula-status');
  statusEl.classList.remove('status-ok');

  try {
    const { from, add } = planPhaseEdit;
    await saveSettingValues(overrides, { from, start, add });
    planPhaseEdit = { from: start, add: false };
    // The settings are already refreshed; re-render so everything agrees with them.
    renderHealthCharts(physiqueAsHealthEntries());
    withPlanPhase(loadFormulaInputsFromSettings);
    applySolveForMode(currentSolveFor());
    renderFormulaPreview();
    renderPhaseHistory();
    markPlanSaved();
    statusEl.classList.add('status-ok');
    // One short line of what is set here; the macronutrients are DRI's.
    const tefSaved = formulaNumber('formula-tef-pct');
    const notes = [
      pinned ? `Intake pinned at ${einKcal} kcal` : null,
      pctPinned && !pinned ? `Fat loss pinned at ${pctToPin}%/week` : null,
      goalChanged ? `Goal: ${BODY_MASS_GOAL_LABELS[goalMode]}` : null,
      activityPinned ? `Activity pinned at ${activityKcalToPin} kcal/day` : null,
      `BMR: ${currentBmrFormula() === 'katch' ? 'Katch-McArdle' : 'Mifflin-St Jeor'}`,
      tefSaved ? `TEF ${tefSaved}%` : null,
      !calibration ? null : calibration.result.ok
        ? `BMR_cal ${calibration.result.bmrCal} kcal/day`
        : 'BMR_cal unchanged',
    ].filter(Boolean);
    showToast(`Saved — ${notes.join(' · ')}`);
  } catch (err) {
    showFieldError('formula-status', err.message);
  } finally {
    saveBtn.disabled = false;
    Motion.iconSettle(saveBtn);
  }
}

function initFormulaPlayground() {
  renderExpression(document.getElementById('formula-expression'), FORMULA_EXPRESSION);
  // Reseeds from the sheet each time the Health Plan block is expanded.
  const panel = document.getElementById('health-plan-panel');
  let wasCollapsed = true;
  new MutationObserver(() => {
    const collapsed = panel.classList.contains('collapsed');
    if (wasCollapsed && !collapsed) openFormulaPlayground();
    wasCollapsed = collapsed;
  }).observe(panel, { attributes: true, attributeFilter: ['class'] });

  // A typed m becomes m̄, the mass every formula runs at.
  document.getElementById('formula-body-mass').addEventListener('input', (event) => {
    if (!event.target.value) return;
    document.getElementById('formula-body-mass-smooth').value = event.target.value;
    renderFormulaPreview();
  });
  // A typed L_p re-averages m̄, τ, s and f; registered first so the render reads them.
  document.getElementById('formula-cal-period-days').addEventListener('input', () => {
    const days = periodInputValue('formula-cal-period-days', bodyMassSmoothingDays());
    const healthEntries = planHealthEntries();
    document.getElementById('formula-body-mass-smooth').value =
      smoothedBodyMassKg(healthEntries, days) ?? '';
    if (planPhaseLastDay() === null) seedLoggedAverageFields(healthEntries, days);
  });

  // Δm, m_g, τ and f are wired with their unit pairs below, which record the known first.
  const pairedIds = ['formula-weekly-loss', 'formula-healthy', 'formula-activity-min', 'formula-tef-pct'];
  [...ALL_FORMULA_FIELDS.map((f) => f.inputId).filter((id) => !pairedIds.includes(id)),
    'formula-body-mass-smooth', 'formula-height', 'formula-age',
    'formula-glycogen-skeletal-frac', 'formula-glycogen-per-kg-muscle', 'formula-glycogen-liver',
    'formula-glycogen-water-ratio'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderFormulaPreview);
  });
  document.getElementById('formula-sex').addEventListener('change', renderFormulaPreview);
  document.querySelectorAll('input[name="formula-lbm-formula"]').forEach((radio) => {
    radio.addEventListener('change', renderFormulaPreview);
  });

  // An equation pick is remembered for any basis later layered on it.
  document.querySelectorAll('input[name="formula-bmr-formula"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      clearFieldError('formula-status');
      const value = checkedRadioValue('formula-bmr-formula');
      if (!BMR_BASIS_RADIO_VALUES.includes(value)) lastExplicitBmrFormula = value;
      applyGoal();
      renderFormulaPreview();
    });
  });

  // Typing Eᵢₙ or t makes it TAU's known; other modes have no choice to record.
  const markDualKnown = (field) => {
    const mode = currentSolveFor();
    if (isDualSolveMode(mode)) {
      dualKnownField[mode] = field;
      applySolveForMode(mode);
    }
  };
  // Typing either box of a unit pair makes it the known. Readonly boxes fire no input,
  // so no mode check is needed.
  [
    ['formula-weekly-loss', () => { weeklyLossKnownField = 'kg'; }],
    ['formula-weekly-loss-pct', () => { weeklyLossKnownField = 'pct'; }],
    ['formula-healthy', () => { healthyMassKnownField = 'kg'; }],
    ['formula-healthy-bmi', () => { healthyMassKnownField = 'bmi'; }],
    ['formula-activity-min', () => { activityKnownField = 'min'; }],
    ['formula-activity-kcal', () => { activityKnownField = 'kcal'; }],
    ['formula-tef-pct', () => { tefKnownField = 'pct'; }],
    ['formula-tef', () => { tefKnownField = 'kcal'; }],
    ['formula-ein', () => markDualKnown('ein')],
    ['formula-days', () => markDualKnown('days')],
  ].forEach(([id, markKnown]) => {
    document.getElementById(id).addEventListener('input', () => {
      markKnown();
      renderFormulaPreview();
    });
  });

  // The date is t in another unit. 'change', since a date is complete only once picked.
  document.getElementById('formula-eta').addEventListener('change', (event) => {
    if (event.target.readOnly || !event.target.value) return;
    markDualKnown('days');
    document.getElementById('formula-days').value = String(daysFromTodayIso(event.target.value));
    renderFormulaPreview();
  });

  document.querySelectorAll('input[name="formula-solve-for"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      // FIXED_PCT holds the %, so it pins it too and the save matches the preview.
      if (currentSolveFor() === 'FIXED_PCT') {
        document.querySelector('input[name="formula-pin-mode"][value="pct"]').checked = true;
      }
      applySolveForMode(currentSolveFor());
      clearFieldError('formula-status');
      renderFormulaPreview();
    });
  });

  // A goal starts on its own rate and calories; Fat loss comes back as it was saved.
  document.querySelectorAll('input[name="formula-goal-mode"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      const pctHeld = planGoal() === 'fat-loss' && currentPinMode() === 'pct' && withPlanPhase(pinnedWeeklyFatLossPct) !== null;
      document.querySelector(`input[name="formula-solve-for"][value="${pctHeld ? 'FIXED_PCT' : 'EIN'}"]`).checked = true;
      dualKnownField.TAU = 'ein';
      weeklyLossKnownField = pctHeld ? 'pct' : 'kg';
      applyGoal();
      withPlanPhase(loadRateFields);
      applySolveForMode(currentSolveFor());
      clearFieldError('formula-status');
      renderFormulaPreview();
    });
  });

  // A % pin changes the journey t is measured along and makes the % the known.
  document.querySelectorAll('input[name="formula-pin-mode"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      if (currentPinMode() === 'pct') weeklyLossKnownField = 'pct';
      clearFieldError('formula-status');
      renderFormulaPreview();
    });
  });

  document.getElementById('phase-add-btn').addEventListener('click', () => editPlanPhase({ from: phaseToday()?.start ?? null, add: phaseList().length > 0 }));
  document.getElementById('formula-reset-btn').addEventListener('click', () => {
    withPlanPhase(loadFormulaInputsFromSettings);
    clearFieldError('formula-status');
    renderFormulaPreview();
  });
  document.getElementById('formula-save-btn').addEventListener('click', saveFormulaSettings);
}
