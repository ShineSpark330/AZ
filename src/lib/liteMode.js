// Lite mode (v0.371.2) — trims the costliest visual effects so the app stays
// smooth on low-end phones: blurred "frosted glass" bars, soft drop shadows
// and the endless header-wave animation. Nothing about layout or features
// changes, only how much the GPU has to repaint while you scroll and type.
//
// Choice is stored as "on" / "off"; no stored choice means "automatic", which
// switches it on for phones that look low-end (<= 3 GB RAM or <= 4 CPU cores
// as reported by the web view). The CSS lives in index.css under `.os-lite`.

import { queryClientInstance } from "@/lib/query-client";

const KEY = "os_lite_mode";
const NORMAL_STALE_MS = 30_000;
const LITE_STALE_MS = 5 * 60_000;

function read() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

/** True when the device looks low-end (used only while the choice is automatic). */
export function looksLowEnd() {
  try {
    const mem = navigator.deviceMemory;
    const cores = navigator.hardwareConcurrency;
    return (typeof mem === "number" && mem > 0 && mem <= 3)
      || (typeof cores === "number" && cores > 0 && cores <= 4);
  } catch {
    return false;
  }
}

/** Whether lite mode is in effect right now (explicit choice, else automatic). */
export function isLiteModeOn() {
  const v = read();
  if (v === "on") return true;
  if (v === "off") return false;
  return looksLowEnd();
}

// Extra savings that need code, not just CSS (v0.371.9):
//  - Data is only ever changed by the app's own writes, and each write refreshes
//    what it touched, so a screen can safely reuse what it already read for
//    5 minutes instead of 30 seconds. Fewer re-reads and re-renders on every
//    tab switch. Writes and saving are not touched.
//  - Pictures decode off the main thread (decoding="async"), so lists of
//    avatars don't stall scrolling while they appear.
let imgObserver = null;
function tuneImage(img) {
  if (img.tagName === "IMG" && !img.hasAttribute("decoding")) img.setAttribute("decoding", "async");
}
function tuneTree(node) {
  if (!node || node.nodeType !== 1) return;
  tuneImage(node);
  if (node.querySelectorAll) node.querySelectorAll("img:not([decoding])").forEach(tuneImage);
}
function liteExtras(on) {
  try {
    queryClientInstance.setDefaultOptions({
      ...queryClientInstance.getDefaultOptions(),
      queries: { ...queryClientInstance.getDefaultOptions().queries, staleTime: on ? LITE_STALE_MS : NORMAL_STALE_MS },
    });
  } catch { /* defaults stay as they were */ }
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
  if (on && !imgObserver) {
    imgObserver = new MutationObserver((records) => {
      for (const r of records) r.addedNodes.forEach(tuneTree);
    });
    const start = () => {
      tuneTree(document.body);
      imgObserver?.observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start, { once: true });
  } else if (!on && imgObserver) {
    imgObserver.disconnect();
    imgObserver = null;
  }
}

function apply() {
  if (typeof document === "undefined") return;
  const on = isLiteModeOn();
  document.documentElement.classList.toggle("os-lite", on);
  liteExtras(on);
}

/** Save an explicit choice and apply it straight away. */
export function setLiteMode(enabled) {
  try { localStorage.setItem(KEY, enabled ? "on" : "off"); } catch { /* non-fatal */ }
  apply();
}

/** Apply the saved/automatic choice. Call once before first render. */
export function initLiteMode() {
  apply();
}
