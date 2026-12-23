"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { paint, type Painting } from "./paint";
import { toulouse } from "./toulouse";

/* ── one painter for the page, and the last few paintings kept ── */

let worker: Worker | null | undefined;
let seq = 0;
const asked = new Map<number, (px: Uint32Array<ArrayBuffer> | null, rough?: boolean) => void>();

function painter() {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./paint.worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", (e: MessageEvent<{ id: number; px: Uint32Array<ArrayBuffer>; rough?: boolean }>) => {
      asked.get(e.data.id)?.(e.data.px, e.data.rough);
      if (!e.data.rough) asked.delete(e.data.id);
    });
    worker.addEventListener("error", () => {
      worker = null;
      for (const done of asked.values()) done(null);
      asked.clear();
    });
  } catch {
    worker = null;
  }
  return worker;
}

/** in pixels: about eight of the day's */
const KEEP = 1_500_000;
let held = 0;
const kept = new Map<string, Uint32Array<ArrayBuffer>>();
const keyOf = (p: Painting) => [p.W, p.H, p.from, p.to].join();

/** Has a picture painted: `show` gets it (at once if it's kept), perhaps a rough one first. Returns the way to call it off. */
export function order(p: Painting, show: (px: Uint32Array<ArrayBuffer>) => void): () => void {
  const ready = kept.get(keyOf(p));
  if (ready) {
    show(ready);
    return () => {};
  }
  const finish = (px: Uint32Array<ArrayBuffer>) => {
    const key = keyOf(p);
    held += px.length - (kept.get(key)?.length ?? 0);
    kept.set(key, px);
    for (const [k, old] of kept) {
      if (held <= KEEP || k === key) break;
      kept.delete(k);
      held -= old.length;
    }
    show(px);
  };
  const w = painter();
  if (!w) {
    const wait = setTimeout(() => finish(paint(p)));
    return () => clearTimeout(wait);
  }
  const id = ++seq;
  asked.set(id, (px, rough) => (rough && px ? show(px) : finish(px ?? paint(p))));
  w.postMessage({ id, ...p });
  return () => {
    if (asked.delete(id)) w.postMessage({ drop: id });
  };
}

/** the painter's script fetched ahead of its first picture */
export const wakePainter = () => void painter();

/** an hour's place in a picture of the day a screen of which is one hour: sky.webp, until it's painted */
export const skyAt = (ms: number) => `${(((toulouse(ms).hour - 0.5) / 23) * 100).toFixed(1)}%`;

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The river across the top of a page: at one instant (`from` alone), or
 * over a stretch of time, a column for each moment. Two CSS pixels to a
 * painted one, on whole screen pixels so they stay sharp. What's laid
 * over it is told the size it has to fit.
 */
export function River({
  from,
  to = from,
  tall,
  label,
  children,
}: {
  from: number;
  to?: number;
  /** how much of the page it takes: a strip, a letter's sky, the day, the figures, a part of a page, or all of it */
  tall: "strip" | "letter" | "day" | "tide" | "part" | "page";
  /** what it shows, for whoever can't see it */
  label?: string;
  children?: (size: { w: number; h: number }) => React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useBeforePaint(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width) setSize((s) => (s?.w === width && s.h === height ? s : { w: width, h: height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useBeforePaint(() => {
    const cv = canvas.current;
    if (!cv || !size) return;
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    const cell = Math.round((size.w > 2000 ? 3 : 2) * dpr) / dpr;
    const p = { W: Math.ceil(size.w / cell), H: Math.ceil(cv.parentElement!.clientHeight / cell), from, to };
    const show = (px: Uint32Array<ArrayBuffer>) => {
      cv.width = p.W;
      cv.height = p.H;
      cv.style.width = `${p.W * cell}px`;
      cv.style.height = `${p.H * cell}px`;
      cv.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), p.W, p.H), 0, 0);
      cv.dataset.painted = "";
    };
    return order(p, show);
  }, [size, from, to]);

  return (
    <div ref={box} className="adm-river" data-tall={tall} data-day={to > from || undefined} style={to > from ? undefined : ({ "--at": skyAt(from) } as React.CSSProperties)}>
      <div className="adm-river-view" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
        <canvas ref={canvas} />
      </div>
      {size && children?.(size)}
    </div>
  );
}
