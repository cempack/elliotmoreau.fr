"use client";

import { useEffect, useRef, useState } from "react";
import { useReduced } from "@/hooks/env";
import { useSky } from "../sky";
import { buildCity } from "../wallpaper/city";
import { lampsAt, relight } from "../wallpaper/light";
import { pinnedMs } from "../wallpaper/sunClock";

/** one pixel of the drawing, on the screen */
const DOT = 3;
/** how a picture came down the line in 2000: every eighth row first, then the ones between */
const PASSES = [8, 4, 2, 1];

/**
 * What the computer draws when it starts: Toulouse at this hour, coming in
 * pass by pass. Poupie trots in once it's there, and goes where it's touched.
 */
export function Postcard() {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const still = useReduced();
  const sky = useSky();
  const [size, setSize] = useState<{ W: number; H: number } | null>(null);
  const [there, setThere] = useState(false);
  const [dog, setDog] = useState({ x: -0.15, left: false, lasts: 0 });
  const [running, setRunning] = useState(false);
  const seen = useRef(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => {
      const W = Math.ceil(el.clientWidth / DOT);
      const H = Math.ceil(el.clientHeight / DOT);
      if (W > 40 && H > 30) setSize((s) => (s?.W === W && s.H === H ? s : { W, H }));
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !size) return;
    const { W, H } = size;
    c.width = W;
    c.height = H;
    const g = c.getContext("2d")!;
    const now = new Date();
    const ms = sky.mode === "auto" ? now.getTime() : pinnedMs(sky.phase, now);
    const city = buildCity(W, H);
    const img = new ImageData(W, H);
    relight(city, { ms, lamps: lampsAt(ms, city) }, new Uint32Array(img.data.buffer));
    if (still || seen.current) {
      g.putImageData(img, 0, 0);
      const id = requestAnimationFrame(() => setThere(true));
      return () => cancelAnimationFrame(id);
    }
    const full = document.createElement("canvas");
    full.width = W;
    full.height = H;
    full.getContext("2d")!.putImageData(img, 0, 0);
    let frame = 0;
    let row = 0;
    let pass = 0;
    const draw = () => {
      const step = PASSES[pass];
      for (let n = Math.ceil(H / step / 9); n > 0 && row < H; n--, row += step) g.drawImage(full, 0, row, W, 1, 0, row, W, step);
      if (row >= H) {
        row = 0;
        pass++;
      }
      if (pass < PASSES.length) frame = requestAnimationFrame(draw);
      else {
        seen.current = true;
        setThere(true);
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [size, sky.mode, sky.phase, still]);

  const go = (x: number) => {
    const to = Math.min(0.94, Math.max(0.06, x));
    setDog((d) => ({ x: to, left: to < d.x, lasts: still ? 0 : Math.abs(to - d.x) * 1.9 }));
    setRunning(!still);
  };
  useEffect(() => {
    if (!there) return;
    const id = requestAnimationFrame(() => {
      setDog({ x: 0.68, left: false, lasts: still ? 0 : 1.5 });
      setRunning(!still);
    });
    return () => cancelAnimationFrame(id);
  }, [there, still]);

  return (
    <div
      ref={box}
      className="os-term-card"
      aria-hidden
      onPointerUp={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        if (there) go((e.clientX - r.left) / r.width);
      }}
    >
      <canvas ref={canvas} />
      <i
        data-run={running || undefined}
        style={{ left: `${dog.x * 100}%`, transitionDuration: `${dog.lasts}s`, "--facing": dog.left ? -1 : 1 } as React.CSSProperties}
        onTransitionEnd={() => setRunning(false)}
      />
    </div>
  );
}
