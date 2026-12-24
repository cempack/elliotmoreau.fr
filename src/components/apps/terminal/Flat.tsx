"use client";

import { useEffect, useRef } from "react";
import seats from "@/components/room/seats.json";
import type { SkyPhase } from "@/components/os/sky";
import type { Thing } from "./things";

/**
 * Without the live room, its photo is written in code instead: once, on a
 * canvas over it, with a hole where the thing that was named stands.
 */
const PAINT = [10, 21, 52];
let source: Promise<string> | null = null;

export function Flat({ named, said, phase }: { named: Thing | null; said: string; phase: SkyPhase }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // (Poupie moves about: the photo can't say where she is)
  const spot = named?.id === "poupie" ? undefined : named?.spot ?? ({ globe: "atlas", records: "now", typewriter: "contact", computer: "work", letters: "letters", lantern: "lantern", window: "window" } as Record<string, keyof typeof seats.wide | undefined>)[named?.id ?? ""];
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    let dead = false;
    const draw = async () => {
      const [W, H] = [window.innerWidth, window.innerHeight];
      const tall = W / H < 1.15;
      const hour = phase === "night" ? "night" : phase === "day" ? "day" : "dusk";
      const img = new Image();
      img.src = `/room/still-home-${hour}${tall ? "-tall" : ""}.webp`;
      source ??= fetch("/studio/source.txt").then((r) => (r.ok ? r.text() : ""));
      const code = said ? `${said} ` : (await source.catch(() => "")) || "elliot moreau ";
      await img.decode().catch(() => {});
      if (dead || !img.width) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const [cw, ch] = tall ? [5.6, 10] : [6, 11];
      const [cols, rows] = [Math.ceil(W / cw), Math.ceil(H / ch)];
      // the photo covers the window from its middle (room.css)
      const k = tall && W / H < 0.514 && img.width / img.height < 0.5 ? W / img.width : Math.max(W / img.width, H / img.height);
      const [pw, ph] = [img.width * k, img.height * k];
      const [px, py] = [(W - pw) / 2, (H - ph) / 2];
      const small = Object.assign(document.createElement("canvas"), { width: cols, height: rows }).getContext("2d", { willReadFrequently: true })!;
      small.imageSmoothingQuality = "high";
      small.drawImage(img, px / cw, py / ch, pw / cw, ph / ch);
      const of = small.getImageData(0, 0, cols, rows).data;
      cv.width = W * ratio;
      cv.height = H * ratio;
      const g = cv.getContext("2d")!;
      g.scale(ratio, ratio);
      g.drawImage(img, px, py, pw, ph);
      const seat = spot && spot !== "wall" ? seats[tall ? "tall" : "wide"][spot] : null;
      const hole = seat && seat[2] ? [px + seat[0] * pw, py + seat[1] * ph, seat[2] * pw, seat[3] * ph] : null;
      g.font = `700 ${ch * 0.88}px ${getComputedStyle(document.body).getPropertyValue("--font-mono") || "monospace"}`;
      g.textBaseline = "middle";
      const far = Math.hypot(W, H);
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
          const [X, Y] = [x * cw, y * ch];
          // the code thins out towards what was named
          const off = hole ? Math.hypot((X - hole[0]) / hole[2] - 0.5, (Y - hole[1]) / hole[3] - 0.5) * 2 : 9;
          g.globalAlpha = Math.min(1, Math.max(0, (off - 0.86) / 0.42));
          if (!g.globalAlpha) continue;
          const i = (y * cols + x) * 4;
          const p = [of[i], of[i + 1], of[i + 2]];
          const mean = (p[0] + p[1] + p[2]) / 3;
          const vivid = Math.min(1, (Math.max(...p) - Math.min(...p)) / (mean + 20));
          const near = Math.min(1, Math.hypot(X - W * 0.06, (Y - H * 0.88) * 1.6) / far / 0.4);
          const s = (0.35 + 0.65 * Math.min(1, vivid * 0.8 + Math.max(0, mean / 255 - 0.4) * 2)) * (0.3 + 0.7 * near);
          const mix = (a: number, gain: number) => `rgb(${p.map((v, n) => Math.round(PAINT[n] + (Math.min(255, v * gain + 16) - PAINT[n]) * a)).join()})`;
          g.fillStyle = mix(0.32 * s, 1);
          g.fillRect(X, Y, cw + 0.5, ch + 0.5);
          g.fillStyle = mix(Math.min(1, s * 1.15), 1.6);
          g.fillText(code[(y * cols + x) % code.length], X, Y + ch / 2);
        }
    };
    void draw();
    let t = 0;
    const again = () => {
      window.clearTimeout(t);
      t = window.setTimeout(draw, 150);
    };
    window.addEventListener("resize", again);
    return () => {
      dead = true;
      window.clearTimeout(t);
      window.removeEventListener("resize", again);
    };
  }, [spot, said, phase]);
  return <canvas ref={canvas} className="code-flat" aria-hidden />;
}
