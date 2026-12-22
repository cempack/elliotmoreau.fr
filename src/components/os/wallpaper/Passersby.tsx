"use client";

import { useEffect, useRef } from "react";
import { localHour, sunAt } from "@/lib/sun";
import type { City } from "./materials";
import { skyLight } from "./light";
import { sunScrub } from "./sunClock";

/**
 * The people of the wallpaper: walkers, bikes, cars and the odd bus on the
 * Pont Neuf, and gulls over the Garonne. How busy the bridge is follows the
 * hour in Toulouse (two rush hours, nearly nobody at four in the morning),
 * and after dark the cars bring their own light. One canvas at art
 * resolution, 12 frames a second, whole art pixels; paused with the tab.
 * With reduced motion there is one still frame of the same bridge.
 */

const FPS = 12;

type Kind = "walk" | "bike" | "car" | "bus";
type Actor = { kind: Kind; x: number; dir: 1 | -1; v: number; coat: string; step: number };
type Gull = { x: number; y: number; dx: number; phase: number };

const COATS = ["#e8604c", "#f2c14e", "#4f8fc4", "#efe6d6", "#5b4a72", "#7ab08a", "#d98a9a", "#3d4660"];
const PAINT = ["#d9483b", "#f0ede2", "#3f6fa8", "#e8b33f", "#59616e", "#8fb8a8"];

/** how many are out at an hour, 0 to 1 */
function bustle(h: number) {
  const peak = (at: number, w: number) => Math.exp(-(((h - at) / w) ** 2));
  return Math.min(1, 0.06 + 0.75 * peak(8.4, 1.3) + 0.55 * peak(12.8, 1.8) + 0.9 * peak(18.2, 2) + 0.35 * peak(21.5, 1.8));
}

const lit = (hex: string, amb: number[], k = 1) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number, i: number) => Math.min(255, Math.round(((n >> s) & 255) * Math.min(1, amb[i] * 1.12) * k));
  return `rgb(${c(16, 0)},${c(8, 1)},${c(0, 2)})`;
};

export function Passersby({ city, cell, now }: { city: City; cell: number; now: () => number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const clock = useRef(now);
  useEffect(() => {
    clock.current = now;
  }, [now]);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const { W, H, hz, bridge } = city;
    cv.width = W;
    cv.height = hz + 4;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // walkers' feet stand behind the parapet's coping
    const deckAt = (x: number) =>
      bridge.deck - Math.round(bridge.hump * Math.sin(Math.PI * Math.max(0, Math.min(1, (x - bridge.xa) / (bridge.xb - bridge.xa)))));
    const span = bridge.xb - bridge.xa;
    const big = span > 200;

    const make = (anywhere: boolean): Actor => {
      const r = Math.random();
      const kind: Kind = r < 0.52 ? "walk" : r < 0.72 ? "bike" : r < 0.95 || !big ? "car" : "bus";
      const dir = Math.random() < 0.5 ? 1 : -1;
      const v = { walk: 0.16, bike: 0.5, car: 0.95, bus: 0.7 }[kind] * (0.85 + Math.random() * 0.3);
      const x = anywhere ? bridge.xa + Math.random() * span : dir > 0 ? bridge.xa - 14 : bridge.xb + 14;
      const from = kind === "walk" || kind === "bike" ? COATS : PAINT;
      return { kind, x, dir, v, coat: kind === "bus" ? "#c8385a" : from[Math.floor(Math.random() * from.length)], step: Math.random() * 8 };
    };
    const crowd = (ms: number) => Math.max(1, Math.round(bustle(localHour(new Date(ms))) * (span / 15)));
    let actors: Actor[] = Array.from({ length: crowd(clock.current()) }, () => make(true));

    let gulls: Gull[] = [];
    let nextFlock = 20;
    const flock = () => {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const y = hz * (0.42 + Math.random() * 0.34);
      const n = 3 + Math.floor(Math.random() * 4);
      gulls = Array.from({ length: n }, (_, i) => ({
        x: (dir > 0 ? -6 : W + 6) - dir * i * (5 + Math.random() * 5),
        y: y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3 + Math.random() * 2,
        dx: dir * (0.7 + Math.random() * 0.12),
        phase: Math.random() * 6,
      }));
    };

    let light = skyLight(clock.current());
    let dark = false;
    let lightAt = -1;
    const relight = () => {
      const ms = sunScrub.get() ?? clock.current();
      if (Math.abs(ms - lightAt) < 60_000) return;
      lightAt = ms;
      light = skyLight(ms);
      dark = sunAt(ms).elevation < -2;
    };

    const px = (c: string, x: number, y: number, w = 1, h = 1) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y, w, h);
    };
    const actor = (a: Actor) => {
      const x = Math.round(a.x);
      const y = deckAt(x) - 2;
      const amb = light.amb;
      const ink = lit("#2a2230", amb);
      if (a.kind === "walk") {
        px(lit(a.coat, amb), x, y - 1, 1, 2);
        px(lit("#f0c3a0", amb), x, y - 2);
        if (Math.floor(a.step) % 4 < 2) px(ink, x - a.dir, y);
      } else if (a.kind === "bike") {
        px(ink, x - 2, y);
        px(ink, x + 2, y);
        px(lit(a.coat, amb), x, y - 2, 1, 2);
        px(lit("#f0c3a0", amb), x + (a.dir > 0 ? 1 : 0), y - 3);
        if (dark) px("#fff0b8", x + a.dir * 3, y - 1);
      } else {
        const w = a.kind === "bus" ? 14 : 6;
        const h = a.kind === "bus" ? 5 : 2;
        const l = x - (w >> 1);
        px(lit(a.coat, amb), l, y - h + 1, w, h);
        if (a.kind === "car") {
          px(lit(a.coat, amb, 0.86), l + 1, y - 2, w - 2, 1);
          px(dark ? "#5a5f86" : lit("#bfe0ea", amb), l + 2, y - 2, 2, 1);
        } else for (let k = 1; k < w - 1; k += 2) px(dark ? "#ffd98a" : lit("#cfe8ee", amb), l + k, y - 3, 1, 2);
        px(ink, l + 1, y + 1);
        px(ink, l + w - 2, y + 1);
        if (dark) {
          const nose = a.dir > 0 ? l + w : l - 1;
          px("#fff2c0", nose, y);
          ctx.globalAlpha = 0.35;
          px("#ffe6a0", a.dir > 0 ? nose + 1 : nose - 3, y, 3, 1);
          ctx.globalAlpha = 1;
          px("#ff5a4a", a.dir > 0 ? l : l + w - 1, y);
        }
      }
    };

    const draw = () => {
      relight();
      ctx.clearRect(0, 0, W, hz + 4);
      for (const kind of ["car", "bus", "bike", "walk"] as const) for (const a of actors) if (a.kind === kind) actor(a);
      // keep them on the bridge: the banks stand in front of its ends
      ctx.clearRect(0, bridge.deck - 14, bridge.xa, 18);
      ctx.clearRect(bridge.xb, bridge.deck - 14, W - bridge.xb, 18);
      const wing = dark ? "#8fa3d8" : lit("#ffffff", light.amb.map((v) => v + 0.25));
      for (const g of gulls) {
        const x = Math.round(g.x);
        const y = Math.round(g.y + Math.sin(g.phase * 0.18) * 1.5);
        const up = Math.floor(g.phase / 2) % 3;
        px(wing, x, y);
        px(wing, x - 1, y - (up === 0 ? 1 : 0));
        px(wing, x + 1, y - (up === 0 ? 1 : 0));
        px(wing, x - 2, y + (up === 0 ? -1 : up === 1 ? 0 : 1));
        px(wing, x + 2, y + (up === 0 ? -1 : up === 1 ? 0 : 1));
      }
    };

    const tick = () => {
      for (const a of actors) {
        a.x += a.v * a.dir;
        a.step += a.kind === "walk" ? 0.7 : 0;
      }
      actors = actors.filter((a) => a.x > bridge.xa - 20 && a.x < bridge.xb + 20);
      if (actors.length < crowd(sunScrub.get() ?? clock.current()) && Math.random() < 0.12) actors.push(make(false));
      for (const g of gulls) {
        g.x += g.dx;
        g.phase += 1;
      }
      gulls = gulls.filter((g) => g.x > -60 && g.x < W + 60);
      if (!gulls.length && --nextFlock <= 0) {
        flock();
        nextFlock = FPS * (dark ? 90 : 18 + Math.random() * 25);
      }
      draw();
    };

    draw();
    if (reduced) {
      const again = window.setInterval(draw, 60_000);
      return () => window.clearInterval(again);
    }
    let timer = 0;
    const sync = () => {
      window.clearInterval(timer);
      timer = document.hidden ? 0 : window.setInterval(tick, 1000 / FPS);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [city]);

  return <canvas ref={ref} className="os-wallpaper-people" style={{ width: city.W * cell, height: (city.hz + 4) * cell }} />;
}
