"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";

/** how long the hours take to come to rest (ms) */
const SETTLE = 420;

/**
 * What's on the page until the admin is: a day of sky running past a paper
 * boat, a screen's width to a day. It's in the first HTML, so it moves
 * before any script has run. When the page is ready (`done`) nothing waits
 * for it: the page can be used at once, while the hours come to rest where
 * today's picture has them, the sky draws up to that picture's height, and
 * the boat makes for the present hour.
 */
export function Dawn({ done }: { done: boolean }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!done || !el) return;
    const fade = (duration: number, delay = 0) => el.animate({ opacity: [1, 0] }, { duration, delay, easing: "ease-out", fill: "both" });
    let last: Animation;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) last = fade(200);
    else {
      const to = { duration: SETTLE, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "both" } as const;
      const W = el.clientWidth;
      const H = el.clientHeight;
      const river = document.querySelector(".adm-page .adm-river, .adm-lock .adm-river")?.getBoundingClientRect();
      const now = document.querySelector(".adm-line")?.getBoundingClientRect();
      const h = river?.height || H;
      for (const strip of el.querySelectorAll<HTMLElement>("[data-strip]")) {
        const x = new DOMMatrix(getComputedStyle(strip).transform).m41;
        strip.style.animation = "none";
        strip.animate({ transform: [`translateX(${x}px)`, `translateX(${x < -W / 2 ? -W : 0}px)`] }, to);
      }
      el.querySelector("[data-stage]")?.animate({ transform: ["none", `scaleY(${h / H})`] }, to);
      el.querySelector(".adm-dawn-boat")?.animate(
        { transform: ["none", `translate(${Math.round((now ? now.left - 26 : W / 2) - W / 2)}px, ${Math.round(((h - H) * 66) / 100)}px) scale(0.5)`] },
        to,
      );
      last = fade(SETTLE - 140, 140);
    }
    last.onfinish = () => setGone(true);
    return () => last.cancel();
  }, [done]);

  if (gone) return null;
  return (
    <div ref={box} className="adm-dawn" data-done={done || undefined}>
      <div data-stage>
        <div className="adm-dawn-sky">
          <i data-strip />
        </div>
        <div className="adm-dawn-water">
          <i data-strip />
        </div>
      </div>
      <span className="adm-dawn-boat">
        <i className="adm-boat" />
      </span>
      {!done && (
        <p role="status" className="sr-only">
          {t.admin.common.loading}
        </p>
      )}
    </div>
  );
}
