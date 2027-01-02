// The 'all' range's start when nothing is logged yet: the last 4 weeks.
const HEALTH_METRICS_DAYS = 28;

function lastNDates(n) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (n - 1 - i));
    return isoFromDate(d);
  });
}

// Every ISO date from fromIso to toIso inclusive; empty on a missing, unparseable or
// inverted range, which callers read as "no data".
function datesInRange(fromIso, toIso) {
  if (!fromIso || !toIso) return [];
  const from = dateFromIso(fromIso);
  const to = dateFromIso(toIso);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return [];

  const dates = [];
  const cursor = new Date(from);
  while (cursor <= to) {
    dates.push(isoFromDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function renderHealthCharts(entries) {
  [renderTodayGlanceCards, renderBodyMassSpark, renderHealthProjectionChart]
    .forEach((render) => renderInBlock(HOME_PAGE, render.name, () => render(entries)));
  [
    renderHealthHeatmap, renderHealthBodyMassChart, renderHealthSafePaceChart, renderHealthIntakeChart,
    renderHealthProteinChart, renderHealthFiberChart, renderHealthFatChart, renderHealthCarbChart,
    renderHealthActivityChart, renderHealthSleepChart, renderHealthEnergyBalanceChart,
  ].forEach((render) => renderInBlock('chart', render.name, () => render(entries)));
}

// Each Rotation chart and its copies, on the pages they sit on.
function renderProteinRotations() {
  renderInBlock('chart', 'protein rotation', () => renderProteinRotationChart(healthDateRange()));
  renderInBlock('pantry', 'protein rotation', () => renderProteinRotationChart(healthDateRange(), 'nutrition', PROTEIN_ROTATION_NUTRITION_IDS));
}

function renderActivityRotations() {
  renderInBlock('chart', 'activity rotation', () => renderActivityRotationChart(healthDateRange()));
  renderInBlock('activity', 'activity rotation', () => renderActivityRotationChart(healthDateRange(), 'activity', ACTIVITY_ROTATION_ACTIVITY_IDS));
}

const isCalorieEntry = (e) => e.category === 'Calories' || e.category === 'Calories; Protein';
const isActivityEntry = (e) => e.category === 'Activity' || e.category === 'Activity; Calories';

// Text in a figure element.
function setMaskedText(id, text) {
  document.getElementById(id).textContent = withCommas(text);
}

// A Summary figure in its verdict's colour (verdictTone).
function setStatusValue(id, text, good = null) {
  const el = document.getElementById(id);
  setMaskedText(id, text);
  setTone(el, verdictTone(good));
}

// Today's actual-vs-desired for every Health Chart metric, in that panel's order.
function renderTodayGlanceCards(entries) {
  const todayEntries = entries.filter((e) => e.date === isoFromDate(new Date()));
  const addTo = (sum, value) => (sum ?? 0) + value;

  let calories = null;
  let protein = null;
  let fiber = null;
  let fat = null;
  let carb = null;
  let tefKcalToday = null;
  let sleepHours = null;
  let sleepBedMin = null;
  let sleepWakeMin = null;

  todayEntries.forEach((e) => {
    if (isCalorieEntry(e) && e.amount !== null) calories = addTo(calories, e.amount);
    if (e.category === 'Calories; Protein') {
      if (e.amount2 !== null) protein = addTo(protein, e.amount2);
      if (e.fiberG != null) fiber = addTo(fiber, e.fiberG);
      if (e.fatG != null) fat = addTo(fat, e.fatG);
      if (e.carbG != null) carb = addTo(carb, e.carbG);
      if (e.tefKcal != null) tefKcalToday = addTo(tefKcalToday, e.tefKcal);
    }
    if (e.category === 'Sleep' && e.amount !== null) {
      sleepHours = e.amount;
      sleepBedMin = e.sleepBedMin;
      sleepWakeMin = e.sleepWakeMin;
    }
  });

  const bodyMassKg = latestBodyMassKg(entries);

  // Burn by the same per-entry rule as the Activity/Calorie Balance charts, so they agree.
  const activityEntriesToday = todayEntries.filter(isActivityEntry);
  const activityKcal = activityEntriesToday.length
    ? Math.round(activityEntriesToday.reduce((sum, e) => sum + activityEntryKcal(e, bodyMassKg), 0))
    : null;

  // The Physical Activity chart's buckets, by description prefix ("Strength" or "Strength
  // Training"). Informational only, so uncoloured.
  ['cardio', 'neat', 'strength'].forEach((prefix) => {
    const matches = activityEntriesToday.filter((e) => e.description?.toLowerCase().startsWith(prefix));
    let text = '0 min (0 kcal)';
    if (matches.length) {
      const mins = Math.round(matches.reduce((sum, e) => sum + toActivityMinutes(e.amount, e.unit), 0));
      const kcal = Math.round(matches.reduce((sum, e) => sum + activityEntryKcal(e, bodyMassKg), 0));
      text = `${mins} min (${kcal > 0 ? '-' : ''}${kcal} kcal)`;
    }
    setMaskedText(`today-activity-${prefix}-value`, text);
  });

  const deprivationKcal = setStatusEnergyTile(entries, calories, activityKcal, tefKcalToday, sleepHours);

  // Whole grams, floored as the Log form's Total is, so neither claims a gram not fully there.
  const grams = Object.fromEntries(Object.entries({ protein, fiber, fat, carb }).map(([key, g]) => [key, g === null ? null : Math.floor(g)]));
  const tefKcal = calories === null ? null : Math.round(tefKcalToday ?? physiqueTefKcal(calories));
  const unmeasured = calories === null ? '0' : '—';
  document.getElementById('today-consumption').replaceChildren(
    ...consumptionFigures(entries, localIso(), { kcal: calories === null ? null : Math.round(calories), grams, tefKcal })
      .map((figure) => rangeBar({ ...figure, text: String(figure.amount ?? unmeasured) })),
  );

  renderSleepBars(document.getElementById('today-sleep'), localIso(), { bed: sleepBedMin, wake: sleepWakeMin, deprivationKcal });
  renderTodayMicronutrientGaps();
}

// The home page's card: the last 7 days' average.
function renderTodayMicronutrientGaps() {
  const box = document.getElementById('today-micro-gaps');
  if (!box || typeof aggregateMicronutrientIntake !== 'function') return;
  const { from, to } = healthRangeDates('1w');
  renderMicronutrientGaps(box, aggregateMicronutrientIntake(from, to, null, { openDay: true }), 'no logged days');
}

// Nutrients short of their desired amount in `data` (the Micronutrient tables' orange and red rows), as
// the tables' own bar and average / desired per day. Supplements included, via aggregateMicronutrientIntake.
function renderMicronutrientGaps(box, data, emptyText) {
  const gaps = data.nutrients.filter(nutrientIsGap);
  // Small amounts keep their decimals, large ones read as whole numbers.
  const fmt = (v) => (v >= 100 ? Math.round(v) : v >= 1 ? Math.round(v * 10) / 10 : Math.round(v * 1000) / 1000);
  box.innerHTML = '';
  const row = (label, text, tone, level = null) => {
    const div = document.createElement('div');
    div.className = 'widget-row';
    const name = document.createElement('span');
    name.textContent = label;
    const value = document.createElement('span');
    value.textContent = withCommas(text);
    if (tone) value.classList.add(tone);
    div.append(name, value);
    if (level) {
      name.after(level);
      div.classList.add('gap-row');
    }
    box.appendChild(div);
  };
  if (!data.daysLogged) return row('—', emptyText);
  if (!gaps.length) return row('None', 'all met', 'income');
  // In the desired amount's unit, largest shortfall first.
  gaps
    .map((n) => ({ n, perDay: convertNutrientAmount(n.name, n.perDay, n.unit, n.idealUnit) ?? n.perDay }))
    .sort((a, b) => a.perDay / a.n.ideal - b.perDay / b.n.ideal)
    .forEach(({ n, perDay }) => row(n.displayName, `${fmt(perDay)} / ${n.ideal} ${n.idealUnit}`, NUTRIENT_GAP_LEVELS[n.severity].tone, nutrientLevel(n)));
}

// The Summary card: today's energy balance, summing to the same dailyEnergyBalanceKcal the
// Calorie Balance chart plots. Returns today's Sleep Deprivation Effect, for the Sleep card.
function setStatusEnergyTile(entries, caloriesToday, activityKcalToday, tefKcalToday, sleepHoursToday) {
  const todayIso = isoFromDate(new Date());
  const heightCm = getSetting('HEIGHT_CM', null);
  // m, m_avg, BMI and m_d from today's stored Derived cell (health-physique.js); worked
  // out only for a day saved before that column existed.
  const stored = storedMassAsOf(todayIso);
  const bodyMassKg = stored?.m ?? latestBodyMassKg(entries);
  const planMassKg = planBodyMassKg(entries);
  const isCut = bodyMassHealthyIsDownward(entries);
  const band = isBalanceGoal() ? maintenanceBand(planMassKg) : null;

  // The latest reading, then m̄ (what every plan figure reads), against the healthy mass; the
  // reading's ± is the glycogen/water swing, within which it is water, not a miss.
  const healthyMassKg = getSetting('BODY_MASS_HEALTHY_KG', BODY_MASS_HEALTHY_KG_DEFAULT);
  const mBar = stored?.m_avg ?? planMassKg;
  const swingKg = glycogenSwingKg(bodyMassKg, heightCm, getSettingString('SEX', null));
  const swingText = swingKg === null ? '' : ` ± ${Math.round(swingKg * 10) / 10}`;
  // Δm (Changed Mass): the Body Mass chart's trend slope at the latest reading, in g/day.
  let changedGPerDay = massChangeGPerDay(stored);
  if (changedGPerDay === null) {
    const trendMap = computeBodyMassTrend(bodyMassByDateMap(
      entries.filter((e) => e.category === 'Body Mass' && e.amount !== null),
    ));
    const trendDates = [...trendMap.keys()].sort();
    changedGPerDay = trendDates.length
      ? computeBodyMassTrendSlopeGramsPerDay(trendMap).get(trendDates[trendDates.length - 1]) ?? null
      : null;
  }

  [['m', bodyMassKg, swingText], ['mbar', mBar, '']].forEach(([id, kg, swing]) => setStatusValue(
    `today-status-${id}-value`,
    kg !== null ? `${kg} / ${healthyMassKg}${swing} kg` : '—',
    kg !== null ? massVerdict(kg, isCut, band, changedGPerDay) : null,
  ));

  // BMI of m̄ against the healthy mass's BMI; needs only height.
  const bmi = stored?.BMI ?? (mBar !== null && heightCm !== null ? computeBmi(mBar, heightCm) : null);
  const healthyBmi = heightCm !== null ? computeBmi(healthyMassKg, heightCm) : null;
  const hasBmi = bmi !== null && healthyBmi !== null;
  setStatusValue(
    'today-status-bmi-value',
    hasBmi ? `${bmi} / ${healthyBmi} kg/m²` : '—',
    hasBmi ? massVerdict(mBar, isCut, band, changedGPerDay) : null,
  );

  // Plan's weekly fat loss per day, signed like Δm (a loss is negative).
  const desiredWeeklyLossKg = weeklyFatLossKgAt(planMassKg);
  const desiredGPerDay = desiredWeeklyLossKg !== null ? Math.round((-desiredWeeklyLossKg / 7) * 1000) : null;
  setStatusValue(
    'today-status-changed-mass-value',
    changedGPerDay !== null ? `${changedGPerDay}${desiredGPerDay !== null ? ` / ${desiredGPerDay}` : ''} g` : '—',
    massChangeVerdict(changedGPerDay, isCut, band, todayIso, planMassKg),
  );

  // Intake against desired (intakeGrade). Unlogged reads 0,
  // and neither it nor what follows from it (TEF, D) is judged.
  const ateToday = caloriesToday !== null;
  const intakeKcal = caloriesToday ?? 0;
  const calDesired = getCalorieDesired(entries);
  const intakeTone = ateToday ? intakeVerdict(intakeKcal, calDesired.kcal, todayIso) : null;
  setStatusValue(
    'today-status-intake-value',
    `${Math.round(intakeKcal)} / ${calDesired.kcal} kcal`,
    intakeTone,
  );

  // Activity, a burn signed negative; none logged reads 0.
  const actDesiredKcal = Math.round(getActivityDesiredKcal(bodyMassKg));
  const activityKcalSoFar = activityKcalToday ?? 0;
  setStatusValue(
    'today-status-activity-value',
    `${activityKcalSoFar > 0 ? '-' : ''}${activityKcalSoFar} / -${actDesiredKcal} kcal`,
    verdictOnDay(shareVerdict(activityKcalSoFar, actDesiredKcal), todayIso),
  );

  // Digestion (TEF): measured if logged, else the non-TEF share of intake (tefVerdict).
  const digKcal = tefKcalToday !== null
    ? Math.round(tefKcalToday)
    : Math.round(intakeKcal * (1 - tefDivisor()));
  const digDesired = Math.round(calDesired.kcal * (1 - tefDivisor()));
  setStatusValue(
    'today-status-digestion-value',
    `${-digKcal} / ${-digDesired} kcal`,
    ateToday ? verdictOnDay(tefVerdict(digKcal, digDesired, isCut), todayIso) : null,
  );

  // Balance and Δm run on Plan's selected BMR basis (from today's stored Derived cell);
  // the plain BMR only gates whether there is one.
  const sleepDesired = desiredSleepHoursOn(todayIso);
  const todayBmrFigures = bmrFiguresForDate(todayIso);
  const maintenanceKcal = pickBmrForBasis(todayBmrFigures, 'bmr');
  const bmrSelected = pickBmrForBasis(todayBmrFigures);
  let balanceKcal = null;
  let deprivationKcal = null;
  if (maintenanceKcal !== null) {
    ({ deprivationKcal, balance: balanceKcal } = dailyEnergyBalanceKcal(
      Math.round(intakeKcal), bmrSelected, activityKcalSoFar, digKcal, sleepHoursToday, sleepDesired,
    ));
  }

  // The selected BMR, named by its own key.
  const hasBmr = maintenanceKcal !== null && bmrSelected !== null;
  const bmrKey = selectedBmrKey(todayBmrFigures);
  document.getElementById('today-status-bmr-label').textContent = bmrKey;
  document.getElementById('today-status-bmr-row').title = BMR_DEFINITIONS[bmrKey] ?? '';
  setMaskedText('today-status-bmr-value', hasBmr ? `${-bmrSelected} kcal` : '—');

  // M = BMR + AEE, today's then desired, signed as expenditure.
  setMaskedText('today-status-maintenance-value', hasBmr
    ? `${-Math.round(bmrSelected + activityKcalSoFar)} / ${-Math.round(bmrSelected + actDesiredKcal)} kcal`
    : '—');

  // Sleep Deprivation Effect, against 0 (a full night costs nothing).
  setStatusValue(
    'today-status-deprivation-value',
    deprivationKcal !== null ? `${deprivationKcal} / 0 kcal` : '—',
    deprivationKcal !== null ? sleepDeprivationVerdict(deprivationKcal) : null,
  );

  const balanceDesiredKcal = desiredBalanceKcal(planMassKg);
  setStatusValue(
    'today-status-balance-value',
    balanceKcal !== null ? `${balanceKcal}${balanceDesiredKcal !== null ? ` / ${balanceDesiredKcal}` : ''} kcal` : '—',
    ateToday ? balanceOnDay(balanceVerdict(balanceKcal, balanceDesiredKcal, isCut), intakeTone, todayIso) : null,
  );

  // Δm′: today's Balance and its desire, both converted at the same kcal/kg.
  const toGrams = (kcal) => Math.round((kcal / GENERIC_KCAL_PER_KG_FAT) * 1000);
  const dmActual = balanceKcal !== null ? toGrams(balanceKcal) : null;
  const dmDesired = balanceDesiredKcal !== null ? toGrams(balanceDesiredKcal) : null;
  setMaskedText('today-status-deltam-value', dmActual !== null
    ? `${dmActual}${dmDesired !== null ? ` / ${dmDesired}` : ''} g`
    : '—');

  setMaskedText('today-status-eta-value', etaText(entries));
  return deprivationKcal;
}

// ETA: the plan's forecast (calcProjection), as on the Progress card. A day's Summary passes its
// date, for the forecast as it stood then, from that day's own m̄.
function etaText(entries, asOf = localIso()) {
  const planMassKg = asOf === localIso() ? planBodyMassKg(entries)
    : storedMassAsOf(asOf)?.m_avg ?? smoothedBodyMassKgOn(entries, asOf);
  const projection = calcProjection(entries, asOf, planMassKg);
  if (projection?.status === 'reached') return '0 days';
  if (projection?.status === 'balance') {
    return maintenanceBand(planMassKg)?.contains(storedMassAsOf(asOf)?.m_avg ?? planMassKg) ? 'In band' : 'Out of band';
  }
  if (projection?.status !== 'ok') return '—';
  const days = projection.daysToHealthy;
  return `${days} ${days === 1 ? 'day' : 'days'} (${shortYearDate(isoFromDate(projection.etaDate))})`;
}

// Each bar ends this far past its range's maximum, so the maximums line up.
const MACRO_BAR_HEADROOM = 1.25;

// A range bar (.macro-bar): `amount` over its desired `band`, in the colour of `tone`.
function paintRangeBar(bar, amount, band, tone, whole = 1) {
  const full = (band.max || whole) * MACRO_BAR_HEADROOM;
  const pct = (n) => `${Math.min(100, (n / full) * 100).toFixed(1)}%`;
  bar.dataset.tone = tone;
  Object.entries({ '--fill': pct(amount), '--from': pct(band.min), '--to': pct(band.max) })
    .forEach(([name, at]) => bar.style.setProperty(name, at));
}

// One row of bars: a short name, the painted `bar`, and its figures in the colour of `tone`.
function barRow({ name, title, bar, tone, value, divider }) {
  const row = document.createElement('div');
  row.className = `widget-row macro-row${divider ? ' widget-row-divider' : ''}`;
  const [label, figures] = [[name, ''], [value, tone || '']]
    .map(([textContent, className]) => Object.assign(document.createElement('span'), { textContent: withCommas(textContent), className }));
  row.title = withCommas(title);
  // Shown on the Log form only (style.css).
  row.dataset.mark = verdictMark(tone);
  row.append(label, bar, figures);
  return row;
}

// A bar of the amount (`text`) over its desired range. `full`: what fills it when that is 0;
// `digits`: the decimals of what is left; `divider`: a line below the row.
function rangeBar({ name, title, text, band, tone, unit, full, digits = 0, divider }) {
  const amount = Number(text.replaceAll(',', '')) || 0;
  const desired = formatProteinDesiredBand(band);
  const bar = Object.assign(document.createElement('span'), { className: 'macro-bar' });
  paintRangeBar(bar, amount, band, tone ?? 'under', full);
  const up = (n) => Math.ceil(Math.round(n * 10 ** digits * 100) / 100) / 10 ** digits;
  const goal = band.min === band.max ? 'target' : 'range';
  const left = amount < band.min ? `${up(band.min - amount)} ${unit} to the ${goal}`
    : amount > band.max ? `${up(amount - band.max)} ${unit} over the ${goal}` : `${goal === 'range' ? 'in' : 'on'} the ${goal}`;
  return barRow({ name, bar, tone, divider, title: `${title}: ${text} of ${desired} ${unit}, ${left}`, value: `${text} / ${desired} ${unit}` });
}

// What a day ate against its desired figures, in the breakdown's column order, for the home page's
// Consumption card and the Log form's, so both read the same. `kcal` and `tefKcal` are null on a
// day with nothing eaten; `tone` is null where there is nothing to judge.
function consumptionFigures(entries, date, { kcal, grams, tefKcal }) {
  const planMassKg = phaseMassKg(entries, date);
  const kcalDesired = getCalorieDesired(entries, planMassKg).kcal;
  const tefDesired = physiqueTefKcal(kcalDesired);
  const macros = macroBands(entries, grams, dayIsOpen(date));
  const exactly = (n) => ({ min: n, max: n });
  const macro = (key, name, title) => ({ name, title, amount: grams[key] ?? null, ...macros[key], unit: 'g' });
  return [
    { name: 'TEI', title: 'Total energy intake', amount: kcal, band: exactly(Math.round(kcalDesired)), tone: kcal === null ? null : intakeVerdict(kcal, kcalDesired, date), unit: 'kcal', divider: true },
    macro('protein', 'Pro', 'Protein'),
    macro('fiber', 'DF', 'Dietary fiber'),
    macro('fat', 'Fat', 'Fat'),
    { ...macro('carb', 'Crb', 'Carbohydrate'), divider: true },
    { name: 'TEF', title: 'Thermic effect of food', amount: tefKcal, band: exactly(tefDesired), tone: verdictTone(verdictOnDay(tefVerdict(tefKcal, tefDesired, bodyMassHealthyIsDownward(entries, planMassKg)), date)), unit: 'kcal' },
  ];
}

// Fixed lengths ending today (rangeStartDate, shared.js).
// Shared by Chart and Insight.
const HEALTH_RANGES = [
  { slug: '1w', label: '1w', name: 'Week', days: 7 },
  { slug: '1m', label: '1m', name: 'Month', months: 1 },
  { slug: '3m', label: '3m', name: '3 Months', months: 3 },
  { slug: '6m', label: '6m', name: '6 Months', months: 6 },
  { slug: '1y', label: '1y', name: 'Year', months: 12 },
  { slug: 'all', label: 'All', name: 'All' },
];
let healthRangeSlug = '1m';

// {from, to} for a range slug; All starts at the first logged Physique day.
function healthRangeDates(slug) {
  const range = HEALTH_RANGES.find((r) => r.slug === slug);
  const to = localIso();
  let from = rangeStartDate(range);
  if (!from) {
    const dates = physiqueAsHealthEntries().map((e) => e.date).filter(Boolean).sort();
    from = dates[0] || lastNDates(HEALTH_METRICS_DAYS)[0];
  }
  return { from, to };
}

// The one window every Health Chart plots, bar State Trend & Forecast's history.
function healthDateRange() {
  return healthRangeDates(healthRangeSlug);
}

// Every chart, Rotations included.
function redrawHealthCharts() {
  renderHealthCharts(physiqueAsHealthEntries());
  renderProteinRotations();
  renderActivityRotations();
}

// One range control for the panel; a change redraws every chart.
function initHealthRangeControl() {
  // The Rotation cards name the range, as their copies sit on pages without its buttons.
  const show = () => {
    renderRangeButtons('health-range', HEALTH_RANGES, healthRangeSlug, pick);
    const { name } = HEALTH_RANGES.find((r) => r.slug === healthRangeSlug);
    document.querySelectorAll('[data-health-range]').forEach((el) => { el.textContent = name; });
  };
  const pick = (slug) => {
    healthRangeSlug = slug;
    show();
    redrawHealthCharts();
  };
  show();
}

// The range's dates, clipped forward to this metric's first logged day so a chart doesn't
// open on empty days. An inverted range gives no days ("nothing to draw").
function healthWindowDates(matchingEntries) {
  const { from, to } = healthDateRange();
  const window = datesInRange(from, to);
  if (!window.length || matchingEntries.length === 0) return window;
  const earliest = matchingEntries.reduce((min, e) => (e.date < min ? e.date : min), matchingEntries[0].date);
  const start = earliest > window[0] ? earliest : window[0];
  return window.filter((d) => d >= start);
}

// The Calories/Calories; Protein rows the Caloric Intake chart is built from.
function calorieLogEntries(entries) {
  return entries.filter((e) => isCalorieEntry(e) && e.amount !== null);
}

// The one x-axis every dated Health chart plots on, from the first calorie log or
// body-mass reading in range, so their gridlines land on the same dates.
function healthCalorieChartDates(entries) {
  const bodyMassEntries = entries.filter((e) => e.category === 'Body Mass' && e.amount !== null);
  return healthWindowDates([...calorieLogEntries(entries), ...bodyMassEntries]);
}

// Down on a cut, up on a bulk; via getCalorieDesiredKind so this and Caloric Intake's
// max/min share one read of the healthy mass.
function bodyMassHealthyIsDownward(entries, massKg = planBodyMassKg(entries)) {
  return getCalorieDesiredKind(entries, massKg) === 'max';
}

// Boer 1984 (Am J Physiol 247:F632) lean body mass, regressed against measured lean mass.
// Kept as coefficients because Katch-McArdle BMR is 21.6 × this, and
// maintenanceAffineCoefficients needs the per-kg and fixed parts apart.
const BOER_LBM_COEFFICIENTS = {
  male: { perKg: 0.407, perCm: 0.267, constant: -19.2 },
  female: { perKg: 0.252, perCm: 0.473, constant: -48.3 },
};

function boerLeanBodyMassCoefficients(sex) {
  return sex === 'male' ? BOER_LBM_COEFFICIENTS.male : BOER_LBM_COEFFICIENTS.female;
}

function evaluateLbmCoefficients(c, bodyMassKg, heightCm) {
  return c.perKg * bodyMassKg + c.perCm * heightCm + c.constant;
}

function boerLeanBodyMassKg(bodyMassKg, heightCm, sex) {
  return evaluateLbmCoefficients(boerLeanBodyMassCoefficients(sex), bodyMassKg, heightCm);
}

// U.S. Navy body-fat %, Hodgdon & Beckett (1984), all in cm. Null when a log would be invalid.
function navyBodyFatPct(sex, heightCm, neckCm, waistCm, hipCm) {
  if (heightCm == null || neckCm == null || waistCm == null || (sex !== 'male' && hipCm == null)) return null;
  const girth = sex === 'male' ? waistCm - neckCm : waistCm + hipCm - neckCm;
  if (!(girth > 0) || !(heightCm > 0)) return null;
  const density = sex === 'male'
    ? 1.0324 - 0.19077 * Math.log10(girth) + 0.15456 * Math.log10(heightCm)
    : 1.29579 - 0.35004 * Math.log10(girth) + 0.22100 * Math.log10(heightCm);
  return 495 / density - 450;
}

// Which LBM the app runs on (Plan's Lean body mass choice): Boer, or U.S. Navy.
const LBM_FORMULA_KEY = 'LBM_FORMULA';

function lbmFormula() {
  return getSettingString(LBM_FORMULA_KEY, 'boer') === 'navy' ? 'navy' : 'boer';
}

// BF% off the saved girths, rounded as Plan's box shows it; null until they're saved.
function savedNavyBodyFatPct(heightCm, sex) {
  const pct = navyBodyFatPct(sex, heightCm, getSetting('NECK_CM', null), getSetting('WAIST_CM', null), getSetting('HIP_CM', null));
  return pct === null || !Number.isFinite(pct) ? null : Math.round(pct * 10) / 10;
}

// Both are affine in m (Navy's BF% doesn't depend on mass), so Katch stays affine either way.
// Navy falls back to Boer until its girths are on file.
function leanBodyMassCoefficients(sex, heightCm) {
  if (lbmFormula() === 'navy') {
    const bfPct = savedNavyBodyFatPct(heightCm, sex);
    if (bfPct !== null) return { perKg: 1 - bfPct / 100, perCm: 0, constant: 0, formula: 'navy', bfPct };
  }
  return { ...boerLeanBodyMassCoefficients(sex), formula: 'boer' };
}

function leanBodyMassKg(bodyMassKg, heightCm, sex) {
  return evaluateLbmCoefficients(leanBodyMassCoefficients(sex, heightCm), bodyMassKg, heightCm);
}

// Defaults of Plan's glycogen block (s, g_musc, g_liver, r).
const GLYCOGEN_SKELETAL_FRAC_DEFAULT = 45; // % of LBM
const GLYCOGEN_G_PER_KG_MUSCLE_DEFAULT = 14; // g glycogen / kg muscle
const GLYCOGEN_LIVER_G_DEFAULT = 100; // g
const GLYCOGEN_WATER_RATIO_DEFAULT = 3; // g H2O / g glycogen

// The swing every display uses: the saved GLYCOGEN_SWING_KG setting (it barely moves),
// else worked out from the given body.
const GLYCOGEN_SWING_KEY = 'GLYCOGEN_SWING_KG';

function glycogenSwingKg(bodyMassKg, heightCm, sex) {
  const saved = getSetting(GLYCOGEN_SWING_KEY, null);
  if (saved !== null && Number.isFinite(saved) && saved > 0) return saved;
  return computeGlycogenSwingKg(bodyMassKg, heightCm, sex);
}

// Saves the swing once, at the latest body-mass reading, when the setting doesn't exist yet
// (app.js, after Physique loads), so it's read rather than worked out from then on.
async function seedGlycogenSwingSetting() {
  if (getSetting(GLYCOGEN_SWING_KEY, null) !== null) return;
  const entries = physiqueAsHealthEntries();
  const swing = computeGlycogenSwingKg(latestBodyMassKg(entries), getSetting('HEIGHT_CM', null), getSettingString('SEX', null));
  if (swing === null) return;
  await saveSettingValues({ [GLYCOGEN_SWING_KEY]: Math.round(swing * 10) / 10 });
}

// ΔM_gly = (g_musc × m_musc + g_liver) water-bound at r, in kg, at Plan's defaults: the
// day-to-day swing glycogen and its water alone can explain.
function computeGlycogenSwingKg(bodyMassKg, heightCm, sex) {
  if (bodyMassKg === null || bodyMassKg === undefined || heightCm === null || heightCm === undefined) return null;
  const lbmKg = leanBodyMassKg(bodyMassKg, heightCm, sex);
  if (!Number.isFinite(lbmKg) || lbmKg <= 0) return null;
  const muscleKg = lbmKg * (GLYCOGEN_SKELETAL_FRAC_DEFAULT / 100);
  if (muscleKg <= 0) return null;
  const glycogenG = GLYCOGEN_G_PER_KG_MUSCLE_DEFAULT * muscleKg + GLYCOGEN_LIVER_G_DEFAULT;
  return (glycogenG * (1 + GLYCOGEN_WATER_RATIO_DEFAULT)) / 1000;
}

// Step candidates for macro gram axes; same max-gridlines guard as the kg axis.
const MACRO_G_TICK_STEPS = [5, 10, 25, 50, 100, 200, 500, 1000];
// A day is graded by r, the share of the desired change it made (1 the desired figure, 0
// none, below 0 the wrong way), on five steps. The L_p-day average's r lifts a day to one
// step under the week's grade, so one off day in a good week reads as a dip.
const DESIRED_GRADES = [
  { name: 'Beat desired', min: 1.1, color: '--chart-good-high' },
  { name: 'Desired met', min: 0.85, color: '--chart-good' },
  { name: 'Near desired', min: 0.6, color: '--chart-near' },
  { name: 'Short of desired', min: 0.3, color: '--chart-warn' },
  { name: 'Missed desired', min: -Infinity, color: '--chart-bad' },
];

function desiredGradeIndex(r) {
  if (r === null || r === undefined || !Number.isFinite(r)) return null;
  return DESIRED_GRADES.findIndex((g) => r >= g.min);
}

// {name, color} for a day's r and its week's, or null with no r to grade.
function desiredGrade(r, weekR = null) {
  const day = desiredGradeIndex(r);
  if (day === null) return null;
  const week = desiredGradeIndex(weekR);
  const grade = DESIRED_GRADES[week === null ? day : Math.min(day, week + 1)];
  return { name: grade.name, color: chartColor(grade.color) };
}

// desiredGrade's colour blended along the steps instead of fixed per step: each step's
// colour sits at its min (Missed at r = 0), and the week's lift raises r to that floor.
function desiredGradeBlend(r, weekR = null) {
  const week = desiredGradeIndex(weekR);
  const floor = week === null ? -Infinity : (DESIRED_GRADES[week + 1]?.min ?? -Infinity);
  const x = Math.max(r, floor);
  const stops = DESIRED_GRADES.map((g) => ({ at: Math.max(g.min, 0), color: chartColor(g.color) }));
  if (x >= stops[0].at) return stops[0].color;
  if (x <= 0) return stops[stops.length - 1].color;
  const i = stops.findIndex((s) => x >= s.at);
  return lerpHex(stops[i].color, stops[i - 1].color, (x - stops[i].at) / (stops[i - 1].at - stops[i].at));
}

// desiredGrade named by its step, coloured along the blend.
function desiredGradeBlended(r, weekR = null) {
  const grade = desiredGrade(r, weekR);
  return grade && { ...grade, color: desiredGradeBlend(r, weekR) };
}

// One legend entry for the series `name` the grades colour.
function desiredGradeLegend(name) {
  return legendGroup(name, DESIRED_GRADES.map((g) => ({ name: g.name, color: chartColor(g.color) })));
}

// Every judge of a day's intake (Log, Home, Insight, the charts) reads this one grade: too low or
// too high past Plan's limit (100%: never); between them dark green on the desired intake, lighter
// toward either limit. Today isn't over, so a low intake is only in progress.
const IN_PROGRESS_NAME = 'In progress';
const INTAKE_TONES = { 'Too low': 'too-low', 'On target': 'income', 'Too high': 'expense', [IN_PROGRESS_NAME]: 'still-short' };
const dayIsOpen = (date) => date >= isoFromDate(new Date());
const inProgressGrade = () => ({ name: IN_PROGRESS_NAME, color: chartColor('--chart-blue') });

function intakeGrade(kcal, desiredKcal, date) {
  const limit = intakeLowPct() / 100;
  if (intakeIsTooLow(kcal, desiredKcal, date)) return { name: 'Too low', color: chartColor('--chart-purple') };
  if (dayIsOpen(date) && kcal < desiredKcal * (1 - limit)) return inProgressGrade();
  if (limit < 1 && kcal > desiredKcal * (1 + limit)) return { name: 'Too high', color: chartColor('--chart-bad') };
  const off = limit ? Math.min(1, Math.abs(kcal / desiredKcal - 1) / limit) : 0;
  return { name: 'On target', color: lerpHex(chartColor('--chart-good-high'), chartColor('--chart-good-light'), off) };
}

// The same as a text's tone (verdictTone).
const intakeVerdict = (kcal, desiredKcal, date) => INTAKE_TONES[intakeGrade(kcal, desiredKcal, date).name];

// Its legend entries, and the hover line of a day past the limit.
function intakeLegend(grades) {
  const [dark, light] = ['--chart-good-high', '--chart-good-light'].map((c) => chartColor(c));
  return [
    { name: 'Too low', color: chartColor('--chart-purple') },
    { name: 'On target', color: `linear-gradient(to right, ${dark}, ${light})` },
    { name: 'Too high', color: chartColor('--chart-bad') },
    ...inProgressLegend(grades),
  ];
}
const intakeLimitText = ({ name }) => (name === 'Too low' || name === 'Too high'
  ? [`${name}: over ${intakeLowPct()}% ${name === 'Too low' ? 'under' : 'over'} the desired intake`] : []);

// A miss today can still be met, so it is in progress (blue) rather than missed.
const inProgressLegend = (grades) => (grades.some((g) => g?.name === IN_PROGRESS_NAME) ? [inProgressGrade()] : []);
const MET_GRADES = ['Beat desired', 'Desired met', 'Toward desired'];
const gradeOnDay = (grade, date) => (grade?.name && dayIsOpen(date) && !MET_GRADES.includes(grade.name) ? inProgressGrade() : grade);
const verdictOnDay = (good, date) => (good === null || good === true || !dayIsOpen(date) ? good : 'still-short');

// An amount to reach, as the charts grade it: green from Desired met, orange from Short, else red.
function shareVerdict(amount, desired) {
  if (!(desired > 0)) return true;
  const { name } = desiredGrade(amount / desired);
  return MET_GRADES.includes(name) ? true : name === 'Missed desired' ? false : 'caution';
}

// A day's balance can't read better than the intake behind it.
const balanceOnDay = (good, intakeTone, date) => (good === null || intakeTone === 'income' ? verdictOnDay(good, date) : intakeTone);

// A two-way target is met at the chart's 'Desired met' grade or better, so tiles and charts agree.
function withinTwoWay(deviationKcal) {
  const r = twoSidedDesiredR(deviationKcal);
  return r === null ? null : r >= DESIRED_GRADES.find((g) => g.name === 'Desired met').min;
}

// A figure's colour class: green, red, orange, purple (ate too little), blue (today, still short),
// grey (not scored). A verdict is true, false, null (plain) or one of these itself.
const VERDICT_TONES = ['income', 'expense', 'caution', 'too-low', 'still-short', 'neutral'];
const verdictTone = (good) => (good === null || typeof good === 'string' ? good : good ? 'income' : 'expense');

// The Log form's mark for a tone: met, partly met or too low, still short today, missed.
const verdictMark = (tone) => ({ income: '✅', caution: '⚠️', 'too-low': '⚠️', 'still-short': '⏳', expense: '❌' }[tone] ?? '');

function setTone(el, tone) {
  el.classList.remove(...VERDICT_TONES);
  if (tone) el.classList.add(tone);
}

// Losing on Fat loss: green at a safe pace; orange when flat (under the grades' Short step of the
// planned pace, either way) or above the weekly ceiling by the Beat step; red when gaining.
function fatLossPaceVerdict(gPerDay, kg) {
  if (gPerDay === null || gPerDay === undefined || !(kg > 0)) return null;
  const plannedKg = weeklyFatLossKgAt(kg);
  const plannedG = ((plannedKg > 0 ? plannedKg : weeklyFatLossKgFromPct(WEEKLY_FAT_LOSS_PCT_FLOOR, kg)) * 1000) / 7;
  const flat = DESIRED_GRADES.find((g) => g.name === 'Short of desired').min;
  const r = -gPerDay / plannedG;
  if (r <= -flat) return false;
  const pctPerWeek = (-gPerDay * 7) / 1000 / kg * 100;
  return r < flat || pctPerWeek > WEEKLY_FAT_LOSS_PCT_CEILING * DESIRED_GRADES[0].min ? 'caution' : true;
}

// A body mass: inside the maintenance band on a balance goal; on Fat loss, the pace until the
// healthy mass is reached; else on the goal's side of healthy.
function massVerdict(kg, isCut, band, gPerDay = null) {
  if (kg === null || kg === undefined) return null;
  if (isBalanceGoal()) return band ? band.contains(kg) : null;
  const healthyKg = getSetting('BODY_MASS_HEALTHY_KG', BODY_MASS_HEALTHY_KG_DEFAULT);
  if (bodyMassGoal() === 'fat-loss' && isCut && kg > healthyKg) return fatLossPaceVerdict(gPerDay, kg);
  return isCut ? kg <= healthyKg : kg >= healthyKg;
}

// The trend Δm (g/day): no drift on a balance goal (its slope is mostly water), else the goal's way.
function massChangeVerdict(gPerDay, isCut, band, todayIso, kg) {
  if (gPerDay === null || gPerDay === undefined) return null;
  if (isBalanceGoal()) return band ? detectDrift(storedMassByDate(), band, todayIso) === null : null;
  if (bodyMassGoal() === 'fat-loss' && isCut) return fatLossPaceVerdict(gPerDay, kg);
  return gPerDay === 0 ? null : (isCut ? gPerDay < 0 : gPerDay > 0);
}

// A day's balance: two-way off Fat loss; else its desire, short of it by no more than the
// intake tolerance (by sign without one).
function balanceVerdict(balanceKcal, desiredKcal, isCut) {
  if (balanceKcal === null || balanceKcal === undefined) return null;
  if (intakeIsTarget()) return withinTwoWay(balanceKcal - (desiredKcal ?? 0));
  const tol = intakeToleranceKcal();
  if (desiredKcal !== null) return isCut ? balanceKcal <= desiredKcal + tol : balanceKcal >= desiredKcal - tol;
  return isCut ? balanceKcal < 0 : balanceKcal > 0;
}

// Each macro's desired band and the colour of `grams` ({ protein, fiber, fat, carb }) against it, as the
// Consumption cards have them: over the band is still met, but for carbohydrate, which is a cap
// and only grey while under. On an `open` day anything under is still short. No colour where there
// is no amount.
function macroBands(entries, grams, open = false) {
  const bands = { protein: getProteinDesiredBandG, fiber: getFiberDesiredBandG, fat: getFatDesiredBandG, carb: getCarbDesiredBandG };
  return Object.fromEntries(Object.entries(bands).map(([key, bandOf]) => {
    const band = bandOf(entries);
    const g = grams[key] ?? null;
    const met = g !== null && (key === 'carb' ? withinDesiredBand(g, band) : g >= band.min);
    return [key, { band, tone: g === null ? null : met ? 'income' : g >= band.min ? 'expense' : open ? 'still-short' : key === 'carb' ? 'neutral' : 'expense' }];
  }));
}

// TEF: at or over its desire is always good, as food that costs more to digest. Under it, a miss on
// a cut; off Fat loss only past the intake tolerance, in intake terms (TEF = f × intake).
function tefVerdict(tefKcal, desiredKcal, isCut) {
  if (tefKcal === null || tefKcal === undefined) return null;
  if (tefKcal >= desiredKcal) return true;
  if (intakeIsTarget()) return withinTwoWay((tefKcal - desiredKcal) / (1 - tefDivisor()));
  return !isCut;
}

// Caloric Intake's axis (health-chart-intake.js): headroom over the logged range, with a
// floor so near-identical days don't sit flush against the top.
const CALORIE_AXIS_PAD_FRACTION = 0.15;
const CALORIE_AXIS_MIN_PAD_KCAL = 120;
// Rounds the top to readable ticks (1,650 rather than 1,663).
const CALORIE_AXIS_STEP_KCAL = 50;
// Coarser, so a desired figure that widens the axis holds it still as it moves.
const CALORIE_AXIS_DESIRED_STEP_KCAL = 250;

// From 0 kcal, framed on what was logged, not the desired figure, so the ruler doesn't
// move with what it measures. Widened, never re-padded, when a desired cap lies beyond it.
function calorieAxisBounds(loggedValues, desiredValues) {
  // Falls back to 0 when every entry is hidden.
  const framing = loggedValues.length ? loggedValues : desiredValues.length ? desiredValues : [0];
  const lo = Math.min(...framing);
  const hi = Math.max(...framing);
  const pad = Math.max(CALORIE_AXIS_MIN_PAD_KCAL, (hi - lo) * CALORIE_AXIS_PAD_FRACTION);

  const roundUp = (v, step) => Math.ceil(v / step) * step;

  return {
    min: 0,
    max: Math.max(roundUp(hi + pad, CALORIE_AXIS_STEP_KCAL), roundUp(Math.max(0, ...desiredValues), CALORIE_AXIS_DESIRED_STEP_KCAL)),
  };
}

function lerpHex(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const rgb = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${rgb.join(',')})`;
}

// Black or white, whichever reads better on a #rrggbb or rgb() colour (WCAG contrast, 4.5:1 or more).
function readableTextOn(color) {
  const rgb = color.startsWith('#') ? hexToRgb(color) : color.match(/\d+/g).map(Number);
  const [r, g, b] = rgb.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff';
}

// Dot radius that shrinks with the range, like bar width: at most 80% of a day's slot.
const POINT_RADIUS_SLOT_FRACTION = 0.4;

function fitPointRadius(maxRadius) {
  return (ctx) => {
    const chart = ctx.chart;
    const width = chart.chartArea ? chart.chartArea.width : chart.width;
    const slot = width / Math.max(1, chart.data.labels.length);
    return Math.max(1, Math.min(maxRadius, slot * POINT_RADIUS_SLOT_FRACTION));
  };
}

// Border thins with the dot so small dots keep their colour.
function fitPointBorderWidth(maxRadius, maxBorder) {
  const radius = fitPointRadius(maxRadius);
  return (ctx) => Math.min(maxBorder, radius(ctx) / 3);
}

// ~100 steps/min is walking pace; WORKOUT_STEPS_PER_MIN overrides it everywhere at once.
// Defined here, not in health-activity-estimator.js, because this file loads first.
const WORKOUT_STEPS_PER_MIN_DEFAULT = 100;

// Steps and timed entries onto one scale, in minutes.
function toActivityMinutes(amount, unit) {
  const u = (unit || '').toLowerCase().trim();
  if (u === 'steps' || u === 'step') {
    return Math.round(amount / getSetting('WORKOUT_STEPS_PER_MIN', WORKOUT_STEPS_PER_MIN_DEFAULT));
  }
  if (u === 'hr' || u === 'hour' || u === 'hours') return Math.round(amount * 60);
  return amount; // 'min' or unknown — use as-is
}

// bodyMassKg / heightM², to one decimal.
function computeBmi(bodyMassKg, heightCm) {
  const heightM = heightCm / 100;
  return Math.round((bodyMassKg / (heightM * heightM)) * 10) / 10;
}

// The inverse: the body mass a BMI implies at this height (Plan's healthy-BMI box).
function bodyMassKgFromBmi(bmi, heightCm) {
  const heightM = heightCm / 100;
  return Math.round(bmi * heightM * heightM * 10) / 10;
}

// The one healthy BMI band: Plan's verdict on a chosen healthy mass, and the green the Body
// Mass chart shades (BMI_HEALTHY_BAND). Both ends matter, so underweight is flagged too.
const BMI_HEALTHY_MIN = 20;
const BMI_HEALTHY_MAX = 25;

function bmiVerdict(bmi) {
  if (bmi < 16) return { text: 'severely underweight', outside: true };
  if (bmi < BMI_HEALTHY_MIN) return { text: 'underweight', outside: true };
  if (bmi <= BMI_HEALTHY_MAX) return { text: `in the healthy ${BMI_HEALTHY_MIN}–${BMI_HEALTHY_MAX} band`, outside: false };
  if (bmi < 30) return { text: 'overweight', outside: true };
  if (bmi < 35) return { text: 'obese (class I)', outside: true };
  return { text: 'obese (class II+)', outside: true };
}

// The latest body mass on or before each date, so every day has one for its BMR; days
// before the first reading take that first reading.
function carryForwardBodyMassByDate(bodyMassByDate, dates) {
  const weighInDates = [...bodyMassByDate.keys()].sort();
  if (weighInDates.length === 0) return new Map();

  const carried = new Map();
  let next = 0;
  let current = bodyMassByDate.get(weighInDates[0]);
  dates.forEach((date) => {
    while (next < weighInDates.length && weighInDates[next] <= date) {
      current = bodyMassByDate.get(weighInDates[next]);
      next += 1;
    }
    carried.set(date, current);
  });
  return carried;
}

// The sign carries the meaning (deficit vs surplus), so a positive figure shows its +.
function withExplicitSign(value) {
  return value > 0 ? `+${value}` : String(value);
}

// The daily deficit Plan's D implies, signed negative for a deficit; null at zero or unset.
// Via calorieDesiredDetail (sleep-adjusted) with a full profile, so it matches the real
// desired intake; else the plain weekly rate at this body mass.
function desiredBalanceKcal(bodyMassKg) {
  const detail = calorieDesiredDetail(bodyMassKg);
  if (detail !== null) return -Math.round(detail.deficit);
  const weeklyKg = weeklyFatLossKgAt(bodyMassKg);
  if (weeklyKg === null || weeklyKg === 0) return null;
  return -Math.round((weeklyKg * GENERIC_KCAL_PER_KG_FAT) / 7);
}

// One body mass per logged date, same-day readings averaged.
function bodyMassByDateMap(bodyMassEntries) {
  const sums = new Map();
  bodyMassEntries.forEach((e) => {
    const cur = sums.get(e.date) || { sum: 0, count: 0 };
    cur.sum += e.amount;
    cur.count += 1;
    sums.set(e.date, cur);
  });
  return new Map([...sums].map(([date, { sum, count }]) => [date, sum / count]));
}
