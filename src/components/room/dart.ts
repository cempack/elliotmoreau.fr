import type { BufferGeometry } from "three";

/**
 * A sheet of paper that folds into a dart. The sheet is cut along its creases
 * into flat facets first, so every fold is a clean edge; each facet knows
 * which of the four folds move it.
 *
 * The sheet lies in x and y with its middle at the origin, nose at +y, the
 * written side towards +z.
 */

type P = [number, number];
type Facet = { /** where its corners are on the open sheet */ flat: P[]; /** and on the folded one */ now: P[]; corner: boolean; edge: boolean; wing: boolean };

/** how deep the body is under the wings, as a share of the sheet's width */
export const WING = 0.15;
/** paper has some thickness: a fold never quite closes */
const SHUT = Math.PI - 0.035;

const mirror = (p: P, a: P, d: P): P => {
  const t = (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1];
  return [2 * (a[0] + d[0] * t) - p[0], 2 * (a[1] + d[1] * t) - p[1]];
};
const side = (p: P, a: P, d: P) => (p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0];

/** cut a facet in two along a line across the folded sheet: [this side, beyond it] */
function cut(f: Facet, a: P, d: P): [Facet | null, Facet | null] {
  const parts: [P[], P[]][] = [
    [[], []],
    [[], []],
  ];
  const n = f.now.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [s, e] = [side(f.now[i], a, d), side(f.now[j], a, d)];
    parts.forEach(([flat, now], k) => {
      if (k ? s < -1e-9 : s > 1e-9) return;
      flat.push(f.flat[i]);
      now.push(f.now[i]);
    });
    if ((s > 1e-9 && e < -1e-9) || (s < -1e-9 && e > 1e-9)) {
      const k = s / (s - e);
      const mid = (p: P, q: P): P => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
      for (const [flat, now] of parts) {
        flat.push(mid(f.flat[i], f.flat[j]));
        now.push(mid(f.now[i], f.now[j]));
      }
    }
  }
  return parts.map(([flat, now]) => (flat.length > 2 ? { ...f, flat, now } : null)) as [Facet | null, Facet | null];
}

export function dart(W: number, L: number) {
  const nose: P = [0, L / 2];
  const at = (deg: number): P => [Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)];
  const [first, second] = [at(45), at(22.5)];
  const keel = WING * W;
  // the right half; the left one is its mirror image
  const whole: P[] = [
    [0, -L / 2],
    [W / 2, -L / 2],
    [W / 2, L / 2],
    [0, L / 2],
  ];
  let facets: Facet[] = [{ flat: whole, now: whole, corner: false, edge: false, wing: false }];
  const split = (a: P, d: P, beyond: (f: Facet) => Facet) => {
    // the line runs from the nose down; what lies outside it folds
    facets = facets.flatMap((f) => {
      const [far, near] = cut(f, a, d);
      return [...(near ? [near] : []), ...(far ? [beyond(far)] : [])];
    });
  };
  // which side is "out": the one the sheet's top right corner is on
  const out = (a: P, d: P) => side([W, L / 2], a, d) < 0;
  const crease = (a: P, d: P, mark: "corner" | "edge") => split(a, out(a, d) ? d : ([-d[0], -d[1]] as P), (f) => ({ ...f, [mark]: true, now: f.now.map((p) => mirror(p, a, d)) }));
  crease(nose, first, "corner");
  crease(nose, second, "edge");
  split([keel, 0], out([keel, 0], [0, 1]) ? [0, 1] : [0, -1], (f) => ({ ...f, wing: true }));

  // corners in the order they're drawn, three to a triangle, right half then left
  const verts: { p: P; f: Facet; m: 1 | -1 }[] = [];
  for (const m of [1, -1] as const)
    for (const f of facets)
      for (let i = 1; i + 1 < f.flat.length; i++) for (const k of m > 0 ? [0, i, i + 1] : [0, i + 1, i]) verts.push({ p: f.flat[k], f, m });
  const uv = new Float32Array(verts.flatMap((v) => [(v.p[0] * v.m) / W + 0.5, v.p[1] / L + 0.5]));

  /** turn a point about a crease through the nose, out of the page's plane */
  const about = (q: number[], d: P, by: number) => {
    const [x, y, z] = [q[0] - nose[0], q[1] - nose[1], q[2]];
    const along = x * d[0] + y * d[1];
    const off = x * -d[1] + y * d[0];
    const [c, s] = [Math.cos(by), Math.sin(by)];
    const o = off * c - z * s;
    q[0] = nose[0] + along * d[0] - o * d[1];
    q[1] = nose[1] + along * d[1] + o * d[0];
    q[2] = off * s + z * c;
  };

  /** fold it: how far along each of the four folds is, 0 to 1 */
  const shape = (g: BufferGeometry, [corner, edge, half, wings]: [number, number, number, number]) => {
    const at = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    // in half until the two sides meet, then the wings come down level
    const body = half * (Math.PI / 2 - 0.05);
    const wing = body - wings * (Math.PI / 2 - 0.05 - 0.13);
    const [cb, sb, cw, sw] = [Math.cos(body), Math.sin(body), Math.cos(wing), Math.sin(wing)];
    const q = [0, 0, 0];
    verts.forEach(({ p, f, m }, i) => {
      q[0] = p[0];
      q[1] = p[1];
      q[2] = 0;
      // the flaps go behind, so what's written stays on the wings
      if (f.corner) about(q, first, -corner * SHUT);
      if (f.edge) about(q, second, -edge * SHUT);
      const x = f.wing ? keel : q[0];
      const past = f.wing ? q[0] - keel : 0;
      const [cn, sn] = f.wing ? [cw, sw] : [cb, sb];
      at.setXYZ(i, m * (x * cb + past * cw - q[2] * sn), q[1], x * sb + past * sw + q[2] * cn);
    });
    // flat facets: one normal for each triangle
    for (let i = 0; i < verts.length; i += 3) {
      const [ax, ay, az] = [at.getX(i), at.getY(i), at.getZ(i)];
      const [ux, uy, uz] = [at.getX(i + 1) - ax, at.getY(i + 1) - ay, at.getZ(i + 1) - az];
      const [vx, vy, vz] = [at.getX(i + 2) - ax, at.getY(i + 2) - ay, at.getZ(i + 2) - az];
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(nx, ny, nz) || 1;
      for (let k = 0; k < 3; k++) nor.setXYZ(i + k, nx / l, ny / l, nz / l);
    }
    at.needsUpdate = nor.needsUpdate = true;
  };
  return { count: verts.length, uv, shape };
}
