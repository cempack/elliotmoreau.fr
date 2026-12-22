import { CanvasTexture, LinearFilter, MirroredRepeatWrapping, NearestFilter, SRGBColorSpace } from "three";
import { SHEET_W } from "./sheet";
import { sleeveGrid } from "../apps/now/Cover";

/**
 * What the page prints onto things in the room: the letter in the
 * typewriter as it's written, the posts' covers, the sleeve and label of
 * the record that's on.
 */

/** the folder of this build's files (next.config.ts) */
const FILES = process.env.ROOM_FILES ?? "/room/";
const FONT = "EmPixel";
const ink = "#33203a";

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

/** a clean sheet of airmail paper, `w` by `h` CSS px: laid lines, and the stripes along its top edge */
/** laid paper, close up: a cloudy pulp, fine lines from the mould, and here and there a fibre */
let pulp: HTMLCanvasElement | null = null;
function grain() {
  if (pulp) return pulp;
  const N = 512;
  pulp = document.createElement("canvas");
  pulp.width = pulp.height = N;
  const g = pulp.getContext("2d")!;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // three sizes of cloud, each tiling
  const noise = [16, 64, 256].map((n) => ({ n, v: Float32Array.from({ length: n * n }, rnd) }));
  const at = ({ n, v }: (typeof noise)[number], x: number, y: number) => {
    const [fx, fy] = [(x / N) * n, (y / N) * n];
    const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
    const [u, w] = [fx - ix, fy - iy].map((t) => t * t * (3 - 2 * t));
    const p = (a: number, b: number) => v[((iy + b) % n) * n + ((ix + a) % n)];
    return (p(0, 0) * (1 - u) + p(1, 0) * u) * (1 - w) + (p(0, 1) * (1 - u) + p(1, 1) * u) * w;
  };
  const d = g.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = 255 - 9 * at(noise[0], x, y) - 9 * at(noise[1], x, y) - 13 * at(noise[2], x, y) - (y % 8 < 2 ? 4 : 0) - (x % 128 < 2 ? 4 : 0);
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
  return pulp;
}

export function sheetOf(w: number, h: number, scale: number, whole = false) {
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.max(2, Math.round(h * scale));
  const g = c.getContext("2d")!;
  g.scale(scale, scale);
  g.fillStyle = "#fbf5e6";
  g.fillRect(0, 0, w, h);
  // air mail all the way round: what's left of it on the wings is what makes the plane this letter
  const edge = (long: number) => {
    // slimmer on a phone's sheet, where the words need the width
    const [wide, deep] = w < 480 ? [17, 6] : [24, 9];
    g.save();
    // a clean corner where two edges meet
    g.beginPath();
    g.moveTo(3, 3);
    g.lineTo(long - 3, 3);
    g.lineTo(long - 3 - deep, 3 + deep);
    g.lineTo(3 + deep, 3 + deep);
    g.clip();
    for (let x = -wide, i = 0; x < long + wide; x += wide, i++) {
      if (i % 2) continue;
      g.fillStyle = i % 4 ? "#2f5d9e" : "#c23a2c";
      g.beginPath();
      g.moveTo(x, 3 + deep);
      g.lineTo(x + deep, 3);
      g.lineTo(x + deep + wide, 3);
      g.lineTo(x + wide, 3 + deep);
      g.fill();
    }
    g.restore();
  };
  edge(w);
  for (const [x, y, turn, long] of [[w, 0, 1, h], [w, h, 2, w], [0, h, 3, h]] as const) {
    // a sheet still in the machine has its foot behind the roller
    if (turn === 2 && !whole) continue;
    g.save();
    g.translate(x, y);
    g.rotate((turn * Math.PI) / 2);
    edge(long);
    g.restore();
  }
  // the grain goes over the printed edge too: ink sinks into paper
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
  const face = await typeFace();
  const [w, h] = [560, 458];
  const { c, g } = sheetOf(w, h, 1.6);
  g.fillStyle = "#a3301f";
  g.font = `700 21px ${face}`;
  const head = wrap(g, subject.trim(), 480).slice(0, 2);
  head.forEach((l, i) => g.fillText(l, 38, 62 + i * 30));
  g.fillStyle = ink;
  g.font = `21px ${face}`;
  const top = head.length && head[0] ? 72 + head.length * 32 : 62;
  const lines = wrap(g, body || greeting, 480);
  const room = Math.floor((h - 40 - top) / 30);
  lines.slice(-Math.max(1, room)).forEach((l, i) => g.fillText(l, 38, top + i * 30));
  return onPaper(c);
}

/** a post as a cloth-bound book */
export async function cover(o: { title: string; topic: string; cloth: string; art: string; /** one word, set as large as the cover takes */ big?: boolean }) {
  await ready();
  const { c, g } = sheet(500, 700);
  g.fillStyle = o.cloth;
  g.fillRect(0, 0, 500, 700);
  // the weave
  g.fillStyle = "rgb(255 255 255 / 0.035)";
  for (let x = 0; x < 500; x += 4) g.fillRect(x, 0, 2, 700);
  g.fillStyle = "rgb(0 0 0 / 0.05)";
  for (let y = 0; y < 700; y += 4) g.fillRect(0, y, 500, 2);
  const im = await image(o.art);
  if (im) {
    const s = Math.max(404 / im.width, 300 / im.height);
    const w = 404 / s;
    const h = 300 / s;
    g.imageSmoothingEnabled = !o.art.startsWith("/");
    g.drawImage(im, (im.width - w) / 2, (im.height - h) / 2, w, h, 48, 352, 404, 300);
  }
  g.strokeStyle = "#e9c98f";
  g.lineWidth = 5;
  g.strokeRect(28, 28, 444, 644);
  g.fillStyle = "#e9c98f";
  g.font = `28px ${FONT}`;
  g.fillText(o.topic, 52, 80);
  g.fillStyle = "#fff5e3";
  const size = o.big ? 96 : o.title.length > 60 ? 42 : o.title.length > 34 ? 50 : 60;
  g.font = `${size}px ${FONT}`;
  wrap(g, o.title, 400)
    .slice(0, 5)
    .forEach((l, i) => g.fillText(l, 52, 82 + (i + 1) * size * 1.02));
  return texture(c);
}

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

/** the note taped up by the turntable: a heading, then what it says as pairs of a small line and a big one */
export async function note(title: string, lines: [string, string][]) {
  await ready();
  const { c, g } = sheet(616, 480);
  const sans = getComputedStyle(document.body).fontFamily;
  g.imageSmoothingEnabled = true;
  g.fillStyle = "#fffdf4";
  g.fillRect(8, 18, 600, 454);
  // printer paper: a green band every other line, and the holes that fed it through
  g.fillStyle = "#cfe6cf";
  for (let y = 140; y < 460; y += 96) g.fillRect(8, y, 600, 48);
  g.fillStyle = "#b9b19f";
  for (const x of [48, 567]) for (let y = 18; y < 472; y += 12) g.fillRect(x, y, 2, 6);
  g.globalCompositeOperation = "destination-out";
  for (const x of [28, 588])
    for (let y = 46; y < 470; y += 48) {
      g.beginPath();
      g.arc(x, y, 8, 0, Math.PI * 2);
      g.fill();
    }
  g.globalCompositeOperation = "source-over";
  g.fillStyle = ink;
  g.font = `58px ${FONT}`;
  g.fillText(title, 72, 106);
  lines.slice(0, 2).forEach(([k, v], i) => {
    const y = 186 + i * 140;
    g.fillStyle = "#4c4a48";
    g.font = `560 33px ${sans}`;
    g.fillText(k, 72, y);
    g.fillStyle = ink;
    g.font = `680 48px ${sans}`;
    let s = v;
    while (g.measureText(s).width > 470 && s.length > 4) s = s.slice(0, -2).trimEnd() + "…";
    g.fillText(s, 72, y + 52);
    g.fillStyle = "#ad3521aa";
    g.fillRect(72, y + 62, g.measureText(s).width, 3);
  });
  g.fillStyle = "#e3cf9c";
  g.fillRect(222, 0, 172, 42);
  const t = texture(c);
  t.magFilter = LinearFilter;
  return t;
}

export type Pin = { id: string; name: string; lat: number; lon: number; been: boolean; home: boolean };
/** the world with every place pinned, and a red thread from home to the one that's open */
export async function world(pins: Pin[], open: string | null) {
  const [im] = await Promise.all([image(`${FILES}t-earth.webp`), ready()]);
  if (!im) return null;
  const K = 3;
  const W = 720 * K;
  const H = 360 * K;
  const { c, g } = sheet(W, H);
  g.drawImage(im, 0, 0, W, H);
  const at = (p: { lat: number; lon: number }) => [((p.lon + 180) / 360) * 720, ((90 - p.lat) / 180) * 360] as const;
  const dot = (x: number, y: number, r: number, colour: string) => {
    g.fillStyle = colour;
    g.fillRect(Math.round(x - r) * K, Math.round(y - r) * K, Math.round(r * 2) * K, Math.round(r * 2) * K);
  };
  const home = pins.find((p) => p.home);
  const to = pins.find((p) => p.id === open);
  if (home && to && to !== home) {
    // the shortest way over the ball
    const v = (p: Pin) => {
      const [a, b] = [(p.lat * Math.PI) / 180, (p.lon * Math.PI) / 180];
      return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)];
    };
    const [a, b] = [v(home), v(to)];
    const w = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) || 1e-6;
    const n = Math.ceil(w * 60);
    for (let i = 0; i <= n; i++) {
      if (i % 4 === 3) continue;
      const t = i / n;
      const p = a.map((q, k) => (Math.sin((1 - t) * w) * q + Math.sin(t * w) * b[k]) / Math.sin(w));
      const [x, y] = at({ lat: (Math.asin(p[2]) * 180) / Math.PI, lon: (Math.atan2(p[1], p[0]) * 180) / Math.PI });
      dot(x, y, 1.5, "#d8361f");
    }
  }
  for (const p of pins) {
    const [x, y] = at(p);
    const big = p === to;
    dot(x, y, big ? 5 : 3, "#2b1f2d");
    dot(x, y, big ? 4 : 2, p.home ? "#fff3dc" : p.been ? "#e2452c" : "#f2c14a");
  }
  if (to) {
    const [x, y] = at(to);
    g.font = `${17 * K}px ${FONT}`;
    const w = g.measureText(to.name).width + 10 * K;
    const left = Math.round(x) * K - w / 2;
    const top = Math.round(y + 9) * K;
    g.fillStyle = "#2b1f2d";
    g.fillRect(left - K, top - K, w + 2 * K, 21 * K);
    g.fillStyle = "#fcf4e1";
    g.fillRect(left, top, w, 19 * K);
    g.fillStyle = "#2b1f2d";
    g.textBaseline = "middle";
    g.fillText(to.name, left + 5 * K, top + 10 * K);
  }
  return [texture(c), texture(c)] as const;
}

/** a luggage tag, its name in the visitor's language */
export async function tag(spot: string, name: string) {
  const [im] = await Promise.all([image(`${FILES}t-sign${spot}.webp`), ready()]);
  if (!im) return null;
  const { c, g } = sheet(160, 200);
  g.drawImage(im, 0, 0);
  g.fillStyle = "#f6e7c6";
  g.fillRect(0, 128, 160, 72);
  g.fillStyle = ink;
  g.font = `56px ${FONT}`;
  const size = Math.min(56, (56 * 146) / g.measureText(name).width);
  g.font = `${size}px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  // a heavier line: it is read from across the room
  g.strokeStyle = ink;
  g.lineWidth = size * 0.09;
  g.strokeText(name, 80, 166);
  g.fillText(name, 80, 166);
  return texture(c);
}
