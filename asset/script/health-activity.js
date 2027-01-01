// The Activity Plan: log what was done straight to today's row (a group page's 📝), or
// hand one line and a duration to the Physique form (health-physique.js) for review
// (the activity form's 📝). Durations come from activeSecondsForNoteLine
// (health-activity-estimator.js).

// The x in "Sets x Reps" and in the note's rep unit. `×` is still read, since
// older notes carry it.
const REPS_SEPARATOR_PATTERN = /\s*[x×]\s*/;

// "3 x 10" -> 30, or null if the cell isn't two numbers around an x.
function totalRepsFromSetsCell(text) {
  const parts = text.trim().split(REPS_SEPARATOR_PATTERN).map(Number);
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) return null;
  return parts[0] * parts[1];
}

// A note line's quantity ("30x", "6000step"), recovered from a line already on the sheet.
function workoutNoteQuantityForLine(line) {
  if (line.type === 'steps') return `${line.steps}step`;
  if (line.type === 'duration') return `${line.minutes}min`;
  if (line.type === 'hold') return `${line.seconds}sec`;
  return `${line.reps}x`;
}

// Today's Workout text if any of it parses as plan lines; free text reads as nothing logged.
function todaysLoggedWorkoutText() {
  const day = todaysPhysiqueDay();
  return day && parseWorkoutNoteLines(day.workout).length > 0 ? day.workout : '';
}

// The day's Workout text with `lines` appended, blank parts dropped.
function appendWorkoutLines(workout, lines) {
  return [workout ?? '', ...lines].filter((part) => part.trim()).join('\n');
}

// Combines and prices `workoutText` onto `day`, highest burn first, the way
// bulk Calculate does.
function repriceWorkoutDay(day, workoutText, bodyMassKg) {
  const { text } = combineWorkoutText(workoutText);
  const { minutes, calories, perLine } = estimateWorkoutActivity(text, bodyMassKg);
  day.workout = [...perLine].sort((a, b) => b.calories - a.calories)
    .map((line) => workoutLineText(line.quantity, line.name, line.load))
    .concat(unparsedWorkoutLines(workoutText)).join('\n');
  day.duration = minutes;
  day.caloriesOut = calories;
}

// Appends note lines to today's Workout and opens the Physique form on today
// (edit mode, so Save updates the day), pre-running Calculate: the Activity form's
// own Log button.
function applyWorkoutLines(lines) {
  const today = todaysPhysiqueDay();
  const workout = appendWorkoutLines(today?.workout, lines);

  routeRecordEdit('log', todayPhysiqueRouteStep());
  openPhysiqueForm(today);
  if (today) setPhysiqueFormHint("Add to Today's Workout");
  physiqueField('workout').value = workout;
  physiqueField('activity-duration').value = String(workoutNoteMinutes(workout));

  // If Calculate can't run (no body mass yet), the plain-minutes prefill stays.
  const messages = runPhysiqueWorkoutCalc();
  if (messages.length) showToast(messages.join(' '));
}

// A group page's 📝: the same appended lines, priced and saved straight to today's
// row. Undo writes the day back (or empties a row this created).
async function quickLogWorkoutLines(lines, note = '') {
  const today = todaysPhysiqueDay();
  const day = today
    ? physiqueDayCopy(today)
    : { cells: [], ...Object.fromEntries(PHYSIQUE_FIELDS.map(({ key, numeric }) => [key, numeric ? null : ''])),
      date: isoFromDate(new Date()) };
  const workout = appendWorkoutLines(day.workout, lines);

  const bodyMassKg = day.bodyMass ?? physiqueBodyMassKgFromLog();
  if (bodyMassKg === null) throw new Error('Log a body mass first: the burn is priced from it.');
  repriceWorkoutDay(day, workout, bodyMassKg);

  if (today) await writePhysiqueRow(today.row, day);
  else await appendPhysiqueRow(day);
  await refreshPhysique(true);

  const before = today ?? { ...day, workout: '', duration: null, caloriesOut: null };
  const row = today?.row ?? todaysPhysiqueDay()?.row;
  const what = lines.length === 1 ? lines[0].replace(/^\S+\s+/, '') : `${lines.length} activities`;
  showUndoToast(`${what} logged to today.${note}`, () => {
    if (row) restorePhysiqueSnapshots([{ row, values: physiqueDayCopy(before) }]);
  });
}

// Exercise name -> today's logged quantity ("30x", "6000step"), read off today's row. By the
// Activity list's own spelling: Calculate writes a day's names in title case.
function loggedWorkoutQuantities() {
  const byName = new Map();
  parseWorkoutNoteLines(todaysLoggedWorkoutText())
    .forEach((line) => byName.set(activityByName(line.name)?.name ?? line.name, workoutNoteQuantityForLine(line)));
  return byName;
}

// Whether `activity` is in today's workout at its Load. A new Load can be logged beside the old one;
// a line with none, from before loads were kept, counts as this one.
function isLoggedToday({ name, weight }) {
  const load = parseActivityLoad(weight);
  return parseWorkoutNoteLines(todaysLoggedWorkoutText()).some((line) => (
    line.name.toLowerCase() === name.toLowerCase() && (!line.load || !load || loadText(line.load) === loadText(load))));
}

function initWorkoutPlan() {
  document.getElementById('guide-log-btn').addEventListener('click', logGuideTicks);
  document.getElementById('activity-instruction-close-btn').addEventListener('click', () => {
    document.getElementById('activity-instruction-modal').hidden = true;
  });
}
