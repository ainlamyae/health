// Gym music: 🎵 in an exercise group's bottom bar plays asset/music/ in random order, ⏸️
// pauses. While it plays the button follows from page to page, as the rest timer does, and
// the music fades out under that timer's beeps. The songs are in asset/music/list.json,
// which script/page.cjs writes from the folder.

const MUSIC_FOLDER = 'asset/music/';
const MUSIC_FADE_OUT_SEC = 0.25;
const MUSIC_FADE_IN_SEC = 0.8;
const MUSIC_FADE_STEP_MS = 40;

let musicPlayer = null; // the <audio>, made by the first tap
let musicOn = false;
let musicSongs = null;
let musicQueue = []; // the songs left before all have played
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
    if (musicQueue.length > 1 && musicQueue.at(-1) === musicPlayer.dataset.song) musicQueue.reverse();
  }
  return musicQueue.pop();
}

async function playNextSong() {
  const song = nextSong();
  musicPlayer.dataset.song = song;
  musicPlayer.src = MUSIC_FOLDER + encodeURIComponent(song);
  await musicPlayer.play();
}

function makeMusicPlayer() {
  const player = new Audio();
  player.addEventListener('ended', () => { if (musicOn) playNextSong().catch(() => {}); });
  player.addEventListener('playing', () => { musicFailures = 0; });
  // Paused from outside the page: a call, headphones or the lock screen.
  player.addEventListener('pause', () => { if (!player.ended && !player.error) setMusicOn(false); });
  player.addEventListener('play', () => setMusicOn(true));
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
  musicQueue = [];
  setMusicOn(false);
  showToast(`No music: ${reason}`, true);
}

async function toggleGymMusic() {
  musicPlayer ??= makeMusicPlayer();
  if (musicOn) {
    pauseGymMusic();
    return;
  }
  setMusicOn(true);
  try {
    if (!musicSongs) {
      const res = await fetch(`${MUSIC_FOLDER}list.json`, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`the song list returned ${res.status}`);
      musicSongs = await res.json();
    }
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
  musicPlayer?.pause();
  setMusicOn(false);
}

function setMusicOn(on) {
  musicOn = on;
  placeMusicButton();
}

// Shown on an exercise group's page, and in any page's bottom bar while music plays.
function placeMusicButton() {
  const bar = document.querySelector('.action-bar');
  const onGroup = !!bar?.closest('#activity-instruction-modal');
  let btn = document.getElementById('gym-music-btn');
  if (!bar || !(onGroup || musicOn)) {
    btn?.remove();
    return;
  }
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'gym-music-btn';
    btn.className = 'btn btn-icon gym-music';
    btn.addEventListener('click', toggleGymMusic);
  }
  if (btn.parentElement !== bar) {
    const before = bar.querySelector(':scope > .rest-timer, :scope > .modal-close');
    if (before) before.before(btn);
    else bar.append(btn);
  }
  btn.textContent = musicOn ? '⏸️' : '🎵';
  btn.title = musicOn ? 'Pause the music' : 'Play gym music';
  btn.setAttribute('aria-label', btn.title);
}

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
