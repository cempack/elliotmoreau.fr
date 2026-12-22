import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, SRGBColorSpace } from "three";
import { skyLight } from "@/components/os/wallpaper/light";
import type { PlaceRow } from "@/lib/content";
import type { Locale } from "@/i18n/config";
import { typeFace } from "@/components/room/prints";
import { paintStamp } from "../stampArt";
import { onSheet, SHEET } from "./sheet";

/** What is drawn once and then hangs on the wall: the words on the map, and the postcards under it. */

function sheet(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d", { willReadFrequently: true })! };
}

/** the seas by the names they have on old maps, the same in every language */
const SEAS: [string, number, number, number, number][] = [
  ["OCEANVS ATLANTICVS", -36, 33, -0.5, 1],
  ["OCEANVS PACIFICVS", -135, 6, 0.1, 1],
  ["OCEANVS INDICVS", 78, -20, 0.12, 1],
];

/** the words and the compass rose, as one plate of ink: only how dark it is counts */
export async function ink(title: string, small: boolean) {
  const face = await typeFace();
  const W = small ? 1024 : 2048;
  const H = Math.round((W * SHEET.h) / SHEET.w);
  const k = W / SHEET.w;
  const { c, g } = sheet(W, H);
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#fff";
  g.strokeStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const word = (s: string, x: number, y: number, size: number, turn: number, space: number, style: string) => {
    g.save();
    g.translate(x * k, H - y * k);
    g.rotate(turn);
    g.font = `${style} ${size * k}px ${face}`;
    g.letterSpacing = `${space * k}px`;
    g.fillText(s, (space * k) / 2, 0);
    g.restore();
  };
  word(title.toUpperCase(), SHEET.w / 2, 0.052, 0.034, 0, 0.022, "700");
  for (const [name, lon, lat, turn] of SEAS) {
    const [x, y] = onSheet(lat, lon);
    const [a, b] = name.split(" ");
    g.globalAlpha = 0.72;
    word(a, x, y + 0.012, 0.0155, turn, 0.006, "italic 400");
    word(b, x + 0.012, y - 0.012, 0.0155, turn, 0.006, "italic 400");
  }
  // the compass rose, in the empty south of the Pacific
  g.globalAlpha = 0.85;
  g.translate((SHEET.left + 0.13) * k, H - (SHEET.low + 0.105) * k);
  const r = 0.056 * k;
  for (const [n, long, wide] of [[8, 0.62, 0.13], [4, 1, 0.17]] as const)
    for (let i = 0; i < n; i++) {
      g.save();
      g.rotate((i * 2 * Math.PI) / n + (n === 8 ? Math.PI / 8 : 0));
      g.beginPath();
      g.moveTo(0, -r * long);
      g.lineTo(r * wide, -r * wide);
      g.lineTo(0, 0);
      g.fill();
      g.beginPath();
      g.moveTo(0, -r * long);
      g.lineTo(-r * wide, -r * wide);
      g.lineTo(0, 0);
      g.closePath();
      g.lineWidth = 0.0011 * k;
      g.stroke();
      g.restore();
    }
  for (const s of [0.44, 0.48]) {
    g.beginPath();
    g.arc(0, 0, r * s, 0, 7);
    g.stroke();
  }
  g.font = `700 ${0.018 * k}px ${face}`;
  g.fillText("N", 0, -r * 1.22);
  const dark = g.getImageData(0, 0, W, H).data;
  const one = new Uint8Array(W * H);
  // (a texture starts at the lower left)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) one[(H - 1 - y) * W + x] = dark[(y * W + x) * 4];
  const t = new DataTexture(one, W, H, RedFormat);
  t.unpackAlignment = 1;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** how many postcards there is room for under the map, and how they lie on their picture */
export const CARDS = 8;
const [COLS, ROWS] = [4, 2];
/** a postcard's corners on the picture: left, top, width, height, from 0 to 1 */
export const cell = (i: number) => [(i % COLS) / COLS, Math.floor(i / COLS) / ROWS, 1 / COLS, 1 / ROWS] as const;

/** one card for each place someone has been to: its own sky in the afternoon, and its name */
export async function postcards(places: PlaceRow[], lang: Locale, small: boolean) {
  await document.fonts.load("20px EmPixel").catch(() => []);
  const [w, h] = small ? [240, 168] : [360, 252];
  const { c, g } = sheet(w * COLS, h * ROWS);
  const [pw, ph] = [60, 42];
  const art = new Uint32Array(pw * ph);
  const one = sheet(pw, ph);
  const day = Math.floor(Date.now() / 86400000) * 86400000;
  places.slice(0, CARDS).forEach((p, i) => {
    // four in the afternoon, there
    const L = skyLight(day + (16 - p.lon / 15) * 3600000, p.lat, p.lon);
    paintStamp(art, { W: pw, H: ph, art: { x: 2, y: 2, w: pw - 4, h: ph - 4 }, type: [], ring: null, waves: null }, { id: p.id, L, inks: { paper: "#fbf5e6", type: "#2e2130" } });
    one.g.putImageData(new ImageData(new Uint8ClampedArray(art.buffer), pw, ph), 0, 0);
    const [x, y] = [(i % COLS) * w, Math.floor(i / COLS) * h];
    g.imageSmoothingEnabled = false;
    g.drawImage(one.c, x, y, w, h);
    const name = p.name[lang];
    let size = h * 0.2;
    g.font = `${size}px EmPixel`;
    size = Math.min(size, (size * w * 0.82) / g.measureText(name).width);
    g.font = `${size}px EmPixel`;
    g.lineJoin = "round";
    g.lineWidth = size * 0.26;
    g.strokeStyle = "#2e2130";
    g.fillStyle = "#fff6e0";
    g.strokeText(name, x + w * 0.09, y + h * 0.86);
    g.fillText(name, x + w * 0.09, y + h * 0.86);
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
