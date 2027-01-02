// The rest timer: after a workout card is logged (its first set done), counts the rest
// before each set left down to zero in the bottom bar, with three beeps; the set itself is then
// waited out before the next rest. "3 x 10, 90 sec": rest, beeps, set, rest, beeps, last set.

// Two short beeps a second apart, then a longer, higher one at zero; an Android phone
// vibrates with each (an iPhone lets no website do so).
const REST_BEEPS = [
  { before: 2, hz: 1046.5, sec: 0.16, buzzMs: 150 },
  { before: 1, hz: 1046.5, sec: 0.16, buzzMs: 150 },
  { before: 0, hz: 1568, sec: 0.7, buzzMs: 600 },
];
const REST_BEEP_VOLUME = 0.5;
// The beeps are set this long before the first: a tab in the background ticks once a second.
const REST_BEEP_AHEAD_SEC = 1.25;
const REST_TICK_MS = 200;
// Woken this late (a locked phone), the moment has passed: no beeps.
const REST_BEEP_LATE_MS = 3000;
// The sound stays on this long for a log to save and start the timer, and for the last beep to end.
const REST_AUDIO_START_MS = 15000;
const REST_AUDIO_END_MS = 1500;

let restTimer = null; // { name, sets, startedAt, phases: [{ kind, set, endsAt }], at, tick }
let restBtn = null; // kept here: the section it was last in may be off the page
let restAudio = null;
let restTones = []; // the last countdown's, sounding or still to come
let restCues = []; // timeouts: the music's fade before them, and the vibration
let restWakeLock = null;
let restAudioIdle = null;

// Browsers allow sound only from a click, so logging calls this before it saves.
function prepareRestBeep() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  restAudio ??= new Audio();
  restAudio.resume().catch(() => {});
  letRestAudioSleep(REST_AUDIO_START_MS);
}

// Left running with nothing to beep, an iPhone takes it for a live sound of its own.
function letRestAudioSleep(afterMs) {
  clearTimeout(restAudioIdle);
  restAudioIdle = setTimeout(() => { if (!restTimer) restAudio?.suspend().catch(() => {}); }, afterMs);
}

// The countdown's beeps, `secLeft` before zero, timed by the sound clock rather than the
// tick. Late, only the last sounds, at once. Tones made here: no sound file.
function restBeeps(secLeft) {
  const left = Math.max(0, secLeft);
  const beeps = REST_BEEPS.filter(({ before }) => before === 0 || before <= left);
  const firstIn = left - beeps[0].before;
  // The music fades just before the first, and stays out until the last ends.
  const fadeIn = Math.max(0, firstIn - MUSIC_FADE_OUT_SEC);
  const buzzes = beeps.flatMap(({ buzzMs }, i) => (i < beeps.length - 1 ? [buzzMs, 1000 - buzzMs] : [buzzMs]));
  restCues.forEach(clearTimeout);
  restCues = [
    setTimeout(() => quietMusicFor(left - fadeIn + beeps.at(-1).sec), fadeIn * 1000),
    setTimeout(() => navigator.vibrate?.(buzzes), firstIn * 1000),
  ];
  if (!restAudio) return;
  restAudio.resume().catch(() => {});
  const zero = restAudio.currentTime + left;
  restTones = beeps.map(({ before, hz, sec }) => restTone(hz, zero - before, sec));
}

// A soft bell: a quick rise, then it dies away, so it never clicks.
function restTone(hz, from, sec) {
  const tone = restAudio.createOscillator();
  const volume = restAudio.createGain();
  tone.frequency.value = hz;
  volume.gain.setValueAtTime(0, from);
  volume.gain.linearRampToValueAtTime(REST_BEEP_VOLUME, from + 0.01);
  volume.gain.exponentialRampToValueAtTime(0.001, from + sec);
  tone.connect(volume).connect(restAudio.destination);
  tone.start(from);
  tone.stop(from + sec);
  return tone;
}

// Stopped, or another activity logged: beeps still to come are dropped.
function cancelRestTimer() {
  stopRestTimer();
  restCues.forEach(clearTimeout);
  navigator.vibrate?.(0);
  restTones.forEach((tone) => tone.stop());
  restTones = [];
}

// A tap asks first, as a delete does, so a slip of the finger doesn't end it.
function confirmStopRestTimer() {
  if (confirm(`Stop the countdown for ${restTimer.name}?`)) cancelRestTimer();
}

// One set's seconds, as Calculate counts them (activeSecondsForNoteLine).
function setSeconds({ name, quantity: { reps, hold } }) {
  return hold !== undefined
    ? activeSecondsForNoteLine({ type: 'hold', seconds: hold })
    : activeSecondsForNoteLine({ type: 'reps', reps, name });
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
    endsAt += setSeconds(activity) * 1000;
    phases.push({ kind: 'set', set, endsAt });
  }
  return phases;
}

// Starts over for a newly logged activity; one without sets or a rest (a run) has no timer.
function startRestTimer(activity) {
  if (!activity.restSec || !(activity.quantity.sets > 1)) return;
  cancelRestTimer();
  restTimer = { name: activity.name, sets: activity.quantity.sets, startedAt: Date.now(), phases: restPhases(activity, Date.now()), at: 0 };
  restTimer.tick = setInterval(tickRestTimer, REST_TICK_MS);
  keepScreenOn();
  tickRestTimer();
}

function stopRestTimer() {
  if (!restTimer) return;
  clearInterval(restTimer.tick);
  restTimer = null;
  restBtn?.remove();
  restBtn = null;
  restWakeLock?.release().catch(() => {});
  restWakeLock = null;
  letRestAudioSleep(REST_AUDIO_END_MS);
  showOnLockScreen();
}

// What a phone's lock screen shows of the countdown (gym-music.js), or null without one.
function restCountdown() {
  const phase = restTimer?.phases[restTimer.at];
  if (!phase) return null;
  const startedAt = restTimer.at ? restTimer.phases[restTimer.at - 1].endsAt : restTimer.startedAt;
  const left = Math.max(0, phase.endsAt - Date.now());
  return {
    name: restTimer.name,
    text: `${restClock(phase, left)} · ${phase.kind === 'rest' ? 'Rest before set' : 'Set'} ${phase.set}/${restTimer.sets}`,
    duration: (phase.endsAt - startedAt) / 1000,
    position: (phase.endsAt - startedAt - left) / 1000,
  };
}

const restClock = ({ kind }, leftMs) => `${kind === 'rest' ? '⏱️' : '💪'} ${Math.ceil(leftMs / 1000)}`;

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
    const { kind, endsAt, beeped } = phases[restTimer.at];
    if (kind === 'rest' && !beeped && now - endsAt < REST_BEEP_LATE_MS) restBeeps(0);
    restTimer.at += 1;
  }
  if (restTimer.at === phases.length) {
    stopRestTimer();
    return;
  }
  const phase = phases[restTimer.at];
  const secLeft = (phase.endsAt - now) / 1000;
  if (phase.kind === 'rest' && !phase.beeped && secLeft <= REST_BEEPS[0].before + REST_BEEP_AHEAD_SEC) {
    phase.beeped = true;
    restBeeps(secLeft);
  }
  showRestTimer(phase, now);
}

// In whichever bottom bar is on screen, so it follows from page to page.
function showRestTimer({ kind, set, endsAt }, now) {
  let btn = restBtn;
  if (!btn) {
    btn = restBtn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'rest-timer-btn';
    btn.className = 'btn rest-timer';
    btn.dataset.bar = 'timer';
    applyBarButtons([btn]);
    btn.append(document.createElement('strong'), document.createElement('span'));
    btn.addEventListener('click', confirmStopRestTimer);
  }
  const bar = shownActionBar();
  if (bar && btn.parentElement !== bar) {
    const close = bar.querySelector(':scope > .modal-close');
    if (close) close.before(btn);
    else bar.append(btn);
  }
  btn.dataset.kind = kind;
  const clock = restClock({ kind }, endsAt - now);
  if (btn.firstChild.textContent !== clock) {
    btn.firstChild.textContent = clock;
    showOnLockScreen();
  }
  btn.lastChild.textContent = `Set ${set}/${restTimer.sets}`;
  btn.title = `${restTimer.name}: ${kind === 'rest' ? `rest before set ${set}` : `set ${set}`} of ${restTimer.sets}. Tap to stop.`;
  btn.setAttribute('aria-label', btn.title);
}
