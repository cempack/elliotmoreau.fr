"use client";

import { useEffect, useRef } from "react";
import { pixelLoop } from "@/lib/pixel3d";
import { useReduced } from "@/hooks/env";
import { spun, useSound } from "@/lib/sound";
import { markAt } from "./postmark";
import { makeTypewriter } from "./typewriter/scene";
import { letterSheet, type Caret } from "./typewriter/paper";

/**
 * The typewriter beside the letter: once it is in view it feeds a sheet,
 * shows today's date (the postmark's, in Toulouse), then follows the
 * subject and the message as they are written, and sounds like one: a
 * typebar striking for each letter, the spacebar, the margin bell near the
 * end of a line, the carriage thrown back. Drag it to turn it. Decorative: the letter itself is the form beside it.
 */
export function Typewriter({ subject, body, caret }: { subject: string; body: string; caret?: Caret }) {
  const reduced = useReduced();
  const { blip } = useSound();
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ subject, body, caret });
  const sound = useRef(blip);
  /** it only sounds once the letter is the visitor's: the date and a restored draft go in quietly */
  const live = useRef(false);
  const first = useRef(true);
  /** what the running machine is handed when the letter changes */
  const follow = useRef<(() => void) | null>(null);

  useEffect(() => {
    sound.current = blip;
  }, [blip]);

  useEffect(() => {
    if (!first.current) live.current = true;
    first.current = false;
    latest.current = { subject, body, caret };
    follow.current?.();
  }, [subject, body, caret]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const ink = inkRef.current;
    const context = ink?.getContext("2d");
    if (!host || !canvas || !ink || !context) return;
    const tw = makeTypewriter(reduced, (s) => {
      if (!live.current) return;
      const b = sound.current;
      if (s === "erase") b("space");
      else b(s);
    });
    // Keep the enamel and keys in pixel art. Only the ink needs display resolution.
    const cell = 1.5;
    const loop = pixelLoop({
      cell,
      host,
      canvas,
      size: (w, h) => {
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        ink.width = Math.ceil(w * dpr);
        ink.height = Math.ceil(h * dpr);
        context.setTransform(dpr * cell, 0, 0, dpr * cell, 0, 0);
        return [Math.ceil(w / cell), Math.ceil(h / cell)];
      },
      frame: (raster, t, dt) => tw.frame(raster, t, dt, context),
    });
    const m = markAt(new Date());
    const date = `${m.dd}.${m.mo}.20${m.yy}`;
    const show = () => {
      const { subject, body, caret } = latest.current;
      tw.show(letterSheet(date, subject, body, caret), loop.clock());
      loop.wake();
    };

    // the first sheet goes in once the machine is on screen (at once, without motion)
    let io: IntersectionObserver | null = null;
    if (reduced) {
      follow.current = show;
      show();
    } else {
      io = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          io?.disconnect();
          io = null;
          follow.current = show;
          show();
        },
        { threshold: 0.4 },
      );
      io.observe(host);
    }

    let drag: { id: number; x: number; t: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, t: performance.now() };
      tw.grab();
      loop.wake();
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const now = performance.now();
      const dx = e.clientX - drag.x;
      if (dx && !host.hasPointerCapture(e.pointerId)) host.setPointerCapture(e.pointerId);
      tw.turn(dx, now - drag.t);
      drag.x = e.clientX;
      drag.t = now;
      loop.wake();
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      spun(sound.current, tw.release(performance.now() - drag.t > 80), 8);
      drag = null;
      loop.wake();
    };
    host.addEventListener("pointerdown", down);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerup", up);
    host.addEventListener("pointercancel", up);
    return () => {
      io?.disconnect();
      follow.current = null;
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      loop.dispose();
    };
  }, [reduced]);

  return (
    <div ref={hostRef} className="app-contact-card app-contact-tw" aria-hidden>
      <canvas ref={canvasRef} className="app-contact-tw-canvas" />
      <canvas ref={inkRef} className="app-contact-tw-ink" />
    </div>
  );
}
