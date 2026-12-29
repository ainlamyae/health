// The goal history: Setting's TUNE_JSON row, { goals, parameters, macro_rules }. A goal has only
// its start date and runs until the next one starts; days before the first belong to the first.
// setting-group.js spreads today's goal over the setting keys, so getSetting() reads today's
// plan. Anything about another day runs in withGoalOf(date, …).

const TUNE_KEY = 'TUNE_JSON';

// The start of the goal a settings object holds. A symbol, so a copy keeps it and no key list shows it.
const GOAL_IN_FORCE = Symbol('goal in force');

let parsedTune = { text: null, tune: null };

// The row's JSON with its goals oldest first, or null when it is blank or damaged. Shared: never edit it.
function parseTune(text) {
  if (!text) return null;
  if (parsedTune.text === text) return parsedTune.tune;
  let tune = null;
  try {
    const { goals, ...rest } = JSON.parse(text);
    if (goals.length && goals.every((goal) => /^\d{4}-\d{2}-\d{2}$/.test(goal.start))) tune = { ...rest, goals: sortGoals(goals) };
  } catch { /* damaged */ }
  parsedTune = { text, tune };
  return tune;
}

const sortGoals = (goals) => [...goals].sort((a, b) => a.start.localeCompare(b.start));

// Every goal, oldest first; none before the row is made.
function goalList() {
  return parseTune(currentSettings[TUNE_KEY])?.goals ?? [];
}

function goalOn(goals, date) {
  return goals.findLast((goal) => goal.start <= date) ?? goals[0] ?? null;
}

const goalToday = (goals = goalList()) => goalOn(goals, isoFromDate(new Date()));

// Each settings object's versions by goal start; they share one map, so a goal is spread once.
const settingsByGoal = new WeakMap();

function settingsForGoal(goal) {
  const inForce = currentSettings[GOAL_IN_FORCE];
  if (!goal || goal.start === inForce) return currentSettings;
  if (!settingsByGoal.has(currentSettings)) settingsByGoal.set(currentSettings, new Map([[inForce, currentSettings]]));
  const versions = settingsByGoal.get(currentSettings);
  if (!versions.has(goal.start)) {
    const settings = spreadGoal({ ...currentSettings }, goal);
    versions.set(goal.start, settings);
    settingsByGoal.set(settings, versions);
  }
  return versions.get(goal.start);
}

// Runs fn with every setting as `goal` has it. Not across an await.
function withGoal(goal, fn) {
  const kept = currentSettings;
  currentSettings = settingsForGoal(goal);
  try {
    return fn();
  } finally {
    currentSettings = kept;
  }
}

function withGoalOf(date, fn) {
  const goals = goalList();
  return goals.length < 2 || !date ? fn() : withGoal(goalOn(goals, date), fn);
}

const isTodaysGoal = (date) => goalOn(goalList(), date) === goalToday();

// The mass a day's plan figures use: m̄ under today's goal, the day's own average under another.
function goalMassKg(entries, date) {
  return (isTodaysGoal(date) ? null : storedMassAsOf(date)?.m_avg) ?? planBodyMassKg(entries);
}

// fn(mass) for each date, on that date's goal; today's goal is worked out once.
function byGoalDay(entries, dates, fn) {
  let todays = null;
  return dates.map((date) => {
    if (!isTodaysGoal(date)) return withGoalOf(date, () => fn(goalMassKg(entries, date)));
    todays ??= { value: withGoalOf(date, () => fn(planBodyMassKg(entries))) };
    return todays.value;
  });
}

// emaSeries starting over at each goal, so a new goal's days aren't graded on the last one's.
function goalEmaSeries(values, dates, span) {
  const goals = goalList();
  const series = [];
  for (let from = 0; from < dates.length;) {
    const goal = goalOn(goals, dates[from]);
    let to = from + 1;
    while (to < dates.length && goalOn(goals, dates[to]) === goal) to += 1;
    series.push(...emaSeries(values.slice(from, to), span));
    from = to;
  }
  return series;
}

// The goals in force from `from` to `to`, each as { goal, from, to } cut to the range.
function goalPhases(from, to) {
  const goals = goalList();
  return goals
    .map((goal, i) => ({
      goal,
      from: i === 0 || goal.start < from ? from : goal.start,
      to: goals[i + 1] && goals[i + 1].start <= to ? isoDatePlusDays(goals[i + 1].start, -1) : to,
    }))
    .filter((phase) => phase.from <= phase.to);
}

// --- Saving -------------------------------------------------------------------

const damagedRow = (key) => `${key} in the Setting tab isn't valid, so nothing was saved. Restore it from the sheet's version history.`;

// The row's text with `values` saved in one goal and in the parameters all goals share. `saved` is
// every setting by key. `edit`: { from, start, add, remove }: the goal by its start (today's when
// left out, null when there was none yet), its new start, whether to add a copy instead, or to
// remove it.
function editedTuneJson(values, saved, { from, start, add = false, remove = false } = {}) {
  const today = isoFromDate(new Date());
  const old = parseTune(saved[TUNE_KEY]);
  if (!old && !isBlankSetting(saved[TUNE_KEY])) throw new Error(damagedRow(TUNE_KEY));
  const tune = old ? structuredClone(old) : tuneFromKeys(saved, start ?? physiqueDatedAscending()[0]?.date ?? today);
  let goal = old && from !== undefined ? tune.goals.find((g) => g.start === from) : goalOn(tune.goals, today);
  if (!goal) throw new Error('That goal was changed or removed elsewhere. Reload the page.');
  if (remove) {
    if (tune.goals.length < 2) throw new Error('The only goal can\'t be removed.');
    tune.goals = tune.goals.filter((g) => g !== goal);
    return JSON.stringify(tune);
  }
  // Without `from`, today's goal is changed in place when it already starts then.
  if (add && old && (from || goal.start !== start)) {
    goal = structuredClone(goal);
    tune.goals.push(goal);
  }
  if (start) goal.start = start;
  if (tune.goals.some((g) => g !== goal && g.start === goal.start)) throw new Error(`A goal already starts on ${goal.start}.`);
  putSettingFields(goal, GOAL_FIELDS, values);
  putSettingFields(tune.parameters ??= {}, PARAMETER_FIELDS, values);
  putSettingFields(tune.macro_rules ??= {}, MACRO_RULE_FIELDS, values);
  tune.goals = sortGoals(tune.goals);
  return JSON.stringify(tune);
}

// The row from settings kept by key: one goal, from `start`.
function tuneFromKeys(saved, start) {
  return {
    goals: [putSettingFields({ start }, GOAL_FIELDS, saved)],
    parameters: putSettingFields({}, PARAMETER_FIELDS, saved),
    macro_rules: putSettingFields({}, MACRO_RULE_FIELDS, saved),
  };
}
