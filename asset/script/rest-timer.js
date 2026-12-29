// The rest timer: after a workout card is logged (its first set done), counts the rest
// before each set left down to zero in the bottom bar and beeps; the set itself is then
// waited out before the next rest. "3 x 10, 90 sec": rest, beep, set, rest, beep, last set.

const REST_BEEP_HZ = 880;
const REST_BEEP_SEC = 0.4;
const REST_BEEP_VOLUME = 0.5;
const REST_TICK_MS = 200;
// Woken this late (a locked phone), the moment has passed: no beep.
const REST_BEEP_LATE_MS = 3000;

let restTimer = null; // { name, sets, phases: [{ kind, set, endsAt }], at, tick }
let restAudio = null;
let restWakeLock = null;

// Browsers allow sound only from a click, so logging calls this before it saves.
function prepareRestBeep() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  restAudio ??= new Audio();
  restAudio.resume().catch(() => {});
}

// A plain tone, made here: no sound file.
function restBeep() {
  if (!restAudio) return;
  restAudio.resume().catch(() => {});
  const tone = restAudio.createOscillator();
  const volume = restAudio.createGain();
  const from = restAudio.currentTime;
  tone.frequency.value = REST_BEEP_HZ;
  // Faded at the end, or it clicks.
  volume.gain.setValueAtTime(REST_BEEP_VOLUME, from);
  volume.gain.setValueAtTime(REST_BEEP_VOLUME, from + REST_BEEP_SEC - 0.05);
  volume.gain.linearRampToValueAtTime(0, from + REST_BEEP_SEC);
  tone.connect(volume).connect(restAudio.destination);
  tone.start(from);
  tone.stop(from + REST_BEEP_SEC);
}

// One set's seconds, as Calculate counts them (activeSecondsForNoteLine).
function setSeconds({ reps, hold }) {
  return hold !== undefined
    ? activeSecondsForNoteLine({ type: 'hold', seconds: hold })
    : activeSecondsForNoteLine({ type: 'reps', reps });
}

// A rest before every set but the first, and the sets between two rests.
function restPhases(activity, startAt) {
  const { sets } = activity.quantity;
  const phases = [];
  let endsAt = startAt;
  for (let set = 2; set <= sets; set++) {
    endsAt += activity.restSec * 1000;
    phases.push({ kind: 'rest', set, endsAt });
    if (set === sets) break;
    endsAt += setSeconds(activity.quantity) * 1000;
    phases.push({ kind: 'set', set, endsAt });
  }
  return phases;
}

// Starts over for a newly logged activity; one without sets or a rest (a run) has no timer.
function startRestTimer(activity) {
  if (!activity.restSec || !(activity.quantity.sets > 1)) return;
  stopRestTimer();
  restTimer = { name: activity.name, sets: activity.quantity.sets, phases: restPhases(activity, Date.now()), at: 0 };
  restTimer.tick = setInterval(tickRestTimer, REST_TICK_MS);
  keepScreenOn();
  tickRestTimer();
}

function stopRestTimer() {
  if (!restTimer) return;
  clearInterval(restTimer.tick);
  restTimer = null;
  document.getElementById('rest-timer-btn')?.remove();
  restWakeLock?.release().catch(() => {});
  restWakeLock = null;
}

// A phone that locks itself would stop the countdown and its beep.
async function keepScreenOn() {
  if (!restTimer || document.hidden || !navigator.wakeLock) return;
  const lock = await navigator.wakeLock.request('screen').catch(() => null);
  if (restTimer) restWakeLock = lock;
  else lock?.release().catch(() => {});
}
document.addEventListener('visibilitychange', keepScreenOn);

function tickRestTimer() {
  const now = Date.now();
  const { phases } = restTimer;
  while (restTimer.at < phases.length && phases[restTimer.at].endsAt <= now) {
    const { kind, endsAt } = phases[restTimer.at];
    if (kind === 'rest' && now - endsAt < REST_BEEP_LATE_MS) restBeep();
    restTimer.at += 1;
  }
  if (restTimer.at === phases.length) {
    stopRestTimer();
    return;
  }
  showRestTimer(phases[restTimer.at], now);
}

// In whichever bottom bar is on screen, so it follows from page to page.
function showRestTimer({ kind, set, endsAt }, now) {
  let btn = document.getElementById('rest-timer-btn');
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'rest-timer-btn';
    btn.className = 'btn rest-timer';
    btn.append(document.createElement('strong'), document.createElement('span'));
    btn.addEventListener('click', stopRestTimer);
  }
  const bar = document.querySelector('.action-bar');
  if (bar && btn.parentElement !== bar) {
    const close = bar.querySelector(':scope > .modal-close');
    if (close) close.before(btn);
    else bar.append(btn);
  }
  btn.dataset.kind = kind;
  btn.firstChild.textContent = `${kind === 'rest' ? '⏱️' : '💪'} ${Math.ceil((endsAt - now) / 1000)}`;
  btn.lastChild.textContent = `Set ${set}/${restTimer.sets}`;
  btn.title = `${restTimer.name}: ${kind === 'rest' ? `rest before set ${set}` : `set ${set}`} of ${restTimer.sets}. Tap to stop.`;
  btn.setAttribute('aria-label', btn.title);
}
