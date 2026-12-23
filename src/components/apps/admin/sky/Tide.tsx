"use client";

import { useEffect, useRef, useState } from "react";
import { drawWater, levelAt, swell } from "./water";

/** a moment of the period: how much, and how both are said */
export type Moment = { key: string; value: number; when: string; said: string };

/** where nothing at all leaves the river, and where the most brings it (down the picture) */
const LOW = 0.9;
const HIGH = 0.5;

/**
 * The river in flood: a period's figures as the height of the water, laid
 * over the picture of the Garonne. A paper boat floats on the latest
 * moment with its figure; it sails to wherever you point (or to the next
 * moment with the arrow keys). The highest water keeps its mark.
 */
export function Tide({
  w,
  h,
  moments,
  last = moments.length - 1,
  rest = last,
  light,
  inset = 0,
  label,
  describedBy,
}: {
  w: number;
  h: number;
  moments: Moment[];
  /** the latest one there is a figure for */
  last?: number;
  /** where the boat waits */
  rest?: number;
  /** the hour (ms) the water is lit at, along the picture (0 to 1); keep the function */
  light: (u: number) => number;
  /** how far from the edges the first and the last moments stay */
  inset?: number;
  label: string;
  describedBy?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const n = moments.length;
  const values = moments.map((m) => m.value);
  const peak = values.indexOf(Math.max(...values));
  const height = swell(values, (w - 2 * inset) / n);
  const x = (i: number) => Math.max(14, Math.min(w - 14, inset + ((i + 0.5) / n) * (w - 2 * inset)));
  const y = (i: number) => h * (LOW - (LOW - HIGH) * height(i));
  const known = values.join();

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const vs = known.split(",").map(Number);
    const high = swell(vs, (w - 2 * inset) / vs.length);
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const cell = Math.round((w > 2000 ? 3 : 2) * dpr) / dpr;
    const W = Math.ceil(w / cell);
    const H = Math.ceil(h / cell);
    cv.style.width = `${W * cell}px`;
    cv.style.height = `${H * cell}px`;
    drawWater(
      cv,
      W,
      H,
      (c) => H * (LOW - (LOW - HIGH) * high((((c + 0.5) * cell - inset) / (w - 2 * inset)) * vs.length - 0.5)),
      (c) => light(Math.floor((c / W) * 96) / 96),
    );
  }, [known, w, h, light, inset]);

  const here = Math.min(at ?? rest, n - 1);
  const pick = (clientX: number, el: Element) => {
    const r = el.getBoundingClientRect();
    setAt(Math.max(0, Math.min(last, Math.floor(((clientX - r.left - inset) / (r.width - 2 * inset)) * n))));
  };
  // at rest its label is under it, in the water, clear of the waves beside it; under a finger it's over it
  const under = at === null && h - y(here) > 46;
  const side = (i: number) => (x(i) < 90 ? "start" : x(i) > w - 90 ? "end" : undefined);
  return (
    <div
      className="adm-tide"
      tabIndex={0}
      role="img"
      aria-label={label}
      aria-describedby={describedBy}
      onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
      onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}
      onBlur={() => setAt(null)}
      onKeyDown={(e) => {
        const to = { ArrowLeft: Math.max(0, here - 1), ArrowRight: Math.min(last, here + 1), Home: 0, End: last }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        setAt(to);
      }}
    >
      <canvas ref={canvas} aria-hidden />
      {values[peak] > 0 && (under ? peak !== here : Math.abs(x(peak) - x(here)) > 150) && (
        <span className="adm-mark" data-side={side(peak)} style={{ left: x(peak), top: y(peak) - 12 }}>
          <b>{moments[peak].said}</b> <span>{moments[peak].when}</span>
        </span>
      )}
      {values[here] !== undefined && (
        <span className="adm-sail" style={{ transform: `translate(${Math.round(x(here))}px, ${Math.round(y(here))}px)` }}>
          <i className="adm-boat" />
          <span className="adm-mark" data-side={side(here)} data-under={under || undefined}>
            <b>{moments[here].said}</b> <span>{moments[here].when}</span>
          </span>
        </span>
      )}
      <span className="sr-only" aria-live="polite">
        {at != null && `${moments[here].when}: ${moments[here].said}`}
      </span>
    </div>
  );
}

/** the same water without its picture, for a corner of a page: a level a day, each with its figure */
export function Ponds({ moments, light }: { moments: Moment[]; light: number }) {
  const box = useRef<HTMLOListElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const values = moments.map((m) => m.value);
  const most = Math.max(1, ...values);
  const known = values.join();
  useEffect(() => {
    const el = box.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    const vs = known.split(",").map(Number);
    const max = Math.max(1, ...vs);
    const draw = () => {
      const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
      const cell = Math.round(2 * dpr) / dpr;
      const W = Math.ceil(el.clientWidth / cell);
      const H = Math.ceil(cv.parentElement!.clientHeight / cell);
      if (!W || !H) return;
      cv.style.width = `${W * cell}px`;
      cv.style.height = `${H * cell}px`;
      drawWater(cv, W, H, (c) => H * (1 - 0.1 - 0.9 * (levelAt(vs, ((c + 0.5) / W) * vs.length - 0.5) / max)), () => light);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [known, light]);
  return (
    <ol ref={box} className="adm-ponds">
      <li aria-hidden className="adm-ponds-water">
        <canvas ref={canvas} />
      </li>
      {moments.map((m, i) => (
        <li key={m.key} style={{ "--v": m.value / most } as React.CSSProperties}>
          <span>{m.when}</span>
          <b>{m.said}</b>
          {i === moments.length - 1 && <i className="adm-boat" />}
        </li>
      ))}
    </ol>
  );
}
