import { skyLight } from "@/components/os/wallpaper/light";

/**
 * Figures as water: how high the Garonne stands at each moment of a
 * period, drawn in the same pixels and the same light as the river.
 */
type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const NIGHT: RGB = [10, 15, 46];
const FOAM: RGB = [255, 250, 248];
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** the level at any point between two moments: flat at each of them, easing from one to the next */
export function levelAt(values: number[], at: number) {
  const n = values.length;
  const u = Math.max(0, Math.min(n - 1, at));
  const i = Math.min(n - 2, Math.floor(u));
  if (n < 2) return values[0] ?? 0;
  const t = u - i;
  return values[i] + (values[i + 1] - values[i]) * (t * t * (3 - 2 * t));
}

/**
 * The height (0 to 1) of a period's water. Where the moments are too close
 * together to be read apart (a month on a phone), the water between them
 * evens out into swells, and the highest keeps its height, as a wave wide
 * enough to see. `gap` is how many pixels lie from one moment to the next.
 */
export function swell(values: number[], gap: number): (at: number) => number {
  const most = Math.max(...values) || 1;
  if (gap >= 24) return (at) => levelAt(values, at) / most;
  const peak = values.indexOf(most);
  const spread = 13 / gap;
  const reach = 30 / gap;
  const round = 0.12;
  return (at) => {
    let sum = 0;
    let weight = 0;
    for (let i = Math.max(0, Math.floor(at - 3 * spread)); i <= Math.min(values.length - 1, Math.ceil(at + 3 * spread)); i++) {
      const g = Math.exp(-((i - at) ** 2) / (2 * spread * spread));
      sum += g * values[i];
      weight += g;
    }
    const even = weight ? sum / weight / most : 0;
    const off = Math.abs(at - peak) / reach;
    const wave = off < 1 ? Math.cos((off * Math.PI) / 2) ** 2 : 0;
    // the higher of the two, with the crease where they meet rounded off
    const near = Math.max(0, round - Math.abs(even - wave)) / round;
    return Math.min(1, Math.max(even, wave) + (near * near * round) / 4);
  };
}

/** Draws it: `surface` is the row the water starts at for each column, `light` the hour each column is lit at. */
export function drawWater(cv: HTMLCanvasElement, W: number, H: number, surface: (x: number) => number, light: (x: number) => number) {
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const px = ctx.createImageData(W, H);
  let ms = NaN;
  let bands: RGB[] = [];
  for (let x = 0; x < W; x++) {
    const at = light(x);
    if (at !== ms) {
      ms = at;
      const { water, sky } = skyLight(at);
      const top = mix(water as RGB, sky[sky.length - 1] as RGB, 0.42);
      bands = Array.from({ length: 9 }, (_, k) => mix(top, mix(water as RGB, NIGHT, 0.72), k / 8));
    }
    const y0 = Math.round(surface(x));
    for (let y = Math.max(0, y0); y < H; y++) {
      const down = y - y0;
      const v = Math.min(7.999, (down / (H * 0.55)) * 8 + B4[(y & 3) * 4 + (x & 3)] / 16);
      const c = down === 0 ? FOAM : down === 1 ? mix(bands[0], FOAM, 0.45) : bands[Math.floor(v)];
      px.data.set([c[0], c[1], c[2], 255], (y * W + x) * 4);
    }
  }
  ctx.putImageData(px, 0, 0);
}
