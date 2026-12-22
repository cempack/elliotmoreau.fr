import { LED_CELL, ledCells } from "@/components/os/terminal/led";

/**
 * A péniche, in art pixels. The hold's side is a board seven dots tall that
 * says what she carries: painted wood by day, lit from inside after dark.
 * `light` is the wallpaper's own light on things, so she sits in the hour.
 */
export type Livery = { hull: string; stripe: string; cabin: string; flag: string };
export const LIVERIES: Record<"music" | "code" | "post" | "focus", Livery> = {
  music: { hull: "#7d2f45", stripe: "#f2c879", cabin: "#f4e6cc", flag: "#f2c14e" },
  code: { hull: "#28506e", stripe: "#8fd0c4", cabin: "#f0ece0", flag: "#e8604c" },
  post: { hull: "#2f6650", stripe: "#f0d9a0", cabin: "#f6e7d2", flag: "#6fa8d8" },
  focus: { hull: "#a34a34", stripe: "#ffe2b0", cabin: "#f3e4d0", flag: "#5fb092" },
};

export const CABIN = 21;
const BOW = 15;
/** rows above the waterline, and the reflection under it */
export const FREEBOARD = 24;
const WATER_ROWS = 9;
export const BARGE_H = FREEBOARD + WATER_ROWS;
export const bargeWidth = (chars: number) => CABIN + chars * LED_CELL + 5 + BOW;

type Light = { amb: number[]; sun: number[]; sunUp: number; dark: boolean };

export function paintBarge(ctx: CanvasRenderingContext2D, o: { text: string; chars: number; scroll: number; livery: Livery; light: Light; frame: number }) {
  const { chars, livery, light, frame } = o;
  const W = bargeWidth(chars);
  const hold = chars * LED_CELL + 5;
  const k = light.amb.map((a, i) => Math.min(1.06, Math.max(0.36, a * 1.05) + light.sun[i] * 0.2 * light.sunUp));
  const shade = (hex: string, m = 1) => {
    const n = parseInt(hex.slice(1), 16);
    const c = (s: number, i: number) => Math.min(255, Math.round(((n >> s) & 255) * k[i] * m));
    return `rgb(${c(16, 0)},${c(8, 1)},${c(0, 2)})`;
  };
  const p = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  ctx.clearRect(0, 0, W, BARGE_H);
  const ink = shade("#2a1c2a");
  const deck = FREEBOARD - 7;

  // the hull: a long low box, its bow lifted and rounded, a stripe under the gunwale
  p(2, deck, W - 6, 7, shade(livery.hull));
  p(W - BOW + 4, deck - 1, BOW - 5, 1, shade(livery.hull, 1.1));
  p(W - BOW + 8, deck - 2, BOW - 8, 1, shade(livery.hull, 1.15));
  p(W - 4, deck, 3, 5, shade(livery.hull));
  p(1, deck, 1, 4, shade(livery.hull, 0.8));
  p(2, deck, W - 6, 1, shade(livery.hull, 1.35));
  p(2, deck + 2, W - 5, 1, shade(livery.stripe));
  p(2, deck + 5, W - 7, 2, shade(livery.hull, 0.62));
  for (let x = 28; x < W - 18; x += 24) p(x, deck + 3, 2, 3, ink);
  // the anchor's eye
  p(W - 8, deck + 1, 2, 2, ink);

  // the hold: the board, framed
  const x0 = CABIN;
  p(x0, 5, hold, 12, ink);
  p(x0 + 1, 6, hold - 2, 10, light.dark ? "#241a34" : shade("#fbf0d8"));
  p(x0, 4, hold, 1, shade(livery.stripe, 1.05));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 + 2, 6, hold - 4, 10);
  ctx.clip();
  ctx.fillStyle = light.dark ? "#ffc46a" : shade("#43203a");
  ledCells(o.text).forEach((cell, i) => {
    const gx = x0 + 3 + i * LED_CELL - o.scroll;
    if (gx < x0 - LED_CELL || gx > x0 + hold) return;
    for (let b = 0; b < 5; b++) {
      if (cell.mark & (16 >> b)) ctx.fillRect(gx + b, 6, 1, 1);
      cell.rows.forEach((row, r) => {
        if (row & (16 >> b)) ctx.fillRect(gx + b, 7 + r + (cell.mark ? 1 : 0), 1, 1);
      });
    }
  });
  ctx.restore();

  // the wheelhouse, its windows and the stovepipe
  p(4, 5, 14, 12, shade(livery.cabin));
  p(4, 5, 2, 12, shade(livery.cabin, 0.8));
  p(2, 3, 18, 2, shade(livery.hull, 1.2));
  p(2, 5, 18, 1, ink);
  const glass = light.dark ? "#ffd486" : shade("#9fd0dc");
  p(7, 7, 4, 4, ink);
  p(12, 7, 4, 4, ink);
  p(7, 7, 3, 3, glass);
  p(12, 7, 3, 3, glass);
  p(9, 13, 4, 4, shade(livery.stripe));
  p(15, 0, 2, 3, ink);
  // the skipper, at the wheel
  p(13, 8, 1, 1, shade("#e8b48c"));
  p(12, 9, 2, 1, shade("#3d5a86"));
  // a flag off the stern, stirring
  p(1, 8, 1, 9, ink);
  const wave = Math.floor(frame / 5) % 2;
  p(2, 8 + wave, 1, 3, shade(livery.flag));
  // geraniums on the foredeck
  const fx = W - BOW + 2;
  for (const dx of [0, 4]) {
    p(fx + dx, deck - 3, 3, 2, shade("#b5583e"));
    p(fx + dx, deck - 5, 3, 2, shade("#5f9a54"));
    p(fx + dx + 1, deck - 6, 1, 1, shade("#ff6a74"));
    p(fx + dx, deck - 5, 1, 1, shade("#ff6a74"));
  }
  // running light on the bow
  if (light.dark) p(W - 3, deck - 3, 1, 1, "#7dffb0");

  // her reflection, broken by the ripples, and the wash at the waterline
  for (let r = 0; r < WATER_ROWS; r++) {
    const sway = Math.round(Math.sin(r * 1.7 + frame * 0.22) * (0.4 + r * 0.16));
    ctx.globalAlpha = 0.5 - r * 0.045;
    ctx.drawImage(ctx.canvas, 0, FREEBOARD - 1 - r * 2, W, 1, sway, FREEBOARD + r, W, 1);
  }
  ctx.globalAlpha = 0.75;
  for (let x = 0; x < W; x += 1) if ((x * 7 + (frame >> 2) * 3) % 11 < 4) p(x, FREEBOARD, 1, 1, shade("#ffffff"));
  ctx.globalAlpha = 1;
}
