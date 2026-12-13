import { useEffect } from "react";
import { useKeyboardState } from "@/hooks/useKeyboardInset";

// Publishes "the on-screen keyboard is up" as data-kb-open="1" on <html>
// (v0.371.12). index.css uses it to tuck the bottom bars away.
//
// Why: in the Android app the web view shrinks to the space above the
// keyboard. The bottom tab bar is fixed to the bottom of that shrunk view,
// so it sat right above the keyboard and took a big slice of what little
// room was left — in Chat the message box was squeezed down to a sliver
// and you couldn't see what you were typing. Tucking the bars away while
// you type gives the room back; they return the moment the keyboard closes.
//
// Also keeps the focused field in view: once the view has finished
// resizing, scroll it into the visible part if it isn't already.
export default function useKeyboardOpenFlag() {
  const { open } = useKeyboardState();

  useEffect(() => {
    const root = document.documentElement;
    if (open) root.setAttribute("data-kb-open", "1");
    else root.removeAttribute("data-kb-open");
    return () => root.removeAttribute("data-kb-open");
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => {
      try {
        const el = document.activeElement;
        if (!el || el === document.body) return;
        const editable = el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
        if (!editable) return;
        const vv = window.visualViewport;
        const bottomEdge = vv ? vv.offsetTop + vv.height : window.innerHeight;
        const r = el.getBoundingClientRect();
        if (r.bottom > bottomEdge - 8 || r.top < 0) {
          el.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      } catch { /* best effort */ }
    }, 350);
    return () => clearTimeout(timer);
  }, [open]);
}
