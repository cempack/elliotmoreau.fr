import { CanvasTexture, NearestFilter, SRGBColorSpace } from "three";

/**
 * What the page prints onto things in the room: the letter in the
 * typewriter as it's written, the posts' covers, the sleeve and label of
 * the record that's on.
 */

const FONT = "EmPixel";
const cream = "#fbf3df";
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

/** the sheet in the typewriter: the last lines typed stay in view, as the paper rolls up */
export async function letter(subject: string, body: string, greeting: string) {
  await ready();
  const { c, g } = sheet(552, 696);
  g.fillStyle = cream;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#b23a2e";
  g.font = `40px ${FONT}`;
  const head = wrap(g, subject.trim(), 440).slice(0, 2);
  head.forEach((l, i) => g.fillText(l, 54, 84 + i * 46));
  g.fillStyle = ink;
  g.font = `34px ${FONT}`;
  const top = head.length && head[0] ? 100 + head.length * 46 : 84;
  // the platen hides the lower half of the page
  const lines = wrap(g, body || greeting, 446);
  const room = Math.floor((400 - top) / 42);
  if (!body) g.globalAlpha = 0.55;
  lines.slice(-Math.max(1, room)).forEach((l, i) => g.fillText(l, 54, top + i * 42));
  g.globalAlpha = 1;
  return texture(c);
}

/** a post as a cloth-bound book */
export async function cover(o: { title: string; topic: string; cloth: string; art: string }) {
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
  const size = o.title.length > 60 ? 42 : o.title.length > 34 ? 50 : 60;
  g.font = `${size}px ${FONT}`;
  wrap(g, o.title, 400)
    .slice(0, 5)
    .forEach((l, i) => g.fillText(l, 52, 82 + (i + 1) * size * 1.02));
  return texture(c);
}

/** the sleeve beside the turntable: the album's own cover, when it lets itself be read */
export async function sleeve(src: string) {
  const im = await image(src);
  if (!im) return null;
  const { c, g } = sheet(512, 512);
  g.imageSmoothingEnabled = true;
  g.drawImage(im, 0, 0, 512, 512);
  try {
    g.getImageData(0, 0, 1, 1);
  } catch {
    return null;
  }
  return texture(c);
}

export type Pin = { id: string; name: string; lat: number; lon: number; been: boolean; home: boolean };
/** the world with every place pinned, and a red thread from home to the one that's open */
export async function world(pins: Pin[], open: string | null) {
  const [im] = await Promise.all([image("/room/t-earth.webp"), ready()]);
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
  const [im] = await Promise.all([image(`/room/t-sign${spot}.webp`), ready()]);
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
