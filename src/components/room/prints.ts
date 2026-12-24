import { breathe } from "./breathe";
import { CanvasTexture, LinearFilter, MirroredRepeatWrapping, NearestFilter, SRGBColorSpace } from "three";
import { SHEET_W } from "./sheet";
import { sleeveGrid } from "../apps/now/Cover";

/**
 * What the page prints onto things in the room: the letter in the
 * typewriter as it's written, the posts' covers, the sleeve and label of
 * the record that's on.
 */

const FONT = "EmPixel";

function sheet(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  return { c, g };
}
function texture(c: HTMLCanvasElement) {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  t.magFilter = NearestFilter;
  return t;
}
const ready = () => document.fonts.load(`20px ${FONT}`).catch(() => []);
const image = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const im = new Image();
    if (/^https?:/.test(src)) {
      im.crossOrigin = "anonymous";
      im.referrerPolicy = "no-referrer";
    }
    im.onload = () => done(im);
    im.onerror = () => done(null);
    im.src = src;
  });

function wrap(g: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && g.measureText(next).width > width) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

/** laid paper, close up: a cloudy pulp, fine lines from the mould, and here and there a fibre */
let pulp: HTMLCanvasElement | null = null;
function* pulping() {
  const N = 512;
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d")!;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // three sizes of cloud, each tiling
  const noise = [16, 64, 256].map((n) => ({ n, v: Float32Array.from({ length: n * n }, rnd) }));
  const sum = new Float32Array(N * N).fill(255);
  // (a line at a time: this is done while the page is still arriving)
  const line = new Float32Array(N);
  for (const [k, { n, v }] of noise.entries()) {
    yield;
    const deep = [9, 9, 13][k];
    const ease = (t: number) => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * n;
      const [iy, w] = [Math.floor(fy), ease(fy % 1)];
      const [up, down] = [iy * n, ((iy + 1) % n) * n];
      for (let i = 0; i < n; i++) line[i] = v[up + i] * (1 - w) + v[down + i] * w;
      line[n] = line[0];
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * n;
        const ix = fx | 0;
        sum[y * N + x] -= deep * (line[ix] + (line[ix + 1] - line[ix]) * ease(fx - ix));
      }
    }
  }
  yield;
  const d = g.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = sum[y * N + x] - (y % 8 < 2 ? 4 : 0) - (x % 128 < 2 ? 4 : 0);
      const i = (y * N + x) * 4;
      d.data[i] = v;
      d.data[i + 1] = v - 1;
      d.data[i + 2] = v - 5;
      d.data[i + 3] = 255;
    }
  g.putImageData(d, 0, 0);
  g.lineWidth = 1.2;
  for (let k = 0; k < 46; k++) {
    const [x, y, a] = [rnd() * N, rnd() * N, rnd() * 6.3];
    g.strokeStyle = k % 4 ? "#a98d6a3d" : "#fffdf6b0";
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9, x + Math.cos(a + 0.7) * (10 + rnd() * 12), y + Math.sin(a + 0.7) * (10 + rnd() * 12));
    g.stroke();
  }
  pulp = c;
}
function grain() {
  if (!pulp) for (const it = pulping(); !it.next().done; );
  return pulp!;
}
/** the same, made between two answers of the page */
async function paper() {
  if (!pulp) for (const it = pulping(); !it.next().done; ) await breathe();
}

/** a clean sheet, `w` by `h` CSS px */
export function sheetOf(w: number, h: number, scale: number) {
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.max(2, Math.round(h * scale));
  const g = c.getContext("2d")!;
  g.scale(scale, scale);
  g.fillStyle = "#fffdf8";
  g.fillRect(0, 0, w, h);
  g.save();
  g.globalCompositeOperation = "multiply";
  const tile = g.createPattern(grain(), "repeat")!;
  g.scale(0.5, 0.5);
  g.fillStyle = tile;
  g.fillRect(0, 0, w * 2, h * 2);
  g.restore();
  return { c, g };
}
/** what's drawn on a sheet, for the sheet in the room */
export function onPaper(c: HTMLCanvasElement) {
  const t = texture(c);
  t.magFilter = LinearFilter;
  // under the bar the paper simply goes on
  t.wrapT = MirroredRepeatWrapping;
  // how much paper this is, in metres
  t.userData.long = (c.height / c.width) * SHEET_W;
  return t;
}
/** the family the site's typewriter face was loaded under */
export const typeFace = async () => {
  const face = getComputedStyle(document.documentElement).getPropertyValue("--font-type").trim() || "Courier New";
  await document.fonts.load(`16px ${face}`).catch(() => []);
  return face;
};

/** the sheet in the typewriter while nobody writes on it: the letter as it was left */
export async function letter(subject: string, body: string, greeting: string) {
  const face = getComputedStyle(document.documentElement).getPropertyValue("--font-show").trim() || "sans-serif";
  await Promise.all([500, 700].map((w) => document.fonts.load(`${w} 22px ${face}`).catch(() => [])));
  await paper();
  const [w, h] = [560, 458];
  const { c, g } = sheetOf(w, h, 1.6);
  g.fillStyle = "#071433";
  g.font = `700 46px ${face}`;
  const head = subject.trim() ? wrap(g, subject.trim(), 480).slice(0, 2) : [];
  head.forEach((l, i) => g.fillText(l, 40, 84 + i * 48));
  g.font = `500 27px ${face}`;
  const top = 78 + head.length * 52;
  const lines = wrap(g, body || greeting, 480);
  const room = Math.floor((h - 40 - top) / 38);
  lines.slice(-Math.max(1, room)).forEach((l, i) => g.fillText(l, 40, top + i * 38));
  return onPaper(c);
}

/** a cover (apps/writing/cover.ts), for the book in the room */
export const printed = (c: HTMLCanvasElement) => texture(c);

/** a record's sleeve: the album's own cover when it lets itself be read, or one drawn from its name */
export async function sleeve(src: string | null | undefined, seed: string, px = 480) {
  const im = src ? await image(src) : null;
  const { c, g } = sheet(px, px);
  if (im) {
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(im, 0, 0, px, px);
    try {
      g.getImageData(0, 0, 1, 1);
      const t = texture(c);
      t.magFilter = LinearFilter;
      return t;
    } catch {
      return sleeve(null, seed, px);
    }
  }
  const n = 48;
  const inks = sleeveGrid(seed, n);
  inks.forEach((row, y) =>
    row.forEach((ink, x) => {
      g.fillStyle = ink;
      g.fillRect((x * px) / n, (y * px) / n, px / n + 0.5, px / n + 0.5);
    })
  );
  return texture(c);
}

/** the note taped up by the turntable: a heading, how to open it, then what it says as pairs of a small line and a big one */
export async function note(title: string, lines: [string, string][], open: string) {
  const [face] = await Promise.all([typeFace(), ready()]);
  const { c, g } = sheet(896, 524);
  // read from two metres away: big letters, and ink as black as the light on this wall leaves it
  const black = "#0d090b";
  g.imageSmoothingEnabled = true;
  g.fillStyle = "#fffdf4";
  g.fillRect(4, 20, 888, 500);
  // printer paper: a green band every other line, and the holes that fed it through
  g.fillStyle = "#c3dfc4";
  for (let y = 128; y < 480; y += 256) g.fillRect(4, y, 888, 128);
  g.fillStyle = "#a59b88";
  for (const x of [50, 844]) for (let y = 20; y < 520; y += 14) g.fillRect(x, y, 2, 7);
  g.globalCompositeOperation = "destination-out";
  for (const x of [27, 869])
    for (let y = 46; y < 512; y += 48) {
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fill();
    }
  g.globalCompositeOperation = "source-over";
  g.fillStyle = black;
  g.font = `72px ${FONT}`;
  g.fillText(title, 74, 104);
  g.fillStyle = "#a3200e";
  g.font = `700 42px ${face}`;
  g.textAlign = "right";
  g.fillText(open, 820, 100);
  g.fillRect(820 - g.measureText(open).width, 110, g.measureText(open).width, 4);
  g.textAlign = "left";
  g.fillStyle = black;
  lines.slice(0, 3).forEach(([k, v], i) => {
    const y = 128 + i * 128;
    g.font = `700 36px ${face}`;
    g.fillText(k, 74, y + 45);
    g.font = `700 54px ${face}`;
    let s = v;
    while (g.measureText(s).width > 746 && s.length > 4) s = `${s.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
    g.fillText(s, 74, y + 101);
  });
  g.fillStyle = "#e3cf9c";
  g.fillRect(350, 0, 196, 44);
  const t = texture(c);
  t.magFilter = LinearFilter;
  return t;
}
