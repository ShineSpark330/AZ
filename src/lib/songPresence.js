// "Play this song everywhere" support for the Song widget.
//
// A song picked on a widget page, a profile or a page background registers
// here while it's on screen (`registerPageSong`). The app-wide song
// (GlobalSongHost) only plays when NO page song is on screen, so a page with
// its own song always keeps it — the everywhere song never overrides it.
//
// The play position is carried across too, so moving between a page with the
// song widget and the rest of the app doesn't restart the track. Playback
// only — nothing is written to the user's data.

let pageSongs = 0;
const listeners = new Set();
const lastTime = new Map(); // ref -> seconds

const emit = () => { for (const fn of [...listeners]) { try { fn(pageSongs); } catch { /* listener failed */ } } };

export function registerPageSong() {
  pageSongs += 1; emit();
  let done = false;
  return () => { if (done) return; done = true; pageSongs = Math.max(0, pageSongs - 1); emit(); };
}

export const pageSongCount = () => pageSongs;

export function subscribePageSongs(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const saveSongTime = (ref, t) => { if (ref && Number.isFinite(t) && t > 0) lastTime.set(ref, t); };
export const takeSongTime = (ref) => (ref && lastTime.has(ref) ? lastTime.get(ref) : 0);

// "Automatic. Play when no music is playing." One switch (it replaces the old
// "Start on its own" + "Play when there's no sound playing" pair). Older songs
// that only carry `autoplay` keep meaning what they did.
export const songAutomatic = (s) => (typeof s?.automatic === "boolean" ? s.automatic : s?.autoplay !== false);

// The automatic Song widget the person had open last. Leaving the widget pages
// for Journals, Chat… keeps THAT song going, so with several automatic song
// widgets the one on the page you last visited is the one that plays.
let lastAuto = null;
const lastAutoListeners = new Set();
export function setLastAutoSong(song) {
  if (!song?.ref || lastAuto?.ref === song.ref) return;
  lastAuto = song;
  for (const fn of [...lastAutoListeners]) { try { fn(); } catch { /* listener failed */ } }
}
export const getLastAutoSong = () => lastAuto;
export function subscribeLastAutoSong(fn) {
  lastAutoListeners.add(fn);
  return () => lastAutoListeners.delete(fn);
}

// Every Song widget (any page of any board), read as plain data so it works
// from any screen.
export function collectSongWidgets(settingsRow) {
  const out = [];
  if (!settingsRow || typeof settingsRow !== "object") return out;
  for (const field of ["ui_v2_home", "experimental_home", "classic_home", "ui_v2_home_desktop"]) {
    const pages = settingsRow[field]?.pages;
    if (!Array.isArray(pages)) continue;
    for (const p of pages) {
      for (const w of Array.isArray(p?.widgets) ? p.widgets : []) {
        const song = w?.widgetId === "song" ? w.settings?.song : null;
        if (song?.ref) out.push(song);
      }
    }
  }
  return out;
}

// What the app-wide player should play when no page has a song of its own:
// the automatic song from the widget page opened last (if that widget still
// exists), else the first song set to play on every page.
export function findAppWideSong(settingsRow, last = lastAuto) {
  const songs = collectSongWidgets(settingsRow);
  if (last?.ref) {
    // Only a song the person switched to Automatic since this arrived
    // (`automatic: true` is saved) carries on outside the widget pages.
    // Songs placed before keep stopping when you leave their page, as they
    // always did.
    const still = songs.find((s) => s.ref === last.ref && s.automatic === true && s.everywhere !== true);
    if (still) return still;
  }
  return songs.find((s) => s.everywhere === true) || null;
}

// ---------------------------------------------------------------------------
// Hand-over of a PLAYING song between players (v0.371.3).
//
// The <audio> element used to belong to whichever player component was on
// screen: leave the widget (another widget page, Journals, Chat…) and it was
// thrown away, then the next player built a new one, re-read the file and
// seeked back — a gap, a restart, or a late start on slower phones. Now a
// player that is going away while its song is sounding hands the SAME element
// on, so the sound never stops. Playback only — nothing is saved to your data.
//
//   registerLiveSong / takeLiveSong : the next player asks the current one
//     (it mounted before the old one left).
//   parkSongElement / adoptSongElement : the old player left first; its
//     element waits a few seconds for the next player and is released if
//     nobody picks it up.
const live = new Map();   // ref -> { el, url, detach(), userStarted() }
const parked = new Map(); // ref -> { el, url, userStarted, timer }

export function registerLiveSong(ref, rec) {
  if (!ref || !rec) return () => {};
  live.set(ref, rec);
  return () => { if (live.get(ref) === rec) live.delete(ref); };
}

// A Song widget that starts playing takes the sound over from any OTHER song
// that was only being carried along (parked, or held by the app-wide host) —
// two songs never overlap, and the page you're on wins. A song on a widget
// that is on screen at the same time is left alone (it keeps playing; the
// newcomer waits its turn).
export function retireOtherSongs(keepRef) {
  for (const ref of [...parked.keys()]) if (ref !== keepRef) dropParked(ref);
  for (const [ref, rec] of [...live]) {
    if (ref === keepRef || rec.page) continue;
    try { rec.el.pause(); } catch { /* already gone */ }
  }
  if (continuing && continuing.ref !== keepRef) setContinuingSong(null);
}

export function takeLiveSong(ref, url) {
  const rec = live.get(ref);
  if (!rec || rec.url !== url || rec.el.paused || rec.el.ended || rec.el.error) return null;
  live.delete(ref);
  const userStarted = !!rec.userStarted?.();
  rec.detach();
  return { el: rec.el, userStarted };
}

function dropParked(ref) {
  const rec = parked.get(ref);
  if (!rec) return;
  parked.delete(ref);
  clearTimeout(rec.timer);
  try { rec.el.pause(); rec.el.src = ""; } catch { /* already gone */ }
  if (continuing?.ref === ref) setContinuingSong(null);
}

export function parkSongElement(ref, el, url, userStarted = false, ms = 4000) {
  if (!ref || !el) return;
  if (parked.has(ref) && parked.get(ref).el !== el) dropParked(ref);
  clearTimeout(parked.get(ref)?.timer);
  parked.set(ref, { el, url, userStarted, timer: setTimeout(() => dropParked(ref), ms) });
}

export function adoptSongElement(ref, url) {
  const rec = parked.get(ref);
  if (!rec) return null;
  parked.delete(ref);
  clearTimeout(rec.timer);
  if (rec.url !== url || rec.el.error || rec.el.ended) {
    try { rec.el.pause(); rec.el.src = ""; } catch { /* already gone */ }
    return null;
  }
  return { el: rec.el, userStarted: rec.userStarted };
}

// A song the person started by hand on a widget page keeps going while they
// move around the app (Journals, Chat…); the app-wide host carries it. It goes
// back to the widget's own controls when they return to that page.
let continuing = null;
const continuingListeners = new Set();
export function setContinuingSong(song) {
  const next = song?.ref ? song : null;
  if ((continuing?.ref || null) === (next?.ref || null)) return;
  continuing = next;
  for (const fn of [...continuingListeners]) { try { fn(); } catch { /* listener failed */ } }
}
export const getContinuingSong = () => continuing;
export function subscribeContinuingSong(fn) {
  continuingListeners.add(fn);
  return () => continuingListeners.delete(fn);
}

/** True while a player somewhere is sounding this song (or one is waiting to be picked up). */
export function isSongSounding(ref) {
  if (!ref) return false;
  const l = live.get(ref)?.el;
  if (l && !l.paused && !l.ended && !l.error) return true;
  const k = parked.get(ref)?.el;
  return !!(k && !k.paused && !k.ended && !k.error);
}

/**
 * Get the song's audio ready ahead of time (warm-up). The element waits parked
 * — silent, not registered as playing — so the first play on a widget page
 * starts at once instead of after the file loads. Released if unused.
 */
export function preloadSongElement(ref, url, ms = 180000) {
  if (!ref || !url || live.has(ref) || parked.has(ref)) return;
  try {
    const el = new Audio();
    el.preload = "auto";
    el.src = url;
    parkSongElement(ref, el, url, false, ms);
  } catch { /* nothing to prepare */ }
}
