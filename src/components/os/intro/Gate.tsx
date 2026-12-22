"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { loaded, room, status } from "@/components/room/stage";
import { rememberArrival } from "../intro-script";
import { playStartupChord } from "./chime";
import { SIGN, TUBES } from "./tubes";

/** how much of the window the sign takes; the live room starts from the same size */
const SHARE = 0.72;
/** the tubes take at least this long to light, and wait no longer than that for the room */
const SHORTEST = 1500;
const LONGEST = 9000;

/**
 * Coming in: a dark room, and the name in unlit glass on its wall. The
 * tubes light one by one as the room arrives; when the last one catches,
 * the drawing gives way to the real sign, in the same place, and the light
 * of the hour comes in as you step back.
 */
export default function Gate({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const { muted } = useSound();
  const root = useRef<HTMLDivElement>(null);
  const [lit, light] = useState(0);
  const [leaving, leave] = useState(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const html = document.documentElement;
    const el = root.current;
    window.dispatchEvent(new Event("em:gate-ready"));
    if (!el || html.dataset.intro === "done" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      delete html.dataset.introUp;
      queueMicrotask(() => done.current());
      return;
    }
    const siblings = Array.from(el.parentElement?.children ?? []).filter((n) => n !== el && !n.hasAttribute("inert"));
    siblings.forEach((n) => n.setAttribute("inert", ""));
    html.dataset.introUp = "first";
    let raf = 0;
    let timer = 0;
    let closing = false;
    const release = () => {
      delete html.dataset.introUp;
      siblings.forEach((n) => n.removeAttribute("inert"));
    };
    const finish = (gesture = false) => {
      if (closing) return;
      closing = true;
      cancelAnimationFrame(raf);
      light(TUBES.length);
      room.get()?.arrive(SHARE);
      leave(true);
      release();
      rememberArrival();
      window.dispatchEvent(new CustomEvent("em:intro-done", { detail: { delay: gesture ? 60 : 1500 } }));
      if (!muted) playStartupChord({ onlyIfAllowed: !gesture });
      timer = window.setTimeout(() => {
        html.dataset.intro = "done";
        done.current();
      }, 720);
    };
    const skip = (event: Event) => {
      if (closing || (event instanceof KeyboardEvent && (event.repeat || event.ctrlKey || event.metaKey || event.altKey))) return;
      event.preventDefault();
      event.stopPropagation();
      finish(true);
    };
    const start = performance.now();
    let shown = 0;
    let full = 0;
    const tick = (now: number) => {
      const s = now - start;
      const state = status.get();
      const here = state === "on" || state === "off";
      const got = here ? 1 : 0.06 + loaded.get() * 0.88;
      const n = Math.floor(Math.min(got, s / SHORTEST) * TUBES.length + 0.001);
      if (n > shown) light((shown = n));
      if (n >= TUBES.length && !full) full = now;
      // a breath once the whole name is lit
      if ((full && now - full > 420) || s > LONGEST) return finish();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    window.addEventListener("keydown", skip, true);
    window.addEventListener("pointerdown", skip, true);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      release();
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener("pointerdown", skip, true);
    };
  }, [muted]);
  return (
    <div ref={root} className="em-intro sign-in" data-leaving={leaving || undefined} role="status" aria-label="Elliot Moreau">
      <svg viewBox={`0 0 ${SIGN.w} ${SIGN.h}`} aria-hidden style={{ width: `${SHARE * 100}vw` }}>
        {TUBES.map((d, i) => (
          <g key={i} data-on={i < lit || undefined}>
            <path d={d} />
            <path d={d} />
            <path d={d} />
          </g>
        ))}
      </svg>
      <span>{t.system.intro.skip}</span>
      <span>{t.system.intro.skipTouch}</span>
    </div>
  );
}
