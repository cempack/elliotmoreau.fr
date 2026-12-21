"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { rememberArrival } from "../intro-script";
import { playStartupChord } from "./chime";
import { miniature } from "@/components/apps/home/miniatures";
import { clamp, ease } from "@/lib/pixel3d";

// A real camera move. As the yaw and pitch unwind, the focal point travels
// from the centre of the case to the glass. The sky opens through the CRT.
export default function Gate({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const { muted } = useSound();
  const canvas = useRef<HTMLCanvasElement>(null);
  const root = useRef<HTMLDivElement>(null);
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
    const ctx = canvas.current?.getContext("2d");
    let raf = 0,
      timer = 0,
      closing = false;
    const release = () => {
      delete html.dataset.introUp;
      siblings.forEach((n) => n.removeAttribute("inert"));
    };
    function finish(gesture = false) {
      if (closing) return;
      closing = true;
      cancelAnimationFrame(raf);
      leave(true);
      release();
      rememberArrival();
      window.dispatchEvent(new CustomEvent("em:intro-done", { detail: { delay: 60 } }));
      if (!muted) playStartupChord({ onlyIfAllowed: !gesture });
      timer = window.setTimeout(() => {
        html.dataset.intro = "done";
        done.current();
      }, 490);
    }
    const skip = (event: Event) => {
      if (closing || (event instanceof KeyboardEvent && (event.repeat || event.ctrlKey || event.metaKey || event.altKey))) return;
      event.preventDefault();
      event.stopPropagation();
      finish(true);
    };
    const start = performance.now();
    const render = miniature("crt", 168);
    const frame = ctx?.createImageData(168, 168);
    let last = -100;
    const tick = (now: number) => {
      const s = (now - start) / 1000;
      if (s > 2.65 || !ctx || !frame) return finish();
      if (now - last > 30) {
        last = now;
        const turn = ease(clamp(s / 1.82, 0, 1));
        const push = clamp((s - 1.82) / 0.88, 0, 1) ** 3;
        frame.data.set(
          render(1.48 * (1 - turn), 0.38 * (1 - turn), s < 0.92 ? -1 : 0, 0.64 + turn * 0.41 + push * 2.7, [
            0,
            12 + turn * 1.6,
            8.3 * turn,
          ]),
        );
        ctx.putImageData(frame, 0, 0);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const fallback = window.setTimeout(() => finish(), 3200);
    window.addEventListener("keydown", skip, true);
    window.addEventListener("pointerdown", skip, true);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearTimeout(fallback);
      release();
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener("pointerdown", skip, true);
    };
  }, [muted]);
  return (
    <div ref={root} className="em-intro studio-boot" data-leaving={leaving || undefined}>
      <canvas ref={canvas} width="168" height="168" aria-hidden />
      <strong>emOS</strong>
      <div className="boot-meter" aria-hidden />
      <span>{t.system.intro.skip}</span>
      <span>{t.system.intro.skipTouch}</span>
    </div>
  );
}
