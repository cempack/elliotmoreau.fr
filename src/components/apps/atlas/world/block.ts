import { BufferAttribute, BufferGeometry, Color, Vector3 } from "three";
import type { ReliefData } from "../relief/load";

/**
 * A piece of country as a model someone cut and painted: its real outline
 * and heights (the heights exaggerated, or nothing would show), standing
 * clear of the board with sawn sides. North is -z, up is y; the longest
 * side is `size` metres and the middle of the board is the origin.
 */

export type Block = {
  geometry: BufferGeometry;
  /** where a place stands on it */
  at(lat: number, lon: number): Vector3;
  /** its highest ground */
  summit: Vector3;
};

/** low ground to summits, in poster paint */
const PAINT = ["#9db55c", "#7fa650", "#6a9248", "#9aa04f", "#c9a254", "#bd8142", "#9c6238", "#a98873", "#e3dccf", "#fbf8f0"].map((c) => new Color(c));
const SAWN = [new Color("#e9d8b4"), new Color("#a88459")];
/** how thick the thinnest of it is, against its size */
const FOOT = 0.035;

const cache = new WeakMap<ReliefData, { land: Float32Array; high: Float32Array }>();
function fields(d: ReliefData) {
  const have = cache.get(d);
  if (have) return have;
  const { W, H } = d;
  const bin = atob(d.d);
  const raw = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const at = (a: Uint8Array | Float32Array, x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : a[y * W + x]);
  const land = new Float32Array(W * H);
  const high = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let [s, t, h, n] = [0, 0, 0, 0];
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const w = (i ? 1 : 2) * (j ? 1 : 2);
          const v = at(raw, x + i, y + j);
          t += w;
          if (v) {
            s += w;
            h += w * ((v - 1) / 254) ** 2;
            n += w;
          }
        }
      // the outline a little rounder than its cells; the heights keep their edge
      land[y * W + x] = s / t + (at(raw, x, y) ? 0.12 : -0.12);
      high[y * W + x] = n ? h / n : 0;
    }
  const made = { land, high };
  cache.set(d, made);
  return made;
}

export function block(d: ReliefData, size: number, small: boolean): Block {
  const { W, H, b } = d;
  const { land, high } = fields(d);
  const cell = size / Math.max(W, H);
  // a flat country is not made to look like the Alps, nor the Alps like a pancake
  const rise = size * Math.min(0.15, 0.05 + (d.max / 4000) * 0.12);
  const step = small && Math.max(W, H) > 130 ? 2 : 1;
  const [nx, ny] = [Math.ceil(W / step) + 2, Math.ceil(H / step) + 2];
  const L = (i: number, j: number) => {
    const [x, y] = [(i - 1) * step, (j - 1) * step];
    return x < 0 || y < 0 || x >= W || y >= H ? 0 : land[y * W + x];
  };
  const T = (i: number, j: number) => {
    const x = Math.max(0, Math.min(W - 1, (i - 1) * step));
    const y = Math.max(0, Math.min(H - 1, (j - 1) * step));
    return high[y * W + x];
  };
  const lift = (h: number) => size * FOOT + rise * h;
  const X = (i: number) => ((i - 1) * step - (W - 1) / 2) * cell;
  const Z = (j: number) => ((j - 1) * step - (H - 1) / 2) * cell;

  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const lit: number[] = [];
  const slope = (i: number, j: number) => new Vector3((T(i - 1, j) - T(i + 1, j)) * rise, 2 * cell * step, (T(i, j - 1) - T(i, j + 1)) * rise).normalize();
  const sun = new Vector3(-0.62, 0.62, -0.48).normalize();
  type P = { x: number; z: number; h: number; n: Vector3 };
  const c = new Color();
  const top = (p: P) => {
    const y = lift(p.h);
    pos.push(p.x, y, p.z);
    nor.push(p.n.x, p.n.y, p.n.z);
    const k = Math.min(PAINT.length - 1.001, p.h ** 0.62 * (PAINT.length - 1) * Math.min(1, 0.45 + d.max / 3200));
    c.copy(PAINT[Math.floor(k)]).lerp(PAINT[Math.floor(k) + 1], k % 1);
    // the hand that painted it was not a machine
    const grain = (Math.sin(p.x * 5021 + p.z * 7919) * 43758.5453) % 1;
    c.multiplyScalar(0.97 + 0.05 * Math.abs(grain));
    col.push(c.r, c.g, c.b);
    lit.push(0.42 + 0.85 * Math.max(0, p.n.dot(sun)) + 0.1);
  };
  const tri = (a: P, q: P, r: P) => [a, q, r].forEach(top);
  const wall = (a: P, q: P) => {
    // outwards is to the right of the way we walk
    const n = new Vector3(-(q.z - a.z), 0, q.x - a.x).normalize();
    const at = (p: P, up: boolean) => {
      pos.push(p.x, up ? lift(p.h) : 0, p.z);
      nor.push(n.x, n.y, n.z);
      const s = SAWN[up ? 0 : 1];
      col.push(s.r, s.g, s.b);
      lit.push((up ? 0.9 : 0.55) * (0.7 + 0.45 * Math.max(0, n.dot(sun))));
    };
    for (const [p, up] of [[a, false], [q, false], [q, true], [a, false], [q, true], [a, true]] as const) at(p, up);
  };
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      // round the cell: each corner on land, and where the shore crosses each side
      const corner = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]] as const;
      const v = corner.map(([a, q]) => L(a, q));
      const on = v.map((x) => x >= 0.5);
      if (!on.some(Boolean)) continue;
      const loop: (P & { shore: boolean })[] = [];
      for (let k = 0; k < 4; k++) {
        const [a, q] = corner[k];
        const [a2, q2] = corner[(k + 1) % 4];
        if (on[k]) loop.push({ x: X(a), z: Z(q), h: T(a, q), n: slope(a, q), shore: false });
        if (on[k] !== on[(k + 1) % 4]) {
          const t = Math.max(0.05, Math.min(0.95, (0.5 - v[k]) / (v[(k + 1) % 4] - v[k])));
          const [ha, hb] = on[k] ? [a, q] : [a2, q2];
          loop.push({ x: X(a) + (X(a2) - X(a)) * t, z: Z(q) + (Z(q2) - Z(q)) * t, h: T(ha, hb), n: slope(ha, hb), shore: true });
        }
      }
      for (let k = 1; k + 1 < loop.length; k++) tri(loop[0], loop[k], loop[k + 1]);
      for (let k = 0; k < loop.length; k++) {
        const [a, q] = [loop[k], loop[(k + 1) % loop.length]];
        if (a.shore && q.shore) wall(a, q);
      }
    }
  let peak = 0;
  for (let i = 1; i < high.length; i++) if (land[i] >= 0.5 && high[i] > high[peak]) peak = i;
  const n = pos.length / 3;
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(Float32Array.from(pos), 3));
  g.setAttribute("normal", new BufferAttribute(Int8Array.from({ length: n * 4 }, (_, i) => (i % 4 < 3 ? Math.round(nor[(i >> 2) * 3 + (i % 4)] * 127) : 0)), 4, true));
  g.setAttribute("aColor", new BufferAttribute(Uint8Array.from({ length: n * 4 }, (_, i) => (i % 4 < 3 ? Math.round(Math.sqrt(Math.min(1, col[(i >> 2) * 3 + (i % 4)])) * 255) : 255)), 4, true));
  g.setAttribute("aSurface", new BufferAttribute(Uint8Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 218)), 4, true));
  g.userData.lit = lit;
  return {
    geometry: g,
    summit: new Vector3(((peak % W) - (W - 1) / 2) * cell, lift(high[peak]), (Math.floor(peak / W) - (H - 1) / 2) * cell),
    at(lat, lon) {
      const x = ((lon - b[0]) / (b[1] - b[0])) * W - 0.5;
      const y = ((b[3] - lat) / (b[3] - b[2])) * H - 0.5;
      const [i, j] = [Math.max(0, Math.min(W - 1, Math.round(x))), Math.max(0, Math.min(H - 1, Math.round(y)))];
      return new Vector3((x - (W - 1) / 2) * cell, lift(high[j * W + i]), (y - (H - 1) / 2) * cell);
    },
  };
}
