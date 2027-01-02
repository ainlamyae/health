// Gym music: 🎵 in the bottom bar of Activity and its groups plays asset/music/ in random
// order, ⏸️ pauses. While it plays the button follows from page to page, as the rest timer
// does, and the music fades out under that timer's beeps. A phone's lock screen has the song
// with ⏮ ⏯ ⏭, and the rest timer's countdown. The songs are in asset/music/list.json, which
// script/page.cjs writes from the folder.

const MUSIC_FOLDER = 'asset/music/';
const MUSIC_FADE_OUT_SEC = 0.25;
const MUSIC_FADE_IN_SEC = 0.8;
const MUSIC_FADE_STEP_MS = 40;
// ⏮ later than this into a song starts it over.
const MUSIC_RESTART_SEC = 3;
// The song and its place, for the next page when one has to load.
const MUSIC_RESUME_KEY = 'health_music';
const MUSIC_RESUME_MAX_AGE_MS = 10 * 60 * 1000;

let musicPlayer = null; // the <audio>, made by the first tap
let musicOn = false;
let musicSongs = null; // [{ file, title, artist }]
let musicSong = null; // the one in the player
let musicQueue = []; // the songs left before all have played
let musicPast = []; // the ones before it, for ⏮
let musicWaiting = false; // a new page may play again only after a tap
let musicFade = null;
let musicFadeBack = null;
let musicFailures = 0;

// Every song once in random order, then again; never the same one twice in a row.
function nextSong() {
  if (!musicQueue.length) {
    musicQueue = [...musicSongs];
    for (let i = musicQueue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [musicQueue[i], musicQueue[j]] = [musicQueue[j], musicQueue[i]];
    }
    if (musicQueue.length > 1 && musicQueue.at(-1) === musicSong) musicQueue.reverse();
  }
  return musicQueue.pop();
}

function loadSong(song) {
  musicSong = song;
  musicPlayer.src = MUSIC_FOLDER + encodeURIComponent(song.file);
  showOnLockScreen();
}

async function playNextSong() {
  if (musicSong) musicPast.push(musicSong);
  loadSong(nextSong());
  await musicPlayer.play();
}

// The song before, or this one from its start once it is under way.
async function playPreviousSong() {
  if (musicPlayer.currentTime > MUSIC_RESTART_SEC || !musicPast.length) {
    musicPlayer.currentTime = 0;
  } else {
    musicQueue.push(musicSong);
    loadSong(musicPast.pop());
  }
  await musicPlayer.play();
}

function makeMusicPlayer() {
  const player = new Audio();
  player.addEventListener('ended', () => { if (musicOn) playNextSong().catch(() => {}); });
  player.addEventListener('playing', () => { musicFailures = 0; });
  // Paused from outside the page: a call, headphones or the lock screen.
  player.addEventListener('pause', () => { if (!player.ended && !player.error) setMusicOn(false); });
  player.addEventListener('play', () => setMusicOn(true));
  ['loadedmetadata', 'seeked'].forEach((type) => player.addEventListener(type, showOnLockScreen));
  initLockScreen();
  // One broken song is skipped; every one failing is the connection.
  player.addEventListener('error', () => {
    if (!musicOn) return;
    musicFailures += 1;
    if (musicFailures < Math.min(3, musicSongs.length)) {
      playNextSong().catch(() => {});
      return;
    }
    stopMusicFor("the songs couldn't be loaded; check your connection");
  });
  return player;
}

function stopMusicFor(reason) {
  musicFailures = 0;
  musicPlayer.removeAttribute('src');
  // The next tap reads the list afresh: the songs may have changed.
  musicSongs = null;
  musicSong = null;
  musicQueue = [];
  musicPast = [];
  setMusicOn(false);
  if (navigator.mediaSession) navigator.mediaSession.metadata = null;
  showToast(`No music: ${reason}`, true);
}

async function readSongList() {
  if (musicSongs) return;
  const res = await fetch(`${MUSIC_FOLDER}list.json`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`the song list returned ${res.status}`);
  musicSongs = await res.json();
}

async function toggleGymMusic() {
  musicPlayer ??= makeMusicPlayer();
  if (musicOn) {
    pauseGymMusic();
    return;
  }
  setMusicOn(true);
  try {
    await readSongList();
    if (!musicOn) return; // tapped off meanwhile
    if (!musicSongs.length) throw new Error('asset/music/ is empty');
    if (musicPlayer.getAttribute('src')) await musicPlayer.play();
    else await playNextSong();
  } catch (err) {
    // AbortError: paused or moved on while loading. A song that fails has its own handler.
    if (err.name !== 'AbortError' && !musicPlayer.error) stopMusicFor(err.message);
  }
}

// Signing out pauses it too (auth.js).
function pauseGymMusic() {
  musicWaiting = false;
  musicPlayer?.pause();
  setMusicOn(false);
}

// For auth.js, which the paper's pages load without this file.
function isGymMusicOn() {
  return musicOn;
}

function setMusicOn(on) {
  musicOn = on;
  if (on) musicWaiting = false;
  placeMusicButton();
  showOnLockScreen();
}

let musicBtn = null; // kept here: the section it was last in may be off the page

// Shown on Activity and its groups' pages, and in any page's bottom bar while music plays.
function placeMusicButton() {
  const bar = shownActionBar();
  const onActivity = !!bar?.closest('#workout-plan-panel, #activity-instruction-modal');
  let btn = musicBtn;
  if (!bar || !(onActivity || musicOn || musicWaiting)) {
    btn?.remove();
    return;
  }
  if (!btn) {
    btn = musicBtn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'gym-music-btn';
    btn.className = 'btn btn-icon gym-music';
    btn.dataset.bar = 'music';
    btn.addEventListener('click', toggleGymMusic);
  }
  applyBarButtons([btn]);
  if (btn.parentElement !== bar) {
    const before = bar.querySelector(':scope > .rest-timer, :scope > .modal-close');
    if (before) before.before(btn);
    else bar.append(btn);
  }
  btn.textContent = musicOn ? '⏸️' : '🎵';
  btn.title = musicOn ? 'Pause the music' : 'Play gym music';
  btn.setAttribute('aria-label', btn.title);
}

// --- The lock screen ----------------------------------------------------------
// The browser's media session: the song's name with ⏮ ⏯ ⏭ on a phone's lock screen, in its
// Control Centre and on headphones. While a rest or a set is counted down, the countdown
// takes the name's place and the bar under it runs to the countdown's end.

function setMediaAction(action, handler) {
  // An action the browser doesn't know throws.
  try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* left out */ }
}

function initLockScreen() {
  if (!navigator.mediaSession) return;
  const quietly = (play) => () => { if (musicSong) play().catch(() => {}); };
  setMediaAction('play', () => { if (!musicOn) toggleGymMusic(); });
  setMediaAction('pause', pauseGymMusic);
  setMediaAction('nexttrack', quietly(playNextSong));
  setMediaAction('previoustrack', quietly(playPreviousSong));
  // The bar is the countdown's while one runs.
  setMediaAction('seekto', ({ seekTime }) => { if (!restCountdown()) musicPlayer.currentTime = seekTime; });
}

function showOnLockScreen() {
  const { mediaSession } = navigator;
  if (!mediaSession || !musicSong) return;
  const { title, artist } = musicSong;
  // Paused, a phone stops the page too, so no countdown would run.
  const rest = musicOn ? restCountdown() : null;
  const text = rest
    ? { title: rest.text, artist: rest.name, album: title }
    : { title, artist, album: 'Gym music' };
  // Changed in place, so the picture isn't loaded again every second.
  if (mediaSession.metadata) Object.assign(mediaSession.metadata, text);
  else {
    mediaSession.metadata = new MediaMetadata({
      ...text,
      artwork: [{ src: new URL('asset/image/apple-touch-icon.png', document.baseURI).href, sizes: '180x180', type: 'image/png' }],
    });
  }
  mediaSession.playbackState = musicOn ? 'playing' : 'paused';
  const { duration, position } = rest ?? { duration: musicPlayer.duration, position: musicPlayer.currentTime };
  // A length, or the iPhone takes it for a live broadcast.
  if (duration > 0 && Number.isFinite(duration)) {
    mediaSession.setPositionState?.({ duration, position: Math.min(Math.max(position, 0), duration), playbackRate: 1 });
  }
}

// --- Across a page load --------------------------------------------------------
// Health and Setting switch in place (router.js), and Paper and Privacy open over them
// (plain-frame.js). A reload or a sign-in loads a page: the song goes on from its place, on an iPhone at the first tap.

function noteMusicForNextPage() {
  if (!musicSong || !(musicOn || musicWaiting)) return;
  writeStoredJson(sessionStorage, MUSIC_RESUME_KEY, { file: musicSong.file, time: musicPlayer.currentTime, at: Date.now() });
}

async function resumeGymMusic() {
  const saved = readStoredJson(sessionStorage, MUSIC_RESUME_KEY);
  removeStoredKey(sessionStorage, MUSIC_RESUME_KEY);
  if (!saved || Date.now() - saved.at > MUSIC_RESUME_MAX_AGE_MS) return;
  try {
    await readSongList();
  } catch {
    return; // no connection: 🎵 on Activity says so
  }
  const song = musicSongs.find(({ file }) => file === saved.file);
  if (!song || musicOn) return;
  musicPlayer ??= makeMusicPlayer();
  loadSong(song);
  musicPlayer.addEventListener('loadedmetadata', () => { musicPlayer.currentTime = saved.time; }, { once: true });
  try {
    await musicPlayer.play();
  } catch (err) {
    if (err.name !== 'NotAllowedError') return;
    musicWaiting = true;
    placeMusicButton();
    document.addEventListener('click', resumeMusicOnTap, { capture: true, once: true });
  }
}

function resumeMusicOnTap(event) {
  // 🎵 itself plays on its own click.
  if (musicWaiting && !event.target.closest?.('#gym-music-btn')) musicPlayer.play().catch(() => {});
}

window.addEventListener('pagehide', noteMusicForNextPage);
// Back to a page the browser kept: it was paused as it was left.
window.addEventListener('pageshow', (event) => { if (event.persisted) resumeGymMusic(); });
window.healthSectionPage.onBoot(resumeGymMusic);

// --- Under the beeps -----------------------------------------------------------

function fadeMusicTo(volume, seconds) {
  clearInterval(musicFade);
  const from = musicPlayer.volume;
  const startedAt = performance.now();
  musicFade = setInterval(() => {
    const done = Math.min(1, (performance.now() - startedAt) / (seconds * 1000));
    musicPlayer.volume = from + (volume - from) * done;
    // An iPhone ignores `volume`, so there it is muted instead.
    musicPlayer.muted = volume === 0 && done === 1;
    if (done === 1) clearInterval(musicFade);
  }, MUSIC_FADE_STEP_MS);
}

// Fades the music out at once, and back in after `seconds`.
function quietMusicFor(seconds) {
  if (!musicOn) return;
  clearTimeout(musicFadeBack);
  fadeMusicTo(0, MUSIC_FADE_OUT_SEC);
  musicFadeBack = setTimeout(() => fadeMusicTo(1, MUSIC_FADE_IN_SEC), seconds * 1000);
}
