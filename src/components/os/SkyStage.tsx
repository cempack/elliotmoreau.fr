"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSky } from "./sky";
import { skyLight, type SkyLight } from "./wallpaper/light";
import { pinnedMs } from "./wallpaper/sunClock";
import { atLocalHour } from "@/lib/sun";
import "./sky-stage.css";

/**
 * A place for an app's own scene to stand, in the wallpaper's light: the
 * same sun, sky and water, on the same three-pixel grid. `bay` is a wide
 * river under the sky with low roofs on its horizon (Projects' city stands
 * in it); `sea` is open water from above (Atlas lays countries on it).
 * The water moves four times a second, whole art pixels, and holds still
 * under reduced motion.
 */

/** the light over Toulouse now, or for the pinned sky; fresh each minute */
export function useSkyLight(): SkyLight {
  const { mode, hour } = useSky();
  const minute = hour == null ? 720 : Math.round(hour * 60);
  return useMemo(() => {
    const today = new Date();
    return skyLight(mode === "auto" ? atLocalHour(minute / 60, today).getTime() : pinnedMs(mode, today));
  }, [mode, minute]);
}

type RGB = readonly number[];
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayer = (x: number, y: number) => B4[((y & 3) << 2) | (x & 3)];
const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i] - v) * t);
const pack = (c: RGB) => ((255 << 24) | (Math.min(255, c[2]) << 16) | (Math.min(255, c[1]) << 8) | Math.min(255, c[0])) >>> 0;
const hash = (x: number, y: number) => {
  const h = Math.imul(x * 374761393 + y * 668265263, 1274126177);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** is this point of the moon's disc lit, at a phase from new (0) through full (0.5)? */
function moonlit(nx: number, ny: number, phase: number) {
  const edge = Math.cos(2 * Math.PI * Math.min(0.88, Math.max(0.12, phase))) * Math.sqrt(Math.max(0, 1 - ny * ny));
  return phase < 0.5 ? nx > edge : nx < -edge;
}

export function paintBay(out: Uint32Array, W: number, H: number, L: SkyLight, frame: number) {
  const hz = Math.round(H * 0.46);
  const sunX = W * 0.76;
  const sunY = Math.round(hz * (1 - Math.min(0.72, Math.max(0.06, L.sun.elevation / 52))));
  const night = L.stars > 0.5;
  const r = Math.max(5, Math.round(Math.min(W, H) * 0.045));
  const at = (t: number) => {
    const f = Math.max(0, Math.min(0.999, t)) * 4;
    return mix(L.sky[Math.floor(f)], L.sky[Math.floor(f) + 1], f - Math.floor(f));
  };
  const bands = Array.from({ length: 17 }, (_, i) => at(i / 16));
  for (let y = 0; y < hz; y++) {
    for (let x = 0; x < W; x++) {
      const b = Math.min(16, Math.floor((y / hz) * 16 + bayer(x, y)));
      let c: RGB = bands[b];
      if (L.stars > 0.1 && hash(x, y) > 0.9965) c = mix(c, [235, 233, 225], L.stars * (0.3 + 0.7 * hash(y, x)));
      const d = Math.hypot(x + 0.5 - sunX, y + 0.5 - (night ? hz * 0.3 : sunY));
      if (d <= r && (night || L.sun.elevation > -2)) {
        c = night ? (moonlit((x + 0.5 - sunX) / r, (y + 0.5 - hz * 0.3) / r, L.moon.phase) ? [240, 238, 226] : mix(c, [90, 100, 150], 0.25)) : [255, 251, 232];
      } else if (!night) {
        const g = Math.max(0, 1 - d / (r * 8)) ** 2 * 5;
        c = mix(c, L.glow, Math.floor(g + bayer(x, y)) * 0.1);
      }
      out[y * W + x] = pack(c);
    }
  }
  // the far bank: roofs, a dome, a spire, hazy with distance
  const haze = mix(L.sky[4], [70, 60, 96].map((v, i) => v * L.amb[i] * 1.2), 0.42);
  const lamp: RGB = [255, 205, 130];
  let x = 0;
  while (x < W) {
    const w = 3 + Math.floor(hash(x, 3) * 9);
    const h = 3 + Math.floor(hash(x, 5) * H * 0.045);
    for (let i = x; i < Math.min(W, x + w); i++) for (let y = hz - h; y < hz; y++) out[y * W + i] = pack(L.stars > 0.3 && hash(i, y) > 0.95 ? lamp : haze);
    x += w;
  }
  const dome = Math.round(W * 0.16);
  const R = Math.max(5, Math.round(H * 0.045));
  for (let dy = -R * 2; dy <= 0; dy++) for (let dx = -R; dx <= R; dx++) if (dy > -R ? true : dx * dx + (dy + R) ** 2 <= R * R) out[(hz + dy) * W + dome + dx] = pack(haze);
  // the river: the sky upside down, deeper toward the viewer, combed by ripples
  const shine = night ? [226, 226, 214] : L.glow;
  for (let y = hz; y < H; y++) {
    const t = (y - hz) / (H - hz);
    const base = mix(at(0.92 - t * 0.62), L.water, 0.34 + t * 0.42);
    const light = pack(mix(base, L.sky[4], 0.2));
    const plain = pack(base);
    const lane = pack(mix(base, shine, 0.55));
    const step = 1 + Math.floor(t * 5);
    for (let x = 0; x < W; x++) {
      const run = Math.floor((x + (y % 2 ? frame : -frame) + hash(y, 9) * 64) / (3 + step * 2));
      const wave = hash(run, y) > 0.84;
      const off = Math.abs(x - sunX) / (r * (0.8 + t * 1.6));
      const glint = off < 1 && hash(x >> 1, y * 7 + (frame >> 1)) > 0.55 + off * 0.4 && y % 2 === 0;
      out[y * W + x] = glint ? lane : wave ? light : plain;
    }
  }
}

export function paintSea(out: Uint32Array, W: number, H: number, L: SkyLight, frame: number) {
  const deep = mix(L.water, L.sky[0], 0.4);
  const mid = mix(L.water, L.sky[2], 0.2);
  const tones = Array.from({ length: 9 }, (_, i) => mix(mid, deep, i / 8));
  const packed = tones.map(pack);
  const crest = tones.map((c) => pack(mix(c, L.sky[4], 0.26)));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.hypot((x / W - 0.58) * 1.25, y / H - 0.52) * 1.5;
      const b = Math.min(8, Math.floor(Math.min(1, d) * 8 + bayer(x, y) * 0.9));
      out[y * W + x] = packed[b];
    }
  }
  // short wave marks: a crest with two lower shoulders, each on its own slow beat
  const N = Math.round((W * H) / 420);
  for (let i = 0; i < N; i++) {
    const beat = (frame + Math.floor(hash(i, 1) * 24)) % 24;
    if (beat > 15) continue;
    const gen = Math.floor((frame + Math.floor(hash(i, 1) * 24)) / 24);
    const x = Math.floor(hash(i, gen * 3 + 7) * W);
    const y = Math.floor(hash(gen * 5 + 11, i) * H);
    const len = beat < 3 || beat > 12 ? 1 : 3;
    const d = Math.min(8, Math.floor(Math.min(1, Math.hypot((x / W - 0.58) * 1.25, y / H - 0.52) * 1.5) * 8));
    const put = (px: number, py: number) => {
      if (px >= 0 && px < W && py >= 0 && py < H) out[py * W + px] = crest[d];
    };
    for (let k = 0; k < len; k++) put(x + k, y);
    if (len > 1) {
      put(x - 1, y + 1);
      put(x + len, y + 1);
    }
  }
}

const SCENES = { bay: paintBay, sea: paintSea };

export function SkyStage({ scene, className = "" }: { scene: keyof typeof SCENES; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const light = useSkyLight();
  const [size, setSize] = useState<[number, number] | null>(null);
  useEffect(() => {
    const host = ref.current?.parentElement;
    if (!host) return;
    const watch = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width && height) setSize([Math.ceil(width / 3), Math.ceil(height / 3)]);
    });
    watch.observe(host);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx || !size) return;
    const [W, H] = size;
    cv.width = W;
    cv.height = H;
    const img = new ImageData(W, H);
    const out = new Uint32Array(img.data.buffer);
    let frame = 0;
    const draw = () => {
      SCENES[scene](out, W, H, light, frame);
      ctx.putImageData(img, 0, 0);
    };
    draw();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      frame++;
      draw();
    }, 250);
    return () => window.clearInterval(id);
  }, [size, light, scene]);
  return <canvas ref={ref} aria-hidden className={`sky-stage ${className}`} style={size ? { width: size[0] * 3, height: size[1] * 3 } : undefined} />;
}
