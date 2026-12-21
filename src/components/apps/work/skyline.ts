import type { RepoInfo } from "@/lib/github";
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
export function paint(ctx: CanvasRenderingContext2D, lots: ReturnType<typeof layout>) {
  let seed = 632;
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
    choose = (a: string[]) => a[Math.floor(r() * a.length)];
  ctx.clearRect(0, 0, 1280, 760);
  ctx.save();
  const scale = lots[0]?.scale ?? 1;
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
  function mix(c: string, k: number) {
    return (
      "#" +
      [1, 3, 5]
        .map((i) =>
          Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * k))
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
      mix(c, 0.69),
    );
    poly(
      [
        [x + w, y, z],
        [x + w, y + d, z],
        [x + w, y + d, z + h],
        [x + w, y, z + h],
      ],
      mix(c, 0.42),
    );
    flat(x, y, z + h, w, d, c);
  }
  function plot({ x: i, y: j, repo, n, h, main }: Lot) {
    const x = i + 0.075,
      y = j + 0.075;
    const ink = "#151828",
      c = colour(repo.language);
    const skyscraper = main || h > 96;
    box(x, y, 0, 0.85, 0.85, 9, "#494d60");
    flat(x + 0.018, y + 0.018, 9, 0.814, 0.814, "#292f40");
    for (let k = 0; k < 4; k++) {
      const t = x + 0.13 + k * 0.159;
      flat(t, y + 0.817, 10, 0.12, 0.02, "#828096");
      box(t, y + 0.859, 0, 0.11, 0.015, 2, "#141623");
    }
    flat(x + 0.06, y + 0.06, 10, 0.665, 0.665, "#131729");
    const ox = x + 0.16,
      oy = y + 0.16;
    const shade = choose(["#827984", "#687488", "#74788d", "#89727a", "#718391"]);
    for (let q = 0; q < 3; q++) {
      const a = x + 0.1 + 0.32 * q;
      box(a, y + 0.778, 9, 0.02, 0.02, 12, "#706c84");
      box(a - 0.009, y + 0.77, 21, 0.04, 0.04, 3, "#ffd494");
    }
    const width = skyscraper ? 0.39 : 0.54,
      pad = (0.54 - width) / 2,
      X = ox + pad,
      Y = oy + pad;
    box(ox - 0.038, oy - 0.038, 9, 0.616, 0.616, 7, "#525572");
    box(ox, oy, 16, 0.54, 0.54, 12, shade);
    box(ox - 0.02, oy - 0.02, 27, 0.58, 0.58, 4, ink);
    box(X, Y, 30, width, width, h, shade);
    const z = 30 + h,
      steps = Math.round(width / 0.073);
    for (let f = 0; f < 2; f++) {
      const map = (a: number, b: number) => (f ? [X + width, Y + a, b] : [X + a, Y + width, b]);
      const wall = (u: number, l: number, w: number, H: number, col: string) =>
        poly([map(u, l), map(u + w, l), map(u + w, l + H), map(u, l + H)], col);
      wall(0.036, 17, 0.47, 8, "#28273e");
      for (let l = 0; l < 6; l++) wall(0.048 + l * 0.079, 18, 0.054, 6, r() > 0.46 ? c : "#57485c");
      for (let k = 0; k + 7 < h; k += 10) {
        wall(0.015, 31 + k, width - 0.03, 7, "#14162a");
        for (let m = 0; m < steps; m++) {
          const col =
            r() < (main ? 0.77 : 0.4)
              ? r() < 0.53
                ? c
                : "#ffd29e"
              : choose(["#34394b", "#41475b", "#252a38"]);
          wall(
            0.027 + (m * (width - 0.04)) / steps,
            32 + k,
            ((width - 0.04) / steps) * 0.7,
            4.4,
            mix(col, f ? 0.81 : 1),
          );
        }
      }
      wall(0.008, 31, 0.014, h, mix(shade, 1.42));
      wall(width - 0.023, 31, 0.016, h, mix(shade, 0.74));
    }
    box(X - 0.015, Y - 0.015, z, width + 0.03, width + 0.03, 3, ink);
    box(X - 0.02, Y - 0.02, z + 3, width + 0.04, width + 0.04, 3, c);
    box(X, Y, z + 6, width, width, 5, mix(shade, 1.25));
    flat(X + 0.032, Y + 0.032, z + 11, width - 0.064, width - 0.064, mix(shade, 0.72));
    const a = X + width / 2,
      b = Y + width / 2;
    if (main || n % 4 === 0) {
      for (let f = 0; f < 3; f++) {
        const L = width * 0.65 - f * 0.056;
        box(a - L / 2, b - L / 2, z + 11 + f * 7, L, L, 6, mix(shade, 1.4 - f * 0.21));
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
        box(X + 0.075, Y + 0.07 + k * 0.135, z + 11, 0.158, 0.103, 9, mix(shade, 1.32));
        for (let m = 0; m < 4; m++)
          flat(X + 0.09 + m * 0.032, Y + 0.085 + k * 0.135, z + 20, 0.016, 0.063, "#404562");
      }
      if (width > 0.44) {
        box(X + 0.32, Y + 0.19, z + 11, 0.136, 0.253, 3, ink);
        for (let l = 0; l < 4; l++) flat(X + 0.327, Y + 0.2 + l * 0.06, z + 14, 0.12, 0.045, "#737fa7");
      }
    }
    if (n % 3 === 0) {
      for (let k = 0; k < 3; k++) {
        const u = x + 0.782,
          v = y + 0.17 + k * 0.185;
        box(u, v, 8, 0.014, 0.014, 14, "#413952");
        for (let l = 0; l < 3; l++) {
          const w = 0.105 - l * 0.024;
          box(u - w / 2, v - w / 2, 20 + l * 7, w, w, 9, ["#316267", "#4e9083", "#7db993"][l]);
        }
      }
    }
  }
  lots.forEach(plot);
  ctx.restore();
}
