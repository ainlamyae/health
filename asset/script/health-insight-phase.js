// What every Insight mode tells the AI about the plan's phases (phase.js): the current goal, the
// earlier phases the range reaches into, what changed between them, and how to judge each.

// A phase with fewer days than this in the range is called too short to judge.
const PHASE_JUDGE_MIN_DAYS = 7;

const phaseGoalLabel = (phase) => BODY_MASS_GOAL_LABELS[withPhase(phase, bodyMassGoal)];

const phaseDaysText = (from, to) => {
  const days = datesInRange(from, to).length;
  return `${days} day${days === 1 ? '' : 's'}`;
};

// The phases in the range, when it holds more than one; else none.
function insightPhaseSplit(fromIso, toIso) {
  const spans = phaseSpans(fromIso, toIso);
  return spans.length > 1 ? spans.map((span) => ({ ...span, label: phaseGoalLabel(span.phase) })) : [];
}

// A phase's desired figures by name, worked out at the body mass of `date`.
function phaseDesiredFigures(phase, date) {
  return withPhase(phase, () => {
    const entries = physiqueAsHealthEntries();
    const massKg = phaseMassKg(entries, date);
    const { kcal, kind } = getCalorieDesired(entries, massKg);
    return {
      calories: `${kind} ${kcal} kcal/day`,
      protein: `${formatProteinDesiredBand(getProteinDesiredBandG(entries), '-')} g/day`,
      'dietary fiber': `${formatProteinDesiredBand(getFiberDesiredBandG(entries), '-')} g/day`,
      activity: `${Math.round(getActivityDesiredMin(massKg))} min/day`,
      sleep: `${getSetting('SLEEP_DESIRED_HOURS', SLEEP_DESIRED_HOURS_DEFAULT)} hr/day`,
      'healthy body mass': `${bodyMassHealthySettingKg()} kg`,
    };
  });
}

const desiredFiguresText = (figures) => Object.entries(figures).map(([name, value]) => `${name} ${value}`).join(', ');

// The PHASES lines, for the preview and the prompt. `previous`: the mode compares with the
// period before, so that period's phases count too.
function insightPhaseLines(fromIso, toIso, { previous = false } = {}) {
  const phases = phaseList();
  const current = phaseToday(phases);
  const currentFigures = phaseDesiredFigures(current, toIso);
  const since = current && current.start <= toIso ? `, since ${current.start} (day ${datesInRange(current.start, toIso).length})` : '';
  const lines = ['PHASES:', `Current goal: ${phaseGoalLabel(current)}${since}. Desired: ${desiredFiguresText(currentFigures)}`];
  const today = toIso === isoFromDate(new Date()) ? ['The period ends today, which may not be fully logged yet.'] : [];
  if (phases.length < 2) return [...lines, ...today];

  const before = previous ? previousDateRange(fromIso, toIso) : [];
  const reached = phaseSpans(before[0] ?? fromIso, toIso).map(({ phase }) => {
    const next = phases[phases.indexOf(phase) + 1];
    const end = next && next.start <= toIso ? isoDatePlusDays(next.start, -1) : toIso;
    return { phase, end, label: phaseGoalLabel(phase), figures: phase === current ? currentFigures : phaseDesiredFigures(phase, end) };
  });
  const inRange = phaseSpans(fromIso, toIso);

  reached.filter(({ phase }) => phase !== current).forEach(({ phase, end, label, figures }) => {
    const span = inRange.find((part) => part.phase === phase);
    lines.push(`Earlier phase: ${label}, ${phase.start} to ${end} (${phaseDaysText(phase.start, end)}), ${span ? `in this period from ${span.from} to ${span.to}` : 'only in the previous period'}. Desired then: ${desiredFiguresText(figures)}`);
  });
  reached.slice(1).forEach(({ phase, label, figures }, i) => {
    const old = reached[i];
    const changed = Object.keys(figures).filter((name) => figures[name] !== old.figures[name]).map((name) => `${name} ${old.figures[name]} → ${figures[name]}`);
    lines.push(`Changed on ${phase.start}: ${[`goal ${old.label} → ${label}`, ...changed].join(', ')}`);
  });
  if (before.length) {
    const spans = phaseSpans(before[0], before.at(-1));
    lines.push(`Previous period (${before[0]} to ${before.at(-1)}): ${spans.map(({ phase }) => phaseGoalLabel(phase)).join(', then ')}`);
  }
  lines.push(...today);
  if (inRange.length > 1) {
    inRange.filter(({ from, to }) => datesInRange(from, to).length < PHASE_JUDGE_MIN_DAYS)
      .forEach(({ phase, from, to }) => lines.push(`${phaseGoalLabel(phase)} has only ${phaseDaysText(from, to)} in this period, too few to judge.`));
  }
  return lines;
}

// The rolling-average body mass at both ends of the range, or null when either is missing.
function massChangeLine(fromIso, toIso) {
  const start = storedMassAsOf(fromIso)?.m_avg;
  const end = storedMassAsOf(toIso)?.m_avg;
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return `Body mass, rolling average: ${start.toFixed(1)} kg to ${end.toFixed(1)} kg (${withExplicitSign(Math.round((end - start) * 10) / 10)} kg)`;
}

// The phase an answer was written in, when a later one has started since; else null.
function endedPhaseLabel(timestamp) {
  const phases = phaseList();
  const phase = phaseOn(phases, timestamp.slice(0, 10));
  return phase === phaseToday(phases) ? null : phaseGoalLabel(phase);
}

// Ends every mode's system prompt.
const PHASE_INSIGHT_INSTRUCTIONS = `The person's plan runs in phases, each with its own goal and desired figures. The PHASES lines name the current goal, when it started, any earlier phase this period (or the previous one it is compared with) reaches into, and what changed. Use them throughout the report:
Aim every suggestion at the CURRENT goal and its desired figures. Never advise for a phase that has ended.
Judge past days by the phase they were logged in, not by the current one. Where averages are given per phase, judge by those; a whole-period average that mixes phases meets or misses nothing.
A difference the new phase asks for (such as eating more or doing less activity after Fat loss ends) is intended: do not call it a decline or a slip. Do say if the change went further than the new figures ask.
Where a phase is marked too few days to judge, say it is too early to tell. Use the earlier phase to describe habits and what must change for the current goal, not as proof that the new plan is failing.
When intake rises after Fat loss, body mass can go up quickly from glycogen and water: do not read that as fat gained.
If more than one phase is listed, name the current goal and the change in the first section of the report.`;
