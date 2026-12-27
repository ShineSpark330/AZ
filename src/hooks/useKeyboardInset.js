import { useSyncExternalStore } from "react";

// ONE shared watcher for every component that cares about the on-screen
// keyboard (v0.373.1). These hooks used to install their own five listeners per
// component and measure the window as each one mounted — and a Home screen
// mounts dozens (every rich-text box, dialog and toolbar). Measuring forces the
// browser to lay the page out, so mounting them all in a row was one of the
// slowest things the app did when you opened a page. Now the listeners are
// installed once, the window is measured at most once per frame, and a
// component that mounts just reads the latest answer.

const subscribers = new Set();
let started = false;
let stopFn = null;
let frame = 0;
let tallest = 0;
let lastWidth = 0;
let plainInset = 0;                           // for useKeyboardInset
let kbState = { open: false, inset: 0 };      // for useKeyboardState

function measure() {
  frame = 0;
  if (typeof window === "undefined") return;
  const vv = window.visualViewport;
  if (window.innerWidth !== lastWidth) { lastWidth = window.innerWidth; tallest = 0; } // rotation
  const visible = vv ? vv.height : window.innerHeight;
  tallest = Math.max(tallest, window.innerHeight, visible);
  const inset = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  // A shorter viewport only means "keyboard" while something editable
  // has focus — on desktop, a window dragged smaller is just smaller.
  const el = document.activeElement;
  const editing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  const shrunk = editing && tallest - visible > 120;
  const open = inset > 40 || shrunk;
  let changed = false;
  if (plainInset !== inset) { plainInset = inset; changed = true; }
  if (kbState.open !== open || kbState.inset !== inset) { kbState = { open, inset }; changed = true; }
  if (changed) for (const fn of [...subscribers]) fn();
}

function schedule() {
  if (frame) return;
  frame = typeof requestAnimationFrame === "function"
    ? requestAnimationFrame(measure)
    : setTimeout(measure, 16);
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  const vv = window.visualViewport;
  lastWidth = window.innerWidth;
  measure(); // the first answer, once
  vv?.addEventListener("resize", schedule);
  vv?.addEventListener("scroll", schedule);
  window.addEventListener("resize", schedule);
  document.addEventListener("focusin", schedule);
  document.addEventListener("focusout", schedule);
  stopFn = () => {
    vv?.removeEventListener("resize", schedule);
    vv?.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
    document.removeEventListener("focusin", schedule);
    document.removeEventListener("focusout", schedule);
  };
}

function stop() {
  if (!started) return;
  started = false;
  stopFn?.();
  stopFn = null;
  if (frame) { typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(frame) : clearTimeout(frame); frame = 0; }
}

function subscribe(fn) {
  subscribers.add(fn);
  start();
  return () => {
    subscribers.delete(fn);
    if (subscribers.size === 0) stop();
  };
}

const getInset = () => plainInset;
const getState = () => kbState;
const serverInset = () => 0;
const serverState = () => ({ open: false, inset: 0 });

// Returns the height (in px) currently obscured by the on-screen keyboard,
// using the visualViewport API. 0 when no keyboard is open or the API is
// unavailable. Used to keep modals centered in the visible viewport.
export default function useKeyboardInset() {
  return useSyncExternalStore(subscribe, getInset, serverInset);
}

// Is the on-screen keyboard up, and how far above the layout bottom does
// its top edge sit?
//
// Two platforms report it two ways:
//   • browsers (and iOS): the layout viewport keeps its height and the
//     VISUAL viewport shrinks — `inset` is the keyboard height;
//   • the Android app: the whole WebView is resized to the space above
//     the keyboard, so innerHeight shrinks with it and `inset` is ~0.
// Docks that only trusted `inset` decided "no keyboard" on Android and
// parked above the bottom nav instead — a bar-high gap between the
// toolbar and the keyboard. So a viewport that is much shorter than the
// tallest one seen at this width also counts as "keyboard open"; the dock
// then sits at the bottom of the (already shrunk) viewport.
export function useKeyboardState() {
  return useSyncExternalStore(subscribe, getState, serverState);
}
