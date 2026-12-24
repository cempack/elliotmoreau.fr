"use client";

import { useEffect } from "react";

/** pictures seen this visit: they are just there the next time */
const seen = new Set<string>();

/**
 * A picture that comes in after the page does: it comes up like a slide
 * finding its light, instead of appearing. (Nothing is hidden beforehand:
 * without this it would show as it always did.)
 */
export function Arrivals() {
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const came = (e: Event) => {
      const im = e.target;
      if (!(im instanceof HTMLImageElement) || seen.has(im.currentSrc)) return;
      seen.add(im.currentSrc);
      if (calm.matches || im.width < 40 || im.closest(".shelf, .bk")) return;
      im.animate([{ opacity: 0, filter: "brightness(1.7) saturate(0.5)" }, { opacity: 1, filter: "brightness(1.12) saturate(0.9)", offset: 0.6 }, { opacity: 1, filter: "none" }], { duration: 520, easing: "ease-out" });
    };
    document.addEventListener("load", came, true);
    return () => document.removeEventListener("load", came, true);
  }, []);
  return null;
}
