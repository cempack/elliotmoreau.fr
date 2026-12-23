import { Color, Vector3 } from "three";
import { sunAt } from "@/lib/sun";

/** The room's light through the day, by how high the real sun stands over Toulouse. */

type Key = { e: number; sky: [number, number, number, number]; flat: [number, number, number, number]; sun: [number, number, number, number]; exposure: number; view: number; /** the walls: the colour of the sky at that hour */ paint: [number, number, number] };
const KEYS: Key[] = [
  { e: -14, sky: [0.12, 0.22, 0.62, 0.95], flat: [0.52, 0.62, 1, 34], sun: [1, 0.5, 0.3, 0], exposure: 0.9, view: 0.62, paint: [0.1, 0.135, 0.46] },
  { e: -6, sky: [0.36, 0.34, 0.75, 0.95], flat: [0.72, 0.7, 1, 34], sun: [1, 0.4, 0.2, 0], exposure: 0.75, view: 0.75, paint: [0.27, 0.17, 0.47] },
  { e: -1, sky: [0.86, 0.5, 0.6, 1.15], flat: [1, 0.72, 0.66, 32], sun: [1, 0.4, 0.18, 2], exposure: 0.55, view: 1, paint: [0.8, 0.22, 0.33] },
  { e: 4, sky: [0.92, 0.66, 0.62, 1.6], flat: [1, 0.82, 0.72, 110], sun: [1, 0.46, 0.2, 11], exposure: 0.35, view: 1.05, paint: [0.95, 0.36, 0.3] },
  { e: 12, sky: [0.75, 0.78, 0.9, 2.5], flat: [1, 0.92, 0.84, 230], sun: [1, 0.68, 0.42, 20], exposure: 0.22, view: 1.05, paint: [0.2, 0.47, 0.92] },
  { e: 30, sky: [0.62, 0.79, 1, 3.2], flat: [1, 0.95, 0.88, 330], sun: [1, 0.86, 0.66, 26], exposure: 0.16, view: 1.02, paint: [0.13, 0.46, 0.94] },
];

/** what each layer was baked with: a weight of 1 gives exactly that back */
const BAKED = { sky: [0.66 * 3.2, 0.82 * 3.2, 3.2], flat: [150, 150, 150], sun: [26, 26 * 0.9, 26 * 0.76] } as const;

export type Hour = {
  elevation: number;
  weight: Record<"sky" | "flat" | "sun", Vector3>;
  /** direct light through the window: towards it, and how strong */
  toward: Vector3;
  direct: Color;
  exposure: number;
  view: number;
  /** the colour of the walls, the floor and the ceiling */
  paint: Color;
  /** 1 when the lamps should be on, for whoever hasn't touched them */
  evening: number;
};

const c01 = (v: number) => Math.min(1, Math.max(0, v));

export function hourAt(ms: number): Hour {
  const s = sunAt(ms);
  const e = s.elevation;
  let i = KEYS.findIndex((k) => k.e > e);
  i = i < 0 ? KEYS.length - 1 : Math.max(1, i);
  const a = KEYS[i - 1];
  const b = KEYS[i];
  const t = c01((e - a.e) / (b.e - a.e));
  const mix = (p: number, q: number) => p + (q - p) * t;
  const tint = (k: "sky" | "flat" | "sun") => [0, 1, 2].map((n) => mix(a[k][n] * a[k][3], b[k][n] * b[k][3])) as [number, number, number];
  const sky = tint("sky");
  const flat = tint("flat");
  const sun = tint("sun");

  const el = (Math.max(e, 1.5) * Math.PI) / 180;
  const az = (s.azimuth * Math.PI) / 180;
  const toward = new Vector3(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  // the window looks south: past east and west the sun is behind the house
  const inside = c01((-toward.z - 0.02) / 0.2);
  // the sun low and square to the glass reaches deep and lights more of the room
  const reach = inside * (0.55 + 0.75 * Math.cos(el));
  // straight in at noon it would bleach the floor it falls on; from the side it only draws the window there
  const straight = 1 - 0.55 * c01((-toward.z / Math.cos(el) - 0.55) / 0.45);
  const direct = new Color(sun[0] * inside * straight, sun[1] * inside * straight, sun[2] * inside * straight);
  if (e < -4) {
    toward.set(-0.16, 0.6, -0.78).normalize();
    const m = c01((-4 - e) / 6);
    // the moon: enough to draw the window on the floor, not enough to bleach the rug
    direct.setRGB(0.42 * 0.5 * m, 0.62 * 0.5 * m, 0.5 * m);
  }
  const div = (v: readonly number[], by: readonly number[], k = 1) => new Vector3((v[0] / by[0]) * k, (v[1] / by[1]) * k, (v[2] / by[2]) * k);
  return {
    elevation: e,
    weight: { sky: div(sky, BAKED.sky), flat: div(flat, BAKED.flat), sun: div(e < -4 ? [direct.r, direct.g, direct.b] : sun, BAKED.sun, e < -4 ? 1 : reach) },
    toward,
    direct,
    exposure: 2 ** mix(a.exposure, b.exposure),
    view: mix(a.view, b.view),
    paint: new Color(...([0, 1, 2].map((n) => mix(a.paint[n], b.paint[n])) as [number, number, number])),
    evening: c01((9 - e) / 7),
  };
}
