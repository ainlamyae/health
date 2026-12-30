// The phase history: Setting's TUNE_JSON row, { goals, parameters, macro_rules }, whose `goals` are
// the phases (saved sheets have that name). A phase has its own goal, such as fat loss, and only
// a start date: it runs until the next one starts; days before the first belong to the first.
// setting-group.js spreads today's phase over the setting keys, so getSetting() reads today's
// plan. Anything about another day runs in withPhaseOf(date, …).

const TUNE_KEY = 'TUNE_JSON';

// The start of the phase a settings object holds. A symbol, so a copy keeps it and no key list shows it.
const PHASE_IN_FORCE = Symbol('phase in force');

let parsedTune = { text: null, tune: null };

// The row's JSON with its phases oldest first, or null when it is blank or damaged. Shared: never edit it.
function parseTune(text) {
  if (!text) return null;
  if (parsedTune.text === text) return parsedTune.tune;
  let tune = null;
  try {
    const { goals: phases, ...rest } = JSON.parse(text);
    if (phases.length && phases.every((phase) => /^\d{4}-\d{2}-\d{2}$/.test(phase.start))) tune = { ...rest, goals: sortPhases(phases) };
  } catch { /* damaged */ }
  parsedTune = { text, tune };
  return tune;
}

const sortPhases = (phases) => [...phases].sort((a, b) => a.start.localeCompare(b.start));

// Every phase, oldest first; none before the row is made.
function phaseList() {
  return parseTune(currentSettings[TUNE_KEY])?.goals ?? [];
}

function phaseOn(phases, date) {
  return phases.findLast((phase) => phase.start <= date) ?? phases[0] ?? null;
}

const phaseToday = (phases = phaseList()) => phaseOn(phases, isoFromDate(new Date()));

// Each settings object's versions by phase start; they share one map, so a phase is spread once.
const settingsByPhase = new WeakMap();

function settingsForPhase(phase) {
  const inForce = currentSettings[PHASE_IN_FORCE];
  if (!phase || phase.start === inForce) return currentSettings;
  if (!settingsByPhase.has(currentSettings)) settingsByPhase.set(currentSettings, new Map([[inForce, currentSettings]]));
  const versions = settingsByPhase.get(currentSettings);
  if (!versions.has(phase.start)) {
    const settings = spreadPhase({ ...currentSettings }, phase);
    versions.set(phase.start, settings);
    settingsByPhase.set(settings, versions);
  }
  return versions.get(phase.start);
}

// Runs fn with every setting as `phase` has it. Not across an await.
function withPhase(phase, fn) {
  const kept = currentSettings;
  currentSettings = settingsForPhase(phase);
  try {
    return fn();
  } finally {
    currentSettings = kept;
  }
}

function withPhaseOf(date, fn) {
  const phases = phaseList();
  return phases.length < 2 || !date ? fn() : withPhase(phaseOn(phases, date), fn);
}

const isTodaysPhase = (date) => phaseOn(phaseList(), date) === phaseToday();

// The mass a day's plan figures use: m̄ under today's phase, the day's own average under another.
function phaseMassKg(entries, date) {
  return (isTodaysPhase(date) ? null : storedMassAsOf(date)?.m_avg) ?? planBodyMassKg(entries);
}

// fn(mass) for each date, on that date's phase; today's phase is worked out once.
function byPhaseDay(entries, dates, fn) {
  let todays = null;
  return dates.map((date) => {
    if (!isTodaysPhase(date)) return withPhaseOf(date, () => fn(phaseMassKg(entries, date)));
    todays ??= { value: withPhaseOf(date, () => fn(planBodyMassKg(entries))) };
    return todays.value;
  });
}

// emaSeries starting over at each phase, so a new phase's days aren't graded on the last one's.
function phaseEmaSeries(values, dates, span) {
  const phases = phaseList();
  const series = [];
  for (let from = 0; from < dates.length;) {
    const phase = phaseOn(phases, dates[from]);
    let to = from + 1;
    while (to < dates.length && phaseOn(phases, dates[to]) === phase) to += 1;
    series.push(...emaSeries(values.slice(from, to), span));
    from = to;
  }
  return series;
}

// The phases in force from `from` to `to`, each as { phase, from, to } cut to the range.
function phaseSpans(from, to) {
  const phases = phaseList();
  return phases
    .map((phase, i) => ({
      phase,
      from: i === 0 || phase.start < from ? from : phase.start,
      to: phases[i + 1] && phases[i + 1].start <= to ? isoDatePlusDays(phases[i + 1].start, -1) : to,
    }))
    .filter((span) => span.from <= span.to);
}

// --- Saving -------------------------------------------------------------------

const damagedRow = (key) => `${key} in the Setting tab isn't valid, so nothing was saved. Restore it from the sheet's version history.`;

// The row's text with `values` saved in one phase and in the parameters all phases share. `saved` is
// every setting by key. `edit`: { from, start, add, remove }: the phase by its start (today's when
// left out, null when there was none yet), its new start, whether to add a copy instead, or to
// remove it.
function editedTuneJson(values, saved, { from, start, add = false, remove = false } = {}) {
  const today = isoFromDate(new Date());
  const old = parseTune(saved[TUNE_KEY]);
  if (!old && !isBlankSetting(saved[TUNE_KEY])) throw new Error(damagedRow(TUNE_KEY));
  const tune = old ? structuredClone(old) : tuneFromKeys(saved, start ?? physiqueDatedAscending()[0]?.date ?? today);
  let phase = old && from !== undefined ? tune.goals.find((g) => g.start === from) : phaseOn(tune.goals, today);
  if (!phase) throw new Error('That phase was changed or removed elsewhere. Reload the page.');
  if (remove) {
    if (tune.goals.length < 2) throw new Error('The only phase can\'t be removed.');
    tune.goals = tune.goals.filter((g) => g !== phase);
    return JSON.stringify(tune);
  }
  // Without `from`, today's phase is changed in place when it already starts then.
  if (add && old && (from || phase.start !== start)) {
    phase = structuredClone(phase);
    tune.goals.push(phase);
  }
  if (start) phase.start = start;
  if (tune.goals.some((g) => g !== phase && g.start === phase.start)) throw new Error(`A phase already starts on ${phase.start}.`);
  putSettingFields(phase, PHASE_FIELDS, values);
  putSettingFields(tune.parameters ??= {}, PARAMETER_FIELDS, values);
  putSettingFields(tune.macro_rules ??= {}, MACRO_RULE_FIELDS, values);
  tune.goals = sortPhases(tune.goals);
  return JSON.stringify(tune);
}

// The row from settings kept by key: one phase, from `start`.
function tuneFromKeys(saved, start) {
  return {
    goals: [putSettingFields({ start }, PHASE_FIELDS, saved)],
    parameters: putSettingFields({}, PARAMETER_FIELDS, saved),
    macro_rules: putSettingFields({}, MACRO_RULE_FIELDS, saved),
  };
}
