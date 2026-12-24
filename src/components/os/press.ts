"use client";

let down = false;
const waiting = new Set<() => void>();
const flush = () => {
  const now = [...waiting];
  waiting.clear();
  now.forEach((f) => f());
};
if (typeof window !== "undefined") {
  window.addEventListener("mousedown", () => (down = true), true);
  for (const k of ["mouseup", "dragend", "blur"])
    window.addEventListener(
      k,
      (e) => {
        if (k === "blur" && e.target !== window) return;
        down = false;
        // (the click itself comes right after the button is up)
        if (waiting.size) window.setTimeout(flush, 40);
      },
      true
    );
}

/**
 * Once nothing is being pressed. Pressing a button takes the focus out of a
 * field first: what moves the page for that has to wait, or the button is
 * gone from under the finger before the press ends. Returns a way to call it off.
 */
export function released(f: () => void) {
  if (!down) {
    const t = window.setTimeout(f);
    return () => window.clearTimeout(t);
  }
  waiting.add(f);
  return () => void waiting.delete(f);
}
