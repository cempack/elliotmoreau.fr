import { sunAt } from "@/lib/sun";
import { buildCity } from "@/components/os/wallpaper/city";
import type { City } from "@/components/os/wallpaper/materials";
import { lampsAt, relight } from "@/components/os/wallpaper/light";

/**
 * The Garonne, for the top of the admin's pages. The same city as the
 * site's wallpaper, lit either for one instant, or across a stretch of
 * time: then every column has its own hour, `from` at the left edge and
 * `to` at the right.
 */
export type Painting = { W: number; H: number; from: number; to: number };

/** the last few cities, one a size: the page's, the stamps' */
const built = new Map<string, City>();

function cityOf(W: number, H: number) {
  const key = `${W},${H}`;
  const city = built.get(key) ?? buildCity(W, H);
  built.delete(key);
  built.set(key, city);
  for (const k of built.keys()) {
    if (built.size <= 3) break;
    built.delete(k);
  }
  return city;
}

/** how many columns share a light: few while the sun crosses the horizon, many in full day or night */
function strideAt(ms: number) {
  const e = sunAt(ms).elevation;
  return e < -19 ? 14 : e < 12 ? 2 : 8;
}

export function paint(p: Painting): Uint32Array<ArrayBuffer> {
  const steps = painting(p);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/**
 * The same, a slice at a time, so that it can be dropped halfway. `rough`
 * lights a day in a sixth of the time: something to show while the real
 * one is painted.
 */
export function* painting({ W, H, from, to }: Painting, rough = false): Generator<void, Uint32Array<ArrayBuffer>> {
  const city = cityOf(W, H);
  const out = new Uint32Array(W * H);
  if (to <= from) {
    relight(city, { ms: from, lamps: lampsAt(from, city) }, out);
    return out;
  }
  const at = (x: number) => from + ((to - from) * (x + 0.5)) / W;
  const light = (x: number, into: Uint32Array) => {
    const ms = at(x);
    relight(city, { ms, lamps: lampsAt(ms, city), bodies: false }, into);
  };
  // two lights at a time, each column between them mixed from both
  let a = new Uint32Array(W * H);
  let b = new Uint32Array(W * H);
  let xa = 0;
  light(0, a);
  while (xa < W) {
    const xb = Math.min(W, xa + strideAt(at(xa)) * (rough ? 6 : 1));
    light(xb, b);
    for (let x = xa; x < xb; x++) {
      const t = (x - xa) / (xb - xa);
      for (let p = x; p < W * H; p += W) out[p] = mix(a[p], b[p], t);
    }
    [a, b] = [b, a];
    xa = xb;
    yield;
  }
  return out;
}

function mix(a: number, b: number, t: number) {
  if (a === b || t === 0) return a;
  const c = (k: number) => {
    const u = (a >>> k) & 255;
    return (u + (((b >>> k) & 255) - u) * t) | 0;
  };
  return ((255 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)) >>> 0;
}
