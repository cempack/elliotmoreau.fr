import { hashString, seeded } from "./lib";

/**
 * The records' sleeves: the album's own cover when it lets itself be read,
 * and otherwise one printed here from the song's name, in the manner of the
 * jazz sleeves of the fifties: two or three flat inks on coloured card, one
 * shape, the title in type. The same song always gets the same one, and
 * neighbours never look alike.
 */
export type Record = { key: string; title: string; artist: string; cover?: string; /** which shape and which inks, when there is no cover */ look: number };

/** card, ink, and three inks for the shape */
const INKS = [
  ["#efe1bf", "#2e2130", "#c8452c", "#e2a13b", "#2f5d4c"],
  ["#c9482f", "#fff0d2", "#f2c06a", "#2e2130", "#f3e3c0"],
  ["#23505a", "#f7ead0", "#e8a13c", "#d9553a", "#8fb8a8"],
  ["#e5ab46", "#33202a", "#fff3d6", "#b93a25", "#2b5f63"],
  ["#d9c7a4", "#2b2430", "#3a5e8c", "#c8452c", "#f4ead2"],
  ["#2f5d4c", "#f6ecd2", "#e4b85c", "#f0dcc0", "#cc5a3a"],
  ["#e8b7a0", "#3a2028", "#9c2f2a", "#f7e8cf", "#35505c"],
  ["#33283a", "#f4e4c4", "#d86a48", "#e6b45a", "#7f9fae"],
] as const;
const SHAPES = 8;

/** a look for each, with no two alike among neighbours */
export function looks(songs: { title: string; artist: string }[]) {
  const out: number[] = [];
  songs.forEach(({ title, artist }, i) => {
    let shape = hashString(title) % SHAPES;
    let inks = hashString(`${artist} ${title}`) % INKS.length;
    const near = out.slice(Math.max(0, i - 3));
    while (near.some((n) => n % SHAPES === shape)) shape = (shape + 1) % SHAPES;
    while (near.some((n) => Math.floor(n / SHAPES) === inks)) inks = (inks + 1) % INKS.length;
    out.push(inks * SHAPES + shape);
  });
  return out;
}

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
let face: Promise<string> | null = null;
const type = () =>
  (face ??= (async () => {
    const f = getComputedStyle(document.documentElement).getPropertyValue("--font-type").trim() || "Courier New";
    await document.fonts.load(`700 40px ${f}`).catch(() => []);
    return f;
  })());

function lines(g: CanvasRenderingContext2D, text: string, width: number, most: number) {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  out.push(line);
  const kept = out.slice(0, most);
  if (out.length > most) kept[most - 1] += "…";
  return kept.map((l) => {
    while (g.measureText(l).width > width && l.length > 2) l = `${l.slice(0, -2)}…`;
    return l;
  });
}

/** draws on a unit square; the top fifth is left to the words */
function shape(g: CanvasRenderingContext2D, kind: number, [card, , a, b, c]: readonly string[], rnd: () => number) {
  const fill = (s: string) => (g.fillStyle = s);
  const disc = (x: number, y: number, r: number, from = 0, to = Math.PI * 2) => {
    g.beginPath();
    g.moveTo(x, y);
    g.arc(x, y, r, from, to);
    g.fill();
  };
  if (kind === 0) {
    // a sun on the horizon
    const x = 0.34 + rnd() * 0.32;
    [a, card, b, card, c].forEach((ink, i) => {
      fill(ink);
      disc(x, 1, 0.62 - i * 0.125, Math.PI, 0);
    });
  } else if (kind === 1) {
    // quarter circles, tiled
    const n = 4;
    const s = 1 / n;
    for (let y = 1; y < n; y++)
      for (let x = 0; x < n; x++) {
        fill([a, b, c][Math.floor(rnd() * 3)]);
        const k = Math.floor(rnd() * 4);
        const [cx, cy] = [[0, 0], [1, 0], [1, 1], [0, 1]][k];
        disc((x + cx) * s, (y + cy) * s, s, (k * Math.PI) / 2, ((k + 1) * Math.PI) / 2);
      }
  } else if (kind === 2) {
    // waves
    [c, a, b, a, c].forEach((ink, i) => {
      fill(ink);
      g.beginPath();
      const y = 0.38 + i * 0.13;
      g.moveTo(0, 1);
      for (let x = 0; x <= 1.001; x += 0.02) g.lineTo(x, y + Math.sin(x * 7.5 + i * 1.1) * 0.05);
      g.lineTo(1, 1);
      g.fill();
    });
  } else if (kind === 3) {
    // the level of a tune, in columns
    const n = 9;
    for (let i = 0; i < n; i++) {
      const h = 0.14 + rnd() * 0.52;
      const [x, w] = [0.06 + (i * 0.88) / n, 0.88 / n - 0.022];
      fill([a, b, c][i % 3]);
      g.fillRect(x, 0.95 - h, w, h);
      disc(x + w / 2, 0.95 - h, w / 2);
    }
  } else if (kind === 4) {
    // two discs, printed one over the other
    g.save();
    g.globalCompositeOperation = "multiply";
    fill(b);
    disc(0.36, 0.62, 0.3);
    fill(a);
    disc(0.62, 0.68, 0.27);
    g.restore();
    fill(card);
    disc(0.36, 0.62, 0.045);
  } else if (kind === 5) {
    // stripes across the corner
    g.save();
    g.beginPath();
    g.rect(0, 0.3, 1, 0.7);
    g.clip();
    g.translate(1, 1);
    g.rotate(-Math.PI / 4);
    [a, card, b, card, c, card, a].forEach((ink, i) => {
      fill(ink);
      g.fillRect(-1.2, -0.72 + i * 0.105, 2.4, 0.105);
    });
    g.restore();
  } else if (kind === 6) {
    // dots that swell towards one side
    const n = 8;
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < n; x++) {
        fill((x + y) % 5 === 0 ? b : a);
        disc(0.09 + (x * 0.82) / (n - 1), 0.36 + y * 0.112, 0.012 + 0.038 * ((x + y * 0.8) / (n + 3)));
      }
  } else {
    // arches, one inside the other
    [a, b, card, c].forEach((ink, i) => {
      const r = 0.36 - i * 0.085;
      fill(ink);
      disc(0.5, 0.66, r, Math.PI, 0);
      g.fillRect(0.5 - r, 0.655, r * 2, 0.35);
    });
  }
}

/** the whole sleeve, `px` across */
export async function drawSleeve(s: Pick<Record, "title" | "artist" | "cover" | "look">, px: number) {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  const im = s.cover ? await image(s.cover) : null;
  if (im) {
    g.drawImage(im, 0, 0, px, px);
    try {
      g.getImageData(0, 0, 1, 1);
      return c;
    } catch {
      // a picture that won't be read can't go on a sleeve
      return drawSleeve({ ...s, cover: undefined }, px);
    }
  }
  const f = await type();
  const inks = INKS[Math.floor(s.look / SHAPES) % INKS.length];
  g.fillStyle = inks[0];
  g.fillRect(0, 0, px, px);
  g.save();
  g.scale(px, px);
  shape(g, s.look % SHAPES, inks, seeded(hashString(s.title)));
  g.restore();
  g.fillStyle = inks[1];
  g.textBaseline = "alphabetic";
  g.font = `700 ${px * 0.098}px ${f}`;
  const title = lines(g, s.title, px * 0.88, 2);
  title.forEach((l, i) => g.fillText(l, px * 0.06, px * (0.125 + i * 0.1)));
  g.font = `700 ${px * 0.056}px ${f}`;
  g.fillText(lines(g, s.artist, px * 0.88, 1)[0], px * 0.06, px * (0.125 + title.length * 0.1 - 0.018));
  // card, not a screen: a little grain, and worn along its edges
  const rnd = seeded(7);
  g.globalAlpha = 0.05;
  for (let i = 0; i < 900; i++) {
    g.fillStyle = i % 2 ? "#fff" : "#000";
    g.fillRect(rnd() * px, rnd() * px, px / 240, px / 240);
  }
  g.globalAlpha = 0.16;
  g.strokeStyle = "#fff8e6";
  g.lineWidth = px / 120;
  g.strokeRect(0, 0, px, px);
  g.globalAlpha = 1;
  return c;
}
