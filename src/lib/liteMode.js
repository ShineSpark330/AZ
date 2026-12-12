// Lite mode (v0.371.2) — trims the costliest visual effects so the app stays
// smooth on low-end phones: blurred "frosted glass" bars, soft drop shadows
// and the endless header-wave animation. Nothing about layout or features
// changes, only how much the GPU has to repaint while you scroll and type.
//
// Choice is stored as "on" / "off"; no stored choice means "automatic", which
// switches it on for phones that look low-end (<= 3 GB RAM or <= 4 CPU cores
// as reported by the web view). The CSS lives in index.css under `.os-lite`.

const KEY = "os_lite_mode";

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

function apply() {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("os-lite", isLiteModeOn());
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
