import { BufferAttribute, BufferGeometry, Color, Matrix3, Matrix4, Mesh, Vector3, type Material } from "three";
import type { Host } from "@/components/room/fixture";

/**
 * New things in a room whose light was worked out ahead of time: they
 * borrow it from what stands around them. `Cube` is the light at one spot,
 * from six sides; `Pile` gathers plain shapes into one mesh dressed in it,
 * with the room's own material, so nothing has to be compiled for it.
 */

const SIDES = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, -1, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)];

export class Cube {
  /** for each side, every lamp's colour one after the other, added up as light adds up */
  private readonly sides: Float32Array[];
  readonly lanes: number;

  constructor(h: Host, at: Vector3, reach = 0.9) {
    const near = ["room", "earth"].flatMap((n) => h.part(n)).filter((m) => m.geometry.hasAttribute("aLight0"));
    let lanes = 0;
    while (near[0]?.geometry.hasAttribute(`aLight${lanes}`)) lanes++;
    this.lanes = lanes;
    this.sides = SIDES.map(() => new Float32Array(lanes * 4));
    const sums = SIDES.map(() => 0);
    const [p, n] = [new Vector3(), new Vector3()];
    for (const m of near) {
      const pos = m.geometry.getAttribute("position");
      const nor = m.geometry.getAttribute("normal");
      const light = Array.from({ length: lanes }, (_, k) => m.geometry.getAttribute(`aLight${k}`));
      for (let i = 0; i < pos.count; i++) {
        const far = p.fromBufferAttribute(pos, i).distanceToSquared(at);
        if (far > reach * reach) continue;
        n.fromBufferAttribute(nor, i);
        SIDES.forEach((s, k) => {
          const f = n.dot(s);
          if (f < 0.35) return;
          const w = (f * f) / (far + 0.03);
          sums[k] += w;
          for (let a = 0; a < lanes; a++) for (let c = 0; c < 4; c++) this.sides[k][a * 4 + c] += w * light[a].getComponent(i, c) ** 2;
        });
      }
    }
    this.sides.forEach((s, k) => s.forEach((v, i) => (s[i] = v / (sums[k] || 1))));
  }

  /** the light on a surface that faces `n`, times `by`, into the vertex attributes the room's shader reads */
  onto(out: Uint8Array[], i: number, n: Vector3, by = 1) {
    const w = [Math.max(0, n.x) ** 2, Math.max(0, -n.x) ** 2, Math.max(0, n.y) ** 2, Math.max(0, -n.y) ** 2, Math.max(0, n.z) ** 2, Math.max(0, -n.z) ** 2];
    for (let a = 0; a < this.lanes; a++)
      for (let c = 0; c < 4; c++) {
        let v = 0;
        for (let k = 0; k < 6; k++) v += w[k] * this.sides[k][a * 4 + c];
        out[a][i * 4 + c] = Math.min(255, Math.round(Math.sqrt(v * by) * 255));
      }
  }
  /** the light from everywhere at once: for what turns about */
  even(g: BufferGeometry, by = 1) {
    const n = g.getAttribute("position").count;
    const out = Array.from({ length: this.lanes }, () => new Uint8Array(n * 4));
    for (let a = 0; a < this.lanes; a++)
      for (let c = 0; c < 4; c++) {
        const v = this.sides.reduce((s, x) => s + x[a * 4 + c], 0) / 6;
        const b = Math.min(255, Math.round(Math.sqrt(v * by) * 255));
        for (let i = 0; i < n; i++) out[a][i * 4 + c] = b;
      }
    out.forEach((v, a) => g.setAttribute(`aLight${a}`, new BufferAttribute(v, 4, true)));
    return g;
  }
  /** the light by each corner's own direction */
  wash(g: BufferGeometry, by: number | ((i: number) => number) = 1) {
    const nor = g.getAttribute("normal");
    const out = Array.from({ length: this.lanes }, () => new Uint8Array(nor.count * 4));
    const v = new Vector3();
    for (let i = 0; i < nor.count; i++) this.onto(out, i, v.fromBufferAttribute(nor, i), typeof by === "number" ? by : by(i));
    out.forEach((l, a) => g.setAttribute(`aLight${a}`, new BufferAttribute(l, 4, true)));
    return g;
  }
}

/** `form`: how light a corner is by its place and direction, before it is put where it goes; over 1 it turns white */
export type Skin = { color: string; rough?: number; metal?: number; form?: (p: Vector3, n: Vector3) => number };

/** a mesh of the room's painted material, whose colour is on its corners */
export const paint = (h: Host) => h.part("room").find((m) => m.geometry.hasAttribute("aColor") && m.geometry.hasAttribute("aLight0"))?.material as Material | undefined;

/** the colour of `n` corners, the way the painted material reads it */
export function tint(g: BufferGeometry, s: Skin) {
  const n = g.getAttribute("position").count;
  const c = new Color(s.color);
  const [col, met] = [new Uint8Array(n * 4), new Uint8Array(n * 4)];
  const [p, q] = [new Vector3(), new Vector3()];
  for (let i = 0; i < n; i++) {
    const f = s.form?.(p.fromBufferAttribute(g.getAttribute("position"), i), q.fromBufferAttribute(g.getAttribute("normal"), i)) ?? 1;
    const lit = (v: number) => (f > 1 ? v + (1 - v) * Math.min(1, f - 1) : v * f);
    col.set([c.r, c.g, c.b].map((v) => Math.round(Math.sqrt(lit(v)) * 255)), i * 4);
    met[i * 4] = Math.round((s.rough ?? 0.6) * 255);
    met[i * 4 + 1] = Math.round((s.metal ?? 0) * 255);
  }
  g.setAttribute("aColor", new BufferAttribute(col, 4, true));
  g.setAttribute("aSurface", new BufferAttribute(met, 4, true));
  return g;
}

export class Pile {
  private readonly parts: BufferGeometry[] = [];
  add(g: BufferGeometry, s: Skin, at?: Matrix4) {
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    tint(flat, s);
    if (at) {
      flat.applyMatrix4(at);
      // (a mirrored part would show its inside)
      if (new Matrix3().setFromMatrix4(at).determinant() < 0) throw new Error("mirrored");
    }
    this.parts.push(flat);
    return this;
  }
  /** everything added, as one: corners that are the same stay apart, the shapes are small */
  geometry() {
    const out = new BufferGeometry();
    const n = this.parts.reduce((s, p) => s + p.getAttribute("position").count, 0);
    for (const [name, size, kind] of [["position", 3, Float32Array], ["normal", 3, Float32Array], ["uv", 2, Float32Array], ["aColor", 4, Uint8Array], ["aSurface", 4, Uint8Array]] as const) {
      const all = new kind(n * size);
      let o = 0;
      for (const g of this.parts) {
        const a = g.getAttribute(name);
        if (a) all.set(a.array as Float32Array, o);
        o += g.getAttribute("position").count * size;
      }
      out.setAttribute(name, new BufferAttribute(all, size, kind === Uint8Array));
    }
    this.parts.forEach((p) => p.dispose());
    return out;
  }
}

/** takes away the triangles of the room's own model that lie wholly where `gone` says, or whose middle is where `lid` says */
export function carve(meshes: Mesh[], gone: (p: Vector3) => boolean, lid: (p: Vector3) => boolean) {
  const [p, q] = [new Vector3(), new Vector3()];
  for (const m of meshes) {
    const { index } = m.geometry;
    if (!index) continue;
    const at = m.geometry.getAttribute("position");
    const out = Uint8Array.from({ length: at.count }, (_, i) => (gone(p.fromBufferAttribute(at, i)) ? 1 : 0));
    const a = index.array;
    let n = 0;
    for (let i = 0; i < a.length; i += 3) {
      if (out[a[i]] && out[a[i + 1]] && out[a[i + 2]]) continue;
      p.set(0, 0, 0);
      for (let k = 0; k < 3; k++) p.add(q.fromBufferAttribute(at, a[i + k]));
      if (lid(p.divideScalar(3))) continue;
      a[n++] = a[i];
      a[n++] = a[i + 1];
      a[n++] = a[i + 2];
    }
    if (n === a.length) continue;
    m.geometry.setDrawRange(0, n);
    index.needsUpdate = true;
  }
}
