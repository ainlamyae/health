// Duration and calorie burn behind Physique's 🧮 Calculate, for the Workout side.
// Reads the Activity Plan's note lines, one per row: "Nx Name" (total reps),
// "Nsec Name" (a hold), "Nmin Name" (a duration) or "Nstep Name" (steps), each with the
// load it was done at, if it has one: "30x Leg Press @+110lb", "24x Assisted Pull Up @-40lb".
// METs come from the Activity sheet (exerciseMet, health-activity-catalogue.js).

// Seconds per rep: a brisk lifting tempo, for an exercise with no Time per Unit of its
// own. Override with WORKOUT_REP_SEC in Setting. Only time under tension counts; rest between sets is left out.
const WORKOUT_REP_SEC_DEFAULT = 3;

function workoutRepSec() {
  return getSetting('WORKOUT_REP_SEC', WORKOUT_REP_SEC_DEFAULT);
}

// One pattern per note-line shape. The gap is `\s+` so older two-space lines
// still parse; `×` is still read because older notes carry it. The legacy
// "3x10 Name" form is folded into the same total reps (30).
// Any case, a space before the unit, and its plural read too ("30 Mins Walk").
// A name can't start with a digit, so "3 x 10 Squat" falls to the sets form.
const REPS_NOTE_LINE_PATTERN = /^(\d+)\s*[x×]\s+(?!\d)(.+)$/i;
const LEGACY_SETS_REPS_NOTE_LINE_PATTERN = /^(\d+)\s*[x×]\s*(\d+)\s+(.+)$/i;
const DURATION_NOTE_LINE_PATTERN = /^(\d+(?:\.\d+)?)\s*(?:min|mins|minutes?)\s+(.+)$/i;
const STEPS_NOTE_LINE_PATTERN = /^(\d+)\s*steps?\s+(.+)$/i;
// Seconds, not minutes: a hold is usually well under a minute per set.
const HOLD_NOTE_LINE_PATTERN = /^(\d+)\s*(?:sec|secs|seconds?)\s+(.+)$/i;

// Tried in order; the first match wins.
const NOTE_LINE_PARSERS = [
  [REPS_NOTE_LINE_PATTERN, (m) => ({ type: 'reps', reps: Number(m[1]), name: m[2].trim() })],
  [LEGACY_SETS_REPS_NOTE_LINE_PATTERN, (m) => ({ type: 'reps', reps: Number(m[1]) * Number(m[2]), name: m[3].trim() })],
  [DURATION_NOTE_LINE_PATTERN, (m) => ({ type: 'duration', minutes: Number(m[1]), name: m[2].trim() })],
  [STEPS_NOTE_LINE_PATTERN, (m) => ({ type: 'steps', steps: Number(m[1]), name: m[2].trim() })],
  [HOLD_NOTE_LINE_PATTERN, (m) => ({ type: 'hold', seconds: Number(m[1]), name: m[2].trim() })],
];

// --- Load -----------------------------------------------------------------
//
// { value, unit, estimated }: minus is help from the machine, and "~" marks one filled in later
// from memory. In the unit it was typed in. No load is null, never 0.
const LOAD_NUMBER = String.raw`([+\-−–]?)\s*(\d+(?:\.\d+)?)\s*(lbs?|kgs?)?`;
const LINE_LOAD_PATTERN = new RegExp(String.raw`\s*@\s*(~?)\s*${LOAD_NUMBER}\s*$`, 'i');
// The Activity sheet's Load cell: "45 lbs", "-20 lbs", "20kg each". A range or words alone isn't one load.
const CELL_LOAD_PATTERN = new RegExp(String.raw`^${LOAD_NUMBER}(?:\s+[a-z ]+)?$`, 'i');

function makeLoad(sign, number, unit, estimated = false) {
  const value = Number(number) * (/[-−–]/.test(sign) ? -1 : 1);
  return value ? { value, unit: unit ? unit.toLowerCase().slice(0, 2) : defaultLoadUnit(), estimated } : null;
}

// For a number typed with no unit: the one most of the Activity sheet's loads are in.
function defaultLoadUnit() {
  const kg = allActivities.filter((a) => /\dkgs?\b/i.test(a.weight.replace(/\s/g, ''))).length;
  const lb = allActivities.filter((a) => /\dlbs?\b/i.test(a.weight.replace(/\s/g, ''))).length;
  return kg > lb ? 'kg' : 'lb';
}

function parseActivityLoad(cell) {
  const match = CELL_LOAD_PATTERN.exec((cell ?? '').trim());
  return match ? makeLoad(match[1], match[2], match[3]) : null;
}

// "+110lb", "-40lb", "~+90lb"; '' for no load.
function loadText(load) {
  return load ? `${load.estimated ? '~' : ''}${load.value > 0 ? '+' : ''}${load.value}${load.unit}` : '';
}

// A Workout line as the app writes it.
function workoutLineText(quantity, name, load) {
  return `${quantity} ${name}${load ? ` @${loadText(load)}` : ''}`;
}

// Lines matching no shape (blank, or an old day header) are skipped, and so is an @ that
// isn't a load, rather than taken as part of the name.
function parseWorkoutNoteLines(notes) {
  return notes
    .split('\n')
    .map((raw) => {
      const line = raw.trim();
      const at = LINE_LOAD_PATTERN.exec(line);
      const exercise = at ? line.slice(0, at.index) : line;
      for (const [pattern, build] of NOTE_LINE_PARSERS) {
        const match = pattern.exec(exercise);
        if (!match) continue;
        const parsed = build(match);
        if (parsed.name.includes('@') && !activityByName(parsed.name)) return null;
        return { ...parsed, load: at ? makeLoad(at[2], at[3], at[4], Boolean(at[1])) : null };
      }
      return null;
    })
    .filter(Boolean);
}

// Lines no shape reads, kept by Calculate's rewrite instead of dropped.
function unparsedWorkoutLines(notes) {
  return notes.split('\n').map((line) => line.trim()).filter((line) => line && !parseWorkoutNoteLines(line).length);
}

// A parsed line's active seconds, net of rest. Shared by Log Workout's prefill
// and Calculate so they can't drift. A rep or a step takes the exercise's Time per Unit, else
// Setting's pace; steps then convert via toActivityMinutes (health-chart.js).
function activeSecondsForNoteLine(line) {
  const unitSec = activityByName(line.name)?.unitSec;
  if (line.type === 'reps') return line.reps * (unitSec || workoutRepSec());
  if (line.type === 'steps' && unitSec) return line.steps * unitSec;
  if (line.type === 'steps') return toActivityMinutes(line.steps, 'steps') * 60;
  if (line.type === 'hold') return line.seconds;
  return line.minutes * 60;
}

// Whole minutes, never below 1.
function roundedActivityMinutes(seconds) {
  return Math.max(1, Math.round(seconds / 60));
}

function workoutNoteMinutes(notes) {
  return roundedActivityMinutes(parseWorkoutNoteLines(notes).reduce((sum, line) => sum + activeSecondsForNoteLine(line), 0));
}

// The Activity sheet's Unit for a parsed note line's type.
const NOTE_LINE_TYPE_TO_UNIT = { reps: 'x', hold: 'sec', duration: 'min', steps: 'step' };

// The AI's catalogue row (aiEstimateActivities) for each name the sheet lacks,
// keyed by lower-cased name. Kept in this browser so a reopened day prices the
// same; saving the name to the sheet (💾) drops its guess.
const ACTIVITY_GUESSES_KEY = 'health_activity_guesses';

function readActivityGuesses() {
  try {
    return new Map(Object.entries(JSON.parse(localStorage.getItem(ACTIVITY_GUESSES_KEY) || '{}')));
  } catch {
    return new Map();
  }
}

const activityGuesses = readActivityGuesses();

function writeActivityGuesses() {
  try {
    localStorage.setItem(ACTIVITY_GUESSES_KEY, JSON.stringify(Object.fromEntries(activityGuesses)));
  } catch {}
}

function activityGuessKey(name) {
  return String(name || '').toLowerCase();
}

function activityGuess(name) {
  return activityGuesses.get(activityGuessKey(name)) ?? null;
}

function forgetActivityGuess(name) {
  if (activityGuesses.delete(activityGuessKey(name))) writeActivityGuesses();
}

// 🧮 Calculate's AI step: guesses a row for each name neither on the sheet nor
// guessed yet. Returns warnings and never throws; a failure leaves the default MET.
async function guessUnknownActivities(notes) {
  const seen = new Set();
  const unknown = parseWorkoutNoteLines(notes).filter((line) => {
    const key = line.name.toLowerCase();
    if (seen.has(key) || activityByName(line.name) || activityGuess(line.name)) return false;
    seen.add(key);
    return true;
  });
  if (!unknown.length) return [];

  const distinct = (key) => [...new Set(allActivities.map((a) => a[key]).filter(Boolean))];
  try {
    const guesses = await aiEstimateActivities(
      unknown.map((line) => ({ name: line.name, unit: NOTE_LINE_TYPE_TO_UNIT[line.type] })),
      { categories: distinct('category'), groups: distinct('group'), muscleGroups: distinct('muscleGroup') },
    );
    unknown.forEach((line) => {
      const guess = guesses.find((g) => g.name.toLowerCase() === line.name.toLowerCase());
      if (guess) activityGuesses.set(line.name.toLowerCase(), { ...guess, name: line.name, unit: NOTE_LINE_TYPE_TO_UNIT[line.type] });
    });
    writeActivityGuesses();
    return [];
  } catch (err) {
    return [`⚠️ Workout AI: ${err.message}`];
  }
}

// Sums duration and burn over every line. Each line's MET is the sheet's, else
// the AI's guess, else EXERCISE_MET_FALLBACK.
function estimateWorkoutActivity(notes, bodyMassKg) {
  const lines = parseWorkoutNoteLines(notes);
  if (lines.length === 0) {
    throw new Error("Couldn't find any exercises in Notes — log via the Activity panel's Log button, or write one \"Nx  Exercise Name\" / \"Nsec  Exercise Name\" / \"Nmin  Activity Name\" / \"Nstep  Activity Name\" line per row.");
  }

  let totalSeconds = 0;
  let calories = 0;
  const unmatchedNames = [];
  // Per line too: the Physique form's table reads it, and a mixed day splits by category.
  const perLine = [];

  lines.forEach((line) => {
    const inTable = Boolean(activityByName(line.name));
    const guess = inTable ? null : activityGuess(line.name);
    if (!inTable && !guess) unmatchedNames.push(line.name);
    const met = guess ? guess.met : exerciseMet(line.name);
    const activeSeconds = activeSecondsForNoteLine(line);
    const lineKcal = metKcal(met, bodyMassKg, activeSeconds / 60);

    totalSeconds += activeSeconds;
    calories += lineKcal;
    perLine.push({
      name: line.name,
      category: guess?.category || activityCategory(line.name),
      // Where the MET came from: the sheet, an AI guess, or the default.
      source: inTable ? 'table' : (guess ? 'ai' : 'default'),
      guess,
      // The note's own token ("30x", "135sec").
      quantity: workoutNoteQuantityForLine(line),
      load: line.load,
      met,
      seconds: activeSeconds,
      calories: lineKcal,
    });
  });

  return {
    minutes: roundedActivityMinutes(totalSeconds),
    calories: Math.round(calories),
    unmatchedNames,
    perLine,
  };
}
