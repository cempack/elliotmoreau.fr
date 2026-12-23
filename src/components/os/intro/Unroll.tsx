"use client";

import "./unroll.css";
import { useEffect, useRef } from "react";
import { loaded, status } from "@/components/room/stage";

/** the roll's thickness when nothing is flat yet, and what's left of it at the very end, next to the rug's width */
const THICK = 0.08;
const THIN = 0.018;
/** the whole rug never opens faster than this, in seconds */
const QUICKEST = 1.35;

/**
 * Poupie pushes the rolled-up rug open, as far as the room has loaded: when
 * nothing arrives she stops and leans on it. `onOpen` once it lies flat.
 */
export function Unroll({ onOpen, slowest = Infinity }: { onOpen?: () => void; /** open it anyway after so long, in ms */ slowest?: number }) {
  const root = useRef<HTMLDivElement>(null);
  const opened = useRef(onOpen);
  useEffect(() => {
    opened.current = onOpen;
  }, [onOpen]);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let raf = 0;
    let at = 0;
    let since = 0;
    let idle = 0;
    let before = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      since += dt * 1000;
      const here = status.get() !== "wait" || since > slowest;
      const to = here ? 1 : 0.05 + loaded.get() * 0.85;
      // she sets off and slows down like someone pushing something heavy
      const step = Math.min(to - at, (dt / QUICKEST) * Math.min(1, 0.3 + since / 500) * (here ? 1 : Math.min(1, 0.12 + (to - at) * 5)));
      at += Math.max(0, step);
      idle = step > dt * 0.02 ? 0 : idle + dt;
      el.toggleAttribute("data-run", idle < 0.12);
      el.style.setProperty("--e", at.toFixed(4));
      el.style.setProperty("--r", at >= 1 ? "0" : (THIN + (THICK - THIN) * Math.sqrt(1 - at)).toFixed(4));
      if (at >= 1) {
        el.removeAttribute("data-run");
        return opened.current?.();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [slowest]);
  return (
    <div ref={root} className="unroll" aria-hidden>
      <i className="unroll-shade" />
      <i className="unroll-rug" />
      <i className="unroll-roll" />
      <i className="unroll-dog" />
    </div>
  );
}
