import * as THREE from "three";

/**
 * One mesh out of many small solids. Every vertex carries its colour, and
 * `skin`: x is the surface (0 plain, 1 brick, 2 water-worn stone, 3 leaf,
 * 4 enamel, which keeps its colour in the shade),
 * y is when it lights up at night (0 never, else the darkness it waits for).
 */
export const PLAIN = 0;
export const BRICK = 1;
export const STONE = 2;
export const LEAF = 3;
export const ENAMEL = 4;

const tmp = new THREE.Color();
const m4 = new THREE.Matrix4();

export class Geo {
  private p: number[] = [];
  private n: number[] = [];
  private c: number[] = [];
  private s: number[] = [];

  add(g: THREE.BufferGeometry, colour: string, skin = PLAIN, glow = 0, at?: THREE.Matrix4) {
    const f = g.index ? g.toNonIndexed() : g;
    if (at) f.applyMatrix4(at);
    f.computeVertexNormals();
    const pos = f.getAttribute("position");
    const nor = f.getAttribute("normal");
    tmp.set(colour);
    for (let i = 0; i < pos.count; i++) {
      this.p.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      this.n.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      this.c.push(tmp.r, tmp.g, tmp.b);
      this.s.push(skin, glow);
    }
    if (f !== g) f.dispose();
    g.dispose();
    return this;
  }

  /** a box standing on y, centred on x and z */
  box(x: number, y: number, z: number, w: number, h: number, d: number, colour: string, skin = PLAIN, glow = 0, turn = 0) {
    m4.makeRotationY(turn).setPosition(x, y + h / 2, z);
    return this.add(new THREE.BoxGeometry(w, h, d), colour, skin, glow, m4);
  }

  /** a box between two corners */
  span(a: [number, number, number], b: [number, number, number], colour: string, skin = PLAIN, glow = 0) {
    return this.box((a[0] + b[0]) / 2, Math.min(a[1], b[1]), (a[2] + b[2]) / 2, Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]), colour, skin, glow);
  }

  cyl(x: number, y: number, z: number, r0: number, r1: number, h: number, sides: number, colour: string, skin = PLAIN, glow = 0) {
    m4.makeTranslation(x, y + h / 2, z);
    return this.add(new THREE.CylinderGeometry(r1, r0, h, sides), colour, skin, glow, m4);
  }

  /** a hipped or gabled roof: a prism whose ridge runs along its longer side */
  roof(x: number, y: number, z: number, w: number, h: number, d: number, colour: string, hip = 0.3) {
    const X = w / 2, Z = d / 2;
    const long = w >= d;
    const r = long ? X - hip * d : Z - hip * w;
    const a = long ? [-r, h, 0] : [0, h, -r];
    const b = long ? [r, h, 0] : [0, h, r];
    const c = [[-X, 0, -Z], [X, 0, -Z], [X, 0, Z], [-X, 0, Z]];
    const tri = long
      ? [c[3], c[2], b, c[3], b, a, c[1], c[0], a, c[1], a, b, c[0], c[3], a, c[2], c[1], b]
      : [c[0], b, a, c[0], c[3], b, c[2], a, b, c[2], c[1], a, c[1], c[0], a, c[3], c[2], b];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(tri.flat(), 3));
    m4.makeTranslation(x, y, z);
    return this.add(g, colour, PLAIN, 0, m4);
  }

  /** a flat shape in the x–y plane pushed back along z */
  extrude(shape: THREE.Shape, depth: number, colour: string, skin: number, at: THREE.Matrix4) {
    return this.add(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 }), colour, skin, 0, at);
  }

  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("skin", new THREE.Float32BufferAttribute(this.s, 2));
    this.p = this.n = this.c = this.s = [];
    g.computeBoundingSphere();
    return g;
  }
}

/** the same dice for the same seed */
export function dice(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
