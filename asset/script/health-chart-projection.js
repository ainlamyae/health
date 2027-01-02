// Body-Mass State Trend & Forecast chart (Health Chart), plus its progress meters and
// forecast notes. Shared helpers live in health-chart.js.

let healthProjectionChart = null;

// A meter mark every 2 kg, and every 4 weeks, from the first reading.
const PROJECTION_METER_MARK_KG = 2;
const PROJECTION_METER_MARK_DAYS = 28;
const PROJECTION_AXIS_PAD_FRACTION = 0.08;

// Maintenance and Recomposition: today's mass and m̄ ± its SD, over one bar: the glycogen band, the
// lowest to the highest reading of the rolling window, and the desired mass. Red outside the band.
const MASS_BAND_MAX_PAD = 0.6; // of the swing, how far past each end the bar can reach
const MASS_BAND_ONE_LABEL_PCT = 20; // closer than this, the lowest and highest share a label
function renderMassBand(entries) {
  const $id = (id) => document.getElementById(`mass-band${id}`);
  const round1 = (v) => Math.round(v * 10) / 10;
  const todayIso = isoFromDate(new Date());
  const last = entries.filter((e) => e.category === 'Body Mass' && e.amount !== null)
    .sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  const band = maintenanceBand(last?.amount ?? null);
  const stored = storedMassAsOf(todayIso);
  const mBar = stored?.m_avg ?? planBodyMassKg(entries);
  const heightCm = getSetting('HEIGHT_CM', null);
  const sdKg = bodyMassSdKg(entries);
  const average = $id('-average');

  $id('-latest-label').textContent = !last || last.date === todayIso ? 'Today' : `Latest, ${wordDate(new Date(`${last.date}T12:00:00`))}`;
  $id('-latest').textContent = last ? `${round1(last.amount)} kg` : '—';
  average.textContent = Number.isFinite(mBar) ? `${round1(mBar)}${sdKg === null ? '' : ` ± ${sdKg}`} kg` : '—';
  average.classList.toggle('danger', band !== null && Number.isFinite(mBar) && !band.contains(mBar));
  // The BMI of the rolling average.
  const bmi = stored?.BMI ?? (Number.isFinite(mBar) && heightCm !== null ? computeBmi(mBar, heightCm) : null);
  $id('-bmi').textContent = bmi === null ? '—' : `${bmi} kg/m²`;
  $id('-bmi-row').title = `BMI at the rolling average${band && heightCm !== null ? `; ${computeBmi(band.centreKg, heightCm)} kg/m² at the healthy body mass` : ''}`;
  const inBand = band ? daysInBand(storedMassByDate(), band, todayIso) : 0;
  const daysText = document.getElementById('progress-band-days');
  daysText.textContent = band && Number.isFinite(mBar) ? (inBand ? `${inBand} ${inBand === 1 ? 'day' : 'days'} in band` : 'out of band') : '';
  daysText.title = 'How long the rolling average has stayed inside the glycogen band';
  $id('-min').textContent = `min ${band ? round1(band.lowKg) : '—'}`;
  $id('-max').textContent = `${band ? round1(band.highKg) : '—'} max`;
  $id('-desired').textContent = band ? `${round1(band.centreKg)}` : '—';

  const readings = band ? rollingReadingsKg(entries) : [];
  const [lowest, highest] = readings.length ? [Math.min(...readings), Math.max(...readings)] : [null, null];
  const pad = band ? band.swingKg * MASS_BAND_MAX_PAD : 0;
  const from = band ? Math.max(Math.min(band.lowKg, lowest ?? Infinity), band.lowKg - pad) : 0;
  const to = band ? Math.min(Math.max(band.highKg, highest ?? -Infinity), band.highKg + pad) : 1;
  const pct = (kg) => Math.max(0, Math.min(100, ((kg - from) / (to - from)) * 100));
  const place = (el, lowKg, highKg) => {
    el.hidden = !(highKg >= lowKg);
    el.style.setProperty('--from', pct(lowKg));
    el.style.setProperty('--to', pct(highKg));
  };
  const [swing, range, below, above] = $id('').querySelectorAll('.mass-band-swing, .mass-band-range');
  [swing, range, below, above].forEach((el) => { el.hidden = true; });
  const marks = [['-min', band?.lowKg], ['-desired', band?.centreKg], ['-max', band?.highKg]];
  if (band) {
    place(swing, band.lowKg, band.highKg);
    swing.title = `Glycogen band: ${round1(band.centreKg)} ± ${round1(band.swingKg)} kg`;
  }
  const [lowLabel, highLabel] = [$id('-lowest'), $id('-highest')];
  [lowLabel, highLabel].forEach((el) => { el.textContent = ''; });
  if (lowest !== null) {
    const text = `Lowest to highest reading in the rolling window: ${round1(lowest)}-${round1(highest)} kg`;
    place(range, Math.max(lowest, band.lowKg), Math.min(highest, band.highKg));
    if (lowest < band.lowKg) place(below, lowest, Math.min(highest, band.lowKg));
    if (highest > band.highKg) place(above, Math.max(lowest, band.highKg), highest);
    [range, below, above, lowLabel, highLabel].forEach((el) => { el.title = text; });
    if (pct(highest) - pct(lowest) < MASS_BAND_ONE_LABEL_PCT) {
      lowLabel.textContent = round1(lowest) === round1(highest) ? `${round1(lowest)}` : `${round1(lowest)}-${round1(highest)}`;
      marks.push(['-lowest', (lowest + highest) / 2]);
    } else {
      lowLabel.textContent = `${round1(lowest)}`;
      highLabel.textContent = `${round1(highest)}`;
      marks.push(['-lowest', lowest], ['-highest', highest]);
    }
  }
  marks.forEach(([id, kg]) => $id(id).style.setProperty('--at', band ? pct(kg) : { '-min': 0, '-desired': 50, '-max': 100 }[id]));
  $id('').style.setProperty('--desired', band ? pct(band.centreKg) : 50);
}

function renderHealthProjectionChart(entries) {
  const ctx = document.getElementById('health-projection-chart');

  const meterWrap = document.getElementById('body-mass-progress-meter');
  const meterFill = document.getElementById('body-mass-progress-meter-fill');
  const meterCallout = document.getElementById('body-mass-progress-meter-callout');
  const meterDone = document.getElementById('body-mass-progress-meter-done');
  const meterRemaining = document.getElementById('body-mass-progress-meter-remaining');
  const meterHealthy = document.getElementById('body-mass-progress-meter-healthy');
  const meterDoneLabel = document.getElementById('body-mass-progress-meter-done-label');
  const meterRemainingLabel = document.getElementById('body-mass-progress-meter-remaining-label');
  const timeElapsedLabel = document.getElementById('time-progress-meter-elapsed-label');
  const timeRemainingLabel = document.getElementById('time-progress-meter-remaining-label');
  const timeWrap = document.getElementById('time-progress-meter');
  const timeElapsed = document.getElementById('time-progress-meter-elapsed');
  const timeRemaining = document.getElementById('time-progress-meter-remaining');
  const timeEta = document.getElementById('time-progress-meter-eta');
  const [meterTrack, timeTrack] = document.querySelectorAll('.body-mass-progress-meter-track');
  const meterToday = document.getElementById('body-mass-progress-meter-today');
  const etaEl = document.getElementById('body-mass-projection-eta');
  const plateauNote = document.getElementById('body-mass-plateau-note');
  const showText = (el, text) => { el.textContent = text; };
  const round1 = (v) => Math.round(v * 10) / 10;
  const dayCount = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
  const setMeter = (wrap, track, pct, markStep) => {
    wrap.style.setProperty('--meter-pct', `${pct}`);
    track.style.setProperty('--mark-step', `${markStep}`);
  };

  // Never hidden, so the card doesn't pop in late: reset to "—".
  [meterWrap, timeWrap].forEach((wrap) => {
    wrap.style.removeProperty('--fill-pct');
    wrap.style.setProperty('--meter-pct', '0');
  });
  [meterTrack, timeTrack].forEach((track) => track.style.removeProperty('--mark-step'));
  [meterFill, meterCallout, meterDone, meterRemaining].forEach((el) => el.classList.remove('danger'));
  [meterDone, meterRemaining, timeElapsed, timeRemaining].forEach((el) => { el.textContent = '—'; });
  [meterCallout, meterHealthy, timeEta, etaEl, plateauNote].forEach((el) => { el.textContent = ''; });
  plateauNote.classList.remove('warning');
  // The goal's own words from the first day, before there are readings to fill them.
  const goal = bodyMassGoal();
  document.getElementById('progress-title').textContent = `Progress (${BODY_MASS_GOAL_LABELS[goal]})`;
  meterDoneLabel.textContent = goal === 'fat-loss' ? 'lost' : 'gaining';
  meterRemainingLabel.textContent = goal === 'fat-loss' ? 'left' : 'target rate';
  timeElapsedLabel.textContent = isBalanceGoal() ? 'weeks in range' : 'elapsed';
  timeRemainingLabel.textContent = 'ahead';
  meterWrap.classList.remove('is-band');
  meterToday.hidden = true;
  document.getElementById('progress-band-days').textContent = '';
  document.getElementById('mass-band').hidden = !isBalanceGoal();
  meterWrap.classList.toggle('is-mass-band', isBalanceGoal());
  if (isBalanceGoal()) renderMassBand(entries);
  timeWrap.hidden = goal === 'lean-gain' || goal === 'maintenance';
  timeRemaining.parentElement.hidden = isBalanceGoal();

  const bodyMassEntries = entries
    .filter((e) => e.category === 'Body Mass' && e.amount !== null)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (bodyMassEntries.length < 2) return;

  const firstDate = bodyMassEntries[0].date;
  const startBodyMass = bodyMassEntries[0].amount;
  const lastBodyMass = bodyMassEntries[bodyMassEntries.length - 1].amount;

  const proj = calcProjection(entries);
  if (!proj) return;

  const todayIso = isoFromDate(new Date());
  const heightCm = getSetting('HEIGHT_CM', null);
  const sex = getSettingString('SEX', null);
  const swingKg = glycogenSwingKg(lastBodyMass, heightCm, sex);

  const bodyMassHealthy = getSetting('BODY_MASS_HEALTHY_KG', BODY_MASS_HEALTHY_KG_DEFAULT);
  const bodyMassByDate = bodyMassByDateMap(bodyMassEntries);
  const trendMap = computeBodyMassTrend(bodyMassByDate);
  // m̄ as the Log form reads it: today's stored m_avg, else worked out.
  const mBar = storedMassAsOf(todayIso)?.m_avg ?? planBodyMassKg(entries);
  const clampPct = (v) => Math.max(0, Math.min(100, v));
  // The latest reading's diamond; past an end of the bar it isn't drawn.
  const showToday = (pct) => {
    meterToday.hidden = !(pct >= 0 && pct <= 100);
    meterToday.style.left = `${pct}%`;
    meterToday.title = `Latest reading: ${lastBodyMass} kg`;
  };
  const totalDelta = startBodyMass - bodyMassHealthy;
  const isBalance = proj.status === 'balance';
  const isLeanGain = proj.status === 'lean-gain';
  const band = isBalance ? maintenanceBand(lastBodyMass) : null;

  // Lost and left by m̄, the mass the ETA counts down, not the day's reading.
  const currentKg = Number.isFinite(mBar) ? mBar : lastBodyMass;
  const showCallout = () => showText(meterCallout, `${round1(currentKg)} kg`);

  // The way it really went; the goal's way when it hasn't moved.
  if (!isBalance && !isLeanGain && Math.abs(totalDelta) >= BODY_MASS_AT_HEALTHY_TOLERANCE_KG) {
    const lostKg = round1(startBodyMass - currentKg);
    showText(meterDone, `${Math.abs(lostKg)} kg`);
    meterDoneLabel.textContent = (lostKg || totalDelta) > 0 ? 'lost' : 'gained';
  }

  if (isBalance) {
    // The bar itself is renderMassBand's.
    if (band !== null && Number.isFinite(mBar)) {
      const { weeks, held } = maintenanceWeeksInBand(storedMassByDate(), band, todayIso);
      if (weeks) {
        setMeter(timeWrap, timeTrack, (held / weeks) * 100, 100 / weeks);
        timeWrap.style.setProperty('--fill-pct', '100');
        showText(timeElapsed, `${held} of ${weeks === BAND_WEEKS ? 'the last ' : ''}${weeks}`);
      }
      if (!band.contains(mBar)) showText(etaEl, `Outside the maintenance band — intake target adjusted toward ${round1(band.centreKg)} kg`);
    }
  } else if (isLeanGain) {
    // No target mass, so the scale checks only the rate: m̄'s change over MASS_CHANGE_SPAN_DAYS
    // as %/week, a dot on 0 to 2× LEAN_GAIN_WEEKLY_PCT.
    const targetPct = leanGainWeeklyPct();
    const change = storedMassChange(storedMassByDate(), todayIso);
    showText(meterRemaining, `${targetPct}%/week`);
    if (change === null || !Number.isFinite(mBar)) {
      showText(etaEl, `The measured rate needs ${MASS_CHANGE_SPAN_DAYS} days of readings`);
    } else if (targetPct > 0) {
      const actualPct = weeklyFatLossPct((change.changeKg * 7) / change.days, mBar);
      meterWrap.classList.add('is-band');
      setMeter(meterWrap, meterTrack, clampPct((actualPct / (2 * targetPct)) * 100), 50);
      meterWrap.style.setProperty('--fill-pct', `${Math.round(Math.max(0, 1 - Math.abs(actualPct - targetPct) / targetPct) * 100)}`);
      showCallout();
      meterDoneLabel.textContent = actualPct >= 0 ? 'gaining' : 'losing';
      showText(meterDone, `${Math.abs(actualPct)}%/week`);
      meterDone.classList.toggle('danger', actualPct < 0 || actualPct > 2 * targetPct);
    }
  } else if (Math.abs(totalDelta) >= BODY_MASS_AT_HEALTHY_TOLERANCE_KG) {
    // First reading to healthy, whatever the status: "wrong direction" in the danger colour.
    const journeyPct = (kg) => ((startBodyMass - kg) / totalDelta) * 100;
    const pct = clampPct(journeyPct(currentKg));
    const isWrongDirection = proj.status === 'wrong-direction';

    setMeter(meterWrap, meterTrack, pct, (PROJECTION_METER_MARK_KG / Math.abs(totalDelta)) * 100);
    meterFill.classList.toggle('danger', isWrongDirection);
    if (!isWrongDirection) meterWrap.style.setProperty('--fill-pct', `${Math.round(pct)}`);

    showCallout();
    showToday(journeyPct(lastBodyMass));
    meterCallout.classList.toggle('danger', isWrongDirection);

    showText(meterRemaining, `${round1(Math.abs(currentKg - bodyMassHealthy))} kg`);
    meterRemaining.classList.toggle('danger', isWrongDirection);

    // ± the glycogen/water swing: within it of healthy isn't a real miss.
    showText(meterHealthy, swingKg === null
      ? `→ ${bodyMassHealthy} kg`
      : `→ ${bodyMassHealthy} ± ${round1(swingKg)} kg`);
  }

  // An undrawable projection drops only the projected segment; the status line says why.
  const rateNote = () => `${proj.slope > 0 ? 'gaining' : 'losing'} ~${Math.abs(proj.slope * 7).toFixed(2)} kg/week`;
  if (proj.status === 'reached') suggestMaintenanceMode(todayIso);
  const statusNote = {
    reached: () => 'Desired mass reached! 🎉',
    'no-change': () => 'No net change at current habits',
    'wrong-direction': () => `Current habits trend away from the desired mass — ${rateNote()}, so no arrival date can be projected`,
    // Right direction, but these habits' intake IS maintenance short of the desired mass.
    asymptote: () => `Currently ${rateNote()}, but these habits level off around ${round1(proj.equilibriumKg)} kg — the desired mass isn't reachable without changing them`,
  }[proj.status];
  if (statusNote) showText(etaEl, statusNote());

  const hasProjection = proj.status === 'ok';
  const projPoints = hasProjection ? proj.projectedPoints : [];

  // The same journey in time: elapsed since the first reading against days to go.
  if (hasProjection) {
    // UTC, so today sits on the same footing as every other date here.
    const daysElapsed = Math.max(0, daysBetween(firstDate, todayIso));
    const daysToGo = Math.max(0, proj.daysToHealthy);
    const totalDays = daysElapsed + daysToGo;

    if (totalDays > 0) {
      const timePct = Math.max(0, Math.min(100, (daysElapsed / totalDays) * 100));
      setMeter(timeWrap, timeTrack, timePct, (PROJECTION_METER_MARK_DAYS / totalDays) * 100);
      timeWrap.style.setProperty('--fill-pct', `${Math.round(timePct)}`);
      showText(timeElapsed, dayCount(daysElapsed));
      showText(timeRemaining, dayCount(daysToGo));
      showText(timeEta, `→ ${shortYearDate(isoFromDate(proj.etaDate))}`);
    }
  }

  // Fat loss warns on a stall; the balance goals, where flat is the aim, on a drift.
  if (isBalance) {
    const drift = band === null ? null : detectDrift(storedMassByDate(), band, todayIso);
    if (drift !== null) {
      showText(plateauNote, `⚠️ m̄ moved ${withExplicitSign(round1(drift.changeKg))} kg in ${dayCount(drift.days)}, away from ${round1(band.centreKg)} kg`);
      plateauNote.classList.add('warning');
    }
  } else if (!isLeanGain) {
    const plateauDays = detectPlateau(trendMap);
    if (plateauDays) {
      showText(plateauNote, `⚠️ Body mass trend has been flat for ~${plateauDays} days — consider adjusting your calorie limit`);
      plateauNote.classList.add('warning');
    }
  }

  const histLabels = bodyMassEntries.map((e) => e.date);
  const projLabels = projPoints.map((p) => p.date);

  // Only points inside the From/To window plot. Kept sparse (readings and weekly projected
  // points), since a null beside a projected point breaks its spanGaps: false dashed line.
  const { from: windowFromDate, to: windowToDate } = healthDateRange();
  const inWindow = (d) => d >= windowFromDate && d <= windowToDate;
  const allLabels = [...new Set([...histLabels.filter(inWindow), ...projLabels.filter(inWindow)])].sort();
  if (!allLabels.length) return;

  const projMap = new Map(projPoints.map((p) => [p.date, p.bodyMass]));
  const lastDate = histLabels[histLabels.length - 1];

  // The trajectory logged calories alone imply; needs a profile for BMR. Its gap to the
  // trend is what calories can't explain.
  const age = ageFromBirthDate(getSettingString('BIRTH_DATE', null));
  const haveProfile = heightCm !== null && age !== null && (sex === 'male' || sex === 'female');
  const calorieTrendMap = haveProfile
    ? calorieImpliedTrajectory(entries, bodyMassByDate, datesInRange(firstDate, lastDate), startBodyMass).kgByDate
    : new Map();

  // The swing zone hangs below the calorie trajectory (its driest reading).
  const zoneAnchorMap = (swingKg === null || !haveProfile) ? null : calorieTrendMap;

  // A linear day-offset axis, so a weekly projected gap reads 7x a daily one.
  const firstDateMs = parseIsoDateUTC(allLabels[0]);
  const dayOffset = (dateStr) => Math.round((parseIsoDateUTC(dateStr) - firstDateMs) / MS_PER_DAY);
  const offsetToDateLabel = (offset) => shortYearDate(new Date(firstDateMs + offset * MS_PER_DAY).toISOString().slice(0, 10));
  const series = (yOf) => allLabels.map((d) => ({ x: dayOffset(d), y: yOf(d) }));
  // Invisible edges for the fills; tension 0 to match the trajectory's straight segments.
  const swingBand = (label, yOf, extra) => ({
    label,
    data: series(yOf),
    borderWidth: 0,
    pointRadius: 0,
    tension: 0,
    fill: '-1',
    spanGaps: false,
    isSwingBand: true,
    order: 5,
    ...extra,
  });
  const line = (label, yOf, borderColor, extra) => ({
    label,
    data: series(yOf),
    borderColor,
    borderWidth: 2,
    fill: false,
    tension: 0,
    pointRadius: 0,
    spanGaps: false,
    ...extra,
  });

  // No raw readings: Body Mass already plots them; this is the trend.
  const datasets = [
    // Omitted without a profile, not drawn at 0 (which would claim no glycogen swing).
    ...(zoneAnchorMap !== null ? [
      swingBand('Glycogen + Water Swing (upper)', (d) => zoneAnchorMap.get(d) ?? null, { fill: false }),
      swingBand('Glycogen + Water Swing', (d) => {
        const a = zoneAnchorMap.get(d);
        return a === undefined ? null : a - swingKg;
      }, { backgroundColor: chartColor('--chart-warn', 0.15) }),
      // A real loss, so a stronger tint than the zone's.
      swingBand('Muscle Loss (below swing zone)', (d) => muscleLossKg(zoneAnchorMap.get(d), trendMap.get(d), swingKg), {
        backgroundColor: chartColor('--chart-bad', 0.45),
      }),
    ] : []),
    line('State Trend & Forecast', (d) => trendMap.get(d) ?? null, chartColor('--chart-good'), { tension: 0.3, order: 4 }),
    ...(haveProfile
      ? [line('Calorie-Implied Trajectory', (d) => calorieTrendMap.get(d) ?? null, chartColor('--chart-neutral'), { order: 3 })]
      : []),
    // Omitted rather than plotted empty, so nothing claims a forecast exists.
    ...(hasProjection ? [line('Projected', (d) => {
      if (d === lastDate) return lastBodyMass;
      if (d > lastDate) return projMap.get(d) ?? null;
      return null;
    }, chartColor('--chart-indigo'), {
      // The app's one dash: the least certain line.
      borderDash: [4, 4],
      order: 2,
    })] : []),
    {
      // bodyMassHealthy, not proj.bodyMassHealthy: that's only set on an 'ok' projection.
      label: `${bodyMassHealthy} kg Desired`,
      data: series(() => bodyMassHealthy),
      // A line, not caps: a linear axis has no columns for caps.
      borderColor: desiredMarkColor(),
      borderWidth: 1.5,
      pointRadius: 0,
      tension: 0,
      fill: false,
      order: 1,
    },
  ];

  // Explicit whole-kg bounds, so the BMI axis can derive from them. The swing band's
  // edges count, so the zone is never clipped.
  const swingExtremes = zoneAnchorMap === null ? [] : [...zoneAnchorMap.values()].flatMap((v) => [v + swingKg, v - swingKg]);
  const bodyMassValues = [...trendMap.values(), ...projMap.values(), ...swingExtremes, ...calorieTrendMap.values(), lastBodyMass, bodyMassHealthy]
    .filter((v) => v !== null && v !== undefined && !Number.isNaN(v));
  const bodyMassMin = Math.min(...bodyMassValues);
  const bodyMassMax = Math.max(...bodyMassValues);
  const bodyMassPad = Math.max(BODY_MASS_AXIS_MIN_PAD_KG, (bodyMassMax - bodyMassMin) * PROJECTION_AXIS_PAD_FRACTION);

  // No padding past the healthy mass when it's the extreme: nothing is drawn beyond it.
  const yMin = Math.floor(bodyMassMin < bodyMassHealthy ? bodyMassMin - bodyMassPad : bodyMassHealthy);
  const yMax = Math.ceil(bodyMassMax > bodyMassHealthy ? bodyMassMax + bodyMassPad : bodyMassHealthy);

  // The dates Body Mass and Caloric Intake plot, so this axis spans the same window.
  const axisDates = healthCalorieChartDates(entries);
  const axisFromDate = axisDates.length ? axisDates[0] : windowFromDate;
  const axisToDate = axisDates.length ? axisDates[axisDates.length - 1] : windowToDate;

  const scales = {
    x: {
      type: 'linear',
      // Pinned to the window's edges, to line up with the category-axis charts above.
      min: dayOffset(axisFromDate),
      max: dayOffset(axisToDate),
      // Same tick dates as the category axes; autoSkip off so they aren't thinned.
      afterBuildTicks: (axis) => {
        axis.ticks = datedTickIndices(axisDates, axis).map((i) => ({ value: dayOffset(axisDates[i]) }));
      },
      ticks: { maxRotation: 0, minRotation: 0, align: 'inner', autoSkip: false, callback: offsetToDateLabel },
    },
    y: {
      min: yMin,
      max: yMax,
      afterFit: fixDatedYAxisWidth,
      // Pinned: explicit min/max stop the auto step giving clean 1 kg steps.
      ticks: { stepSize: 1, callback: unitTick('kg') },
    },
  };
  // Skipped without a height. No BMI line: it would retrace the body-mass line.
  if (heightCm !== null) {
    scales.y1 = {
      // Exact, not rounded, so it stays a pixel-for-pixel twin.
      min: computeBmi(yMin, heightCm),
      max: computeBmi(yMax, heightCm),
      position: 'right',
      afterFit: fixDatedYAxisWidth,
      grid: { drawOnChartArea: false },
      ticks: {
        stepSize: 1,
        // Otherwise the exact min/max show as off-grid labels.
        includeBounds: false,
        callback: unitTick('BMI', 1),
      },
    };
  }

  // The canvas is hidden in the HTML; the meters and notes still fill.
  if (ctx) {
    healthProjectionChart = upsertChart(healthProjectionChart, ctx, {
      type: 'line',
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          // Off like the rest of the section; series are named in the tooltip.
          legend: { display: false },
          tooltip: { external: null },
        },
        scales,
      },
    });
  }
}

// Once a day on 'reached'; only a tap saves.
const MAINTENANCE_SUGGESTED_KEY = 'health_maintenance_suggested';

function suggestMaintenanceMode(todayIso) {
  try {
    if (localStorage.getItem(MAINTENANCE_SUGGESTED_KEY) === todayIso) return;
    localStorage.setItem(MAINTENANCE_SUGGESTED_KEY, todayIso);
  } catch (e) {}
  showUndoToast('Desired mass reached. Switch the goal to Maintenance?', async () => {
    try {
      // A new phase from today, so the days behind keep theirs.
      await saveSettingValues({ [BODY_MASS_GOAL_MODE_KEY]: 'maintenance' }, { start: todayIso, add: true });
      renderHealthCharts(physiqueAsHealthEntries());
      showToast('Goal set to Maintenance');
    } catch (err) {
      showToast(`Couldn't switch to Maintenance: ${err.message}`, true);
    }
  }, false, 'Maintenance');
}
