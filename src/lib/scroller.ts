"use client";

/**
 * Apps scroll inside their window (`.os-win-main`), like a tiled window
 * on a desktop; anything outside a window scrolls the page. These helpers
 * address whichever one is live, so app code never has to know.
 */
export function scroller(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return document.querySelector<HTMLElement>(".os-win-main");
}

/** Current scroll offset of the live scroller. */
export function scrollTop(): number {
  const s = scroller();
  return s ? s.scrollTop : window.scrollY;
}

export function scrollToY(y: number, smooth = false) {
  const s = scroller();
  const opts: ScrollToOptions = { top: Math.max(0, y), behavior: smooth ? "smooth" : "instant" };
  if (s) s.scrollTo(opts);
  else window.scrollTo(opts);
}
