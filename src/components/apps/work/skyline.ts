import type { RepoInfo } from "@/lib/github";
import type { SkyLight } from "@/components/os/wallpaper/light";
const cols: Record<string, string> = {
  Go: "#9dc8bd",
  JavaScript: "#f2b883",
  TypeScript: "#91b5cc",
  Python: "#c4afc8",
  CSS: "#e5987c",
  QML: "#abd0be",
  Lua: "#a6b3cb",
  Shell: "#a5c59d",
  Rust: "#e59b7a",
  "C++": "#e4afab",
  C: "#91baca",
};
const others = "#b9bbc6";

export const colour = (language: string) => (Object.hasOwn(cols, language) ? cols[language] : others);
type Lot = { repo: RepoInfo; x: number; y: number; h: number; n: number; main: boolean };
function pt(x: number, y: number, z: number) {
  return [Math.round(640 + (x - y) * 117), Math.round(128 + (x + y) * 58 - z)];
}
// Fill a diamond from its centre. Render back to front so taller buildings occlude the street behind them.
export function layout(repos: RepoInfo[]) {
  const lots: Lot[] = [];
  const dim = Math.max(5, Math.ceil(Math.sqrt(repos.length + 3)));
  const mid = Math.floor(dim / 2);
  const cells = Array.from({ length: dim * dim }, (_, i) => ({ x: i % dim, y: Math.floor(i / dim) }));
  const dist = ({ x, y }: (typeof cells)[number]) => (x - mid) ** 2 + (y - mid) ** 2;
  cells.sort((a, b) => dist(a) - dist(b));
  repos.forEach((repo, n) => {
    const { x, y } = cells[n],
      main = !n;
    const h = main
      ? 153
      : Math.min(103, 28 + Math.round(Math.log(1 + (repo.size ?? (repo.stars + 1) * 200) / 35) * 11));
    lots.push({ x, y, repo, h, main, n });
  });
  const scale = 5 / dim;
  return lots
    .sort((a, b) => a.x + a.y - b.x - b.y)
    .map((l) => {
      const [x, y] = pt(l.x + 0.5, l.y + 0.5, l.h + 46);
      return { ...l, left: (640 + (x - 640) * scale) / 12.8, top: (128 + (y - 128) * scale) / 7.6, scale };
    });
}
/**
 * The city on its island: brick quays standing in the river, a street
 * between every plot, gardens where no project has been built yet. It is
 * lit by the wallpaper's own light; windows come on as the day goes.
 * With `only`, that one project's building stands alone at the foot of the
 * canvas, as the Grid and the Index show it.
 */
export function paint(ctx: CanvasRenderingContext2D, lots: ReturnType<typeof layout>, light: SkyLight, only?: string) {
  const day = light.sunUp,
    night = Math.min(1, light.stars + light.twilight * 0.6);
  // the sky's colour on everything, never so dark that the brick goes out
  const wash = light.amb.map((a, i) => Math.max([0.42, 0.44, 0.6][i], a) * (1.12 + day * 0.24) + light.sunTint[i] * 0.1 * day);
  let seed = 632;
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
    choose = (a: string[]) => a[Math.floor(r() * a.length)];
  const { width: W, height: H } = ctx.canvas;
  ctx.clearRect(0, 0, W, H);
  const sole = only && lots.find((l) => l.repo.name === only);
  if (only && !sole) return;
  ctx.save();
  const scale = sole ? 1 : (lots[0]?.scale ?? 1);
  if (sole) {
    const [x, y] = pt(sole.x + 0.5, sole.y + 0.5, 0);
    ctx.translate(W / 2 - x, H - 54 - y);
  }
  ctx.translate(640, 128);
  ctx.scale(scale, scale);
  ctx.translate(-640, -128);
  function poly(ps: number[][], c: string, o = 1) {
    ctx.fillStyle = c;
    ctx.globalAlpha = o;
    ctx.beginPath();
    for (const [x, y, z] of ps) {
      const [u, v] = pt(x, y, z);
      ctx.lineTo(u, v);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  function flat(x: number, y: number, z: number, w: number, d: number, c: string, o = 1) {
    poly(
      [
        [x, y, z],
        [x + w, y, z],
        [x + w, y + d, z],
        [x, y + d, z],
      ],
      c,
      o,
    );
  }
  function mix(c: string, k: number, lamp = false) {
    return (
      "#" +
      [1, 3, 5]
        .map((i, ch) =>
          Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * k * (lamp ? 1 : wash[ch])))
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  }
  function box(x: number, y: number, z: number, w: number, d: number, h: number, c: string) {
    poly(
      [
        [x, y + d, z],
        [x + w, y + d, z],
        [x + w, y + d, z + h],
        [x, y + d, z + h],
      ],
      mix(c, 0.84),
    );
    poly(
      [
        [x + w, y, z],
        [x + w, y + d, z],
        [x + w, y + d, z + h],
        [x + w, y, z + h],
      ],
      mix(c, 0.56),
    );
    flat(x, y, z + h, w, d, mix(c, 1));
  }
  function plot({ x: i, y: j, repo, n, h, main }: Lot) {
    // its own dice, so a building is the same one wherever it's drawn
    seed = 632 + n * 7919;
    const x = i + 0.075,
      y = j + 0.075;
    const c = colour(repo.language);
    const skyscraper = main || h > 96;
    box(x, y, 0, 0.85, 0.85, 6, "#c9b7a8");
    flat(x + 0.018, y + 0.018, 6, 0.814, 0.814, mix("#b5a59c", 1));
    const ox = x + 0.16,
      oy = y + 0.16;
    const shade = choose(["#d79078", "#e2ab8c", "#c67f6c", "#e9cba6", "#b9706c"]);
    for (let q = 0; q < 3; q++) {
      const a = x + 0.1 + 0.32 * q;
      box(a, y + 0.778, 6, 0.02, 0.02, 14, "#4a4358");
      if (night > 0.3) flat(a - 0.012, y + 0.768, 23, 0.044, 0.044, "#ffe0a0");
    }
    const width = skyscraper ? 0.39 : 0.54,
      pad = (0.54 - width) / 2,
      X = ox + pad,
      Y = oy + pad;
    box(ox - 0.038, oy - 0.038, 6, 0.616, 0.616, 7, "#e6d7c0");
    box(ox, oy, 13, 0.54, 0.54, 15, shade);
    box(ox - 0.02, oy - 0.02, 27, 0.58, 0.58, 4, "#efe0c6");
    box(X, Y, 30, width, width, h, shade);
    const z = 30 + h,
      steps = Math.round(width / 0.073);
    for (let f = 0; f < 2; f++) {
      const map = (a: number, b: number) => (f ? [X + width, Y + a, b] : [X + a, Y + width, b]);
      const wall = (u: number, l: number, w: number, H: number, col: string) =>
        poly([map(u, l), map(u + w, l), map(u + w, l + H), map(u, l + H)], col);
      wall(0.036, 16, 0.47, 10, mix("#4a3446", 1));
      for (let l = 0; l < 6; l++) wall(0.048 + l * 0.079, 16, 0.05, 8, r() < 0.25 + night * 0.4 ? "#ffd79a" : mix(c, f ? 0.6 : 0.85));
      for (let k = 0; k + 7 < h; k += 10) {
        
        for (let m = 0; m < steps; m++) {
          const on = r() < 0.06 + night * (main ? 0.72 : 0.42);
          const u = 0.03 + (m * (width - 0.045)) / steps,
            w = ((width - 0.045) / steps) * 0.58;
          // a stone sill under tall French windows; the lit ones ignore the hour
          wall(u - 0.004, 31 + k, w + 0.008, 1.4, mix("#f3e6ce", f ? 0.6 : 0.95));
          wall(u, 32.4 + k, w, 5.4, on ? mix(r() < 0.3 ? c : "#ffd592", f ? 0.86 : 1, true) : mix(choose(["#4d5f80", "#5b7393", "#3f4c6c"]), f ? 0.72 : 1));
        }
      }
      wall(0.008, 31, 0.014, h, mix(shade, 1.12));
      wall(width - 0.023, 31, 0.016, h, mix(shade, 0.6));
    }
    box(X - 0.015, Y - 0.015, z, width + 0.03, width + 0.03, 3, "#efe0c6");
    box(X - 0.02, Y - 0.02, z + 3, width + 0.04, width + 0.04, 3, c);
    box(X, Y, z + 6, width, width, 5, shade);
    flat(X + 0.032, Y + 0.032, z + 11, width - 0.064, width - 0.064, mix(c, 0.8));
    const a = X + width / 2,
      b = Y + width / 2;
    if (main || n % 4 === 0) {
      for (let f = 0; f < 3; f++) {
        const L = width * 0.65 - f * 0.056;
        box(a - L / 2, b - L / 2, z + 11 + f * 7, L, L, 6, f % 2 ? shade : c);
      }
      box(a - 0.018, b - 0.018, z + 29, 0.036, 0.036, 24, "#c4b8aa");
      box(a - 0.01, b - 0.01, z + 53, 0.02, 0.02, 12, "#ebc780");
      box(a - 0.015, b - 0.015, z + 65, 0.03, 0.03, 4, "#ff835b");
      if (main) {
        const [px, py] = pt(a, b, z + 69);
        ctx.fillStyle = "#ffde89";
        ctx.shadowColor = "#ff9550";
        ctx.shadowBlur = 15;
        ctx.fillRect(px - 3, py - 3, 6, 6);
        ctx.shadowBlur = 0;
      }
    } else {
      for (let k = 0; k < 2; k++) {
        box(X + 0.075, Y + 0.07 + k * 0.135, z + 11, 0.158, 0.103, 9, "#e6d7c0");
        for (let m = 0; m < 4; m++)
          flat(X + 0.09 + m * 0.032, Y + 0.085 + k * 0.135, z + 20, 0.016, 0.063, mix("#6b6472", 1));
      }
      if (width > 0.44) {
        box(X + 0.32, Y + 0.19, z + 11, 0.136, 0.253, 3, "#3a3450");
        for (let l = 0; l < 4; l++) flat(X + 0.327, Y + 0.2 + l * 0.06, z + 14, 0.12, 0.045, mix("#5d74b4", 1));
      }
    }
    if (n % 3 === 0) for (let k = 0; k < 3; k++) tree(x + 0.782, y + 0.17 + k * 0.185);
  }
  function tree(u: number, v: number, big = 1) {
    box(u - 0.008, v - 0.008, 5, 0.018, 0.018, 13, "#6a4a44");
    for (let l = 0; l < 3; l++) {
      const w = (0.13 - l * 0.032) * big;
      box(u - w / 2, v - w / 2, 15 + l * 7 * big, w, w, 8 * big, ["#4c7d4e", "#5f9a58", "#86ba68"][l]);
    }
  }
  function garden(i: number, j: number) {
    const x = i + 0.075,
      y = j + 0.075;
    box(x, y, 0, 0.85, 0.85, 6, "#c9b7a8");
    flat(x + 0.03, y + 0.03, 6, 0.79, 0.79, mix("#7fae62", 1));
    flat(x + 0.38, y + 0.03, 6, 0.09, 0.79, mix("#e6d2b0", 1));
    flat(x + 0.03, y + 0.38, 6, 0.79, 0.09, mix("#e6d2b0", 1));
    box(x + 0.33, y + 0.33, 6, 0.19, 0.19, 4, "#e6d7c0");
    flat(x + 0.35, y + 0.35, 10, 0.15, 0.15, mix("#7cc3d8", 1));
    for (const [a, b] of [[0.18, 0.18], [0.66, 0.16], [0.2, 0.66], [0.68, 0.68], [0.18, 0.44], [0.66, 0.44]]) tree(x + a, y + b, 0.8 + r() * 0.5);
  }
  if (sole) {
    plot(sole);
    ctx.restore();
    return;
  }
  // the island: brick quays with their stone coping, a pale line where the river laps
  const dim = Math.round(5 / scale),
    E = dim + 0.04,
    O = -0.04;
  poly([[O - 0.05, E + 0.05, -40], [E + 0.05, E + 0.05, -40], [E + 0.05, O - 0.05, -40], [E, O, -36], [E, E, -36], [O, E, -36]], mix("#ffffff", 1), 0.35);
  poly([[O, E, -38], [E, E, -38], [E, E, 0], [O, E, 0]], mix("#cf7d66", 0.86));
  poly([[E, O, -38], [E, E, -38], [E, E, 0], [E, O, 0]], mix("#cf7d66", 0.58));
  for (let f = 0; f < 2; f++) {
    const on = (u: number, z: number) => (f ? [E, u, z] : [u, E, z]);
    const k = f ? 0.6 : 0.9;
    for (let c = 1; c < 5; c++) poly([on(O, -6 - c * 7), on(E, -6 - c * 7), on(E, -5 - c * 7), on(O, -5 - c * 7)], mix("#a85f50", k));
    for (let u = 0.3; u < dim; u += 0.5) poly([on(u, -38), on(u + 0.2, -38), on(u + 0.2, -19), on(u + 0.15, -14), on(u + 0.05, -14), on(u, -19)], mix("#4a2c3c", k));
    poly([on(O, -5), on(E, -5), on(E, 0), on(O, 0)], mix("#efe0c6", k));
  }
  flat(O, O, 0, E - O, E - O, mix("#8b8494", 1));
  for (let i = 1; i < dim; i++)
    for (let u = 0.08; u < dim; u += 0.2) {
      flat(i - 0.006, u, 0, 0.012, 0.09, mix("#f0e6d2", 1), 0.75);
      flat(u, i - 0.006, 0, 0.09, 0.012, mix("#f0e6d2", 1), 0.75);
    }
  const built = new Set(lots.map((l) => l.x + "," + l.y));
  const cells = [
    ...lots.map((l) => ({ at: l.x + l.y, draw: () => plot(l) })),
    ...Array.from({ length: dim * dim }, (_, k) => [k % dim, Math.floor(k / dim)])
      .filter(([a, b]) => !built.has(a + "," + b))
      .map(([a, b]) => ({ at: a + b, draw: () => garden(a, b) })),
  ].sort((a, b) => a.at - b.at);
  cells.forEach((c) => c.draw());
  ctx.restore();
}
