"use client";

import { useEffect, type RefObject } from "react";

/**
 * While a phone's own keyboard is up only part of the page can be seen
 * (`visualViewport`): the element learns which part, in `--vv-top` and
 * `--vv-h`, and that someone is typing, in `data-typing`.
 */
export function useKeyboardRoom(ref: RefObject<HTMLElement | null>, on = true) {
  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el || !on) return;
    const fit = () => {
      const typing = vv.scale < 1.05 && window.innerHeight - vv.height > 120;
      el.toggleAttribute("data-typing", typing);
      if (!typing) return;
      el.style.setProperty("--vv-top", `${Math.round(vv.offsetTop)}px`);
      el.style.setProperty("--vv-h", `${Math.round(vv.height)}px`);
    };
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => {
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
    };
  }, [ref, on]);
}
