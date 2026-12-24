import { BufferAttribute, BufferGeometry, Color, MeshStandardMaterial } from "three";
import type { Host } from "./fixture";
import { lay, RUG } from "./rug";
import { dress } from "./surface";

/** one little cube of a landmark (m) */
export const CUBE = 0.0146;

type Cell = { c: Color; glow: number };
const key = (x: number, y: number, z: number) => (x + 128) | ((y + 128) << 8) | ((z + 128) << 16);

const SIDES: [number, number, number][] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
/** the light a side gets when nothing is in its way: roofs most, the back least */
const FACING = [0.74, 0.7, 1, 0.4, 0.88, 0.5];
const inks = new Map<string, Color>();
const inkOf = (c: string) => inks.get(c) ?? inks.set(c, new Color(c)).get(c)!;

/** Things built from little cubes: x to the right, y up, z towards whoever is looking; the middle of the foot is 0, 0, 0. */
export class Cubes {
  private readonly cells = new Map<number, Cell>();

  set(x: number, y: number, z: number, c: string, glow = 0) {
    this.cells.set(key(Math.round(x), Math.round(y), Math.round(z)), { c: inkOf(c), glow });
    return this;
  }
  clear(x: number, y: number, z: number, w = 1, h = 1, d = 1) {
    for (let k = 0; k < d; k++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.cells.delete(key(x + i, y + j, z + k));
    return this;
  }
  has(x: number, y: number, z: number) {
    return this.cells.has(key(x, y, z));
  }
  /** a block from its lower left back corner */
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: string | ((x: number, y: number, z: number) => string | null), glow = 0) {
    for (let k = 0; k < d; k++)
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const ink = typeof c === "string" ? c : c(x + i, y + j, z + k);
          if (ink) this.set(x + i, y + j, z + k, ink, glow);
        }
    return this;
  }
  ball(x: number, y: number, z: number, r: number, c: string | ((x: number, y: number, z: number) => string | null), glow = 0, [sx, sy, sz] = [1, 1, 1]) {
    const n = Math.ceil(r * Math.max(sx, sy, sz));
    for (let k = -n; k <= n; k++)
      for (let j = -n; j <= n; j++)
        for (let i = -n; i <= n; i++) {
          const [a, b, d] = [Math.round(x) + i, Math.round(y) + j, Math.round(z) + k];
          if (((a - x) / sx) ** 2 + ((b - y) / sy) ** 2 + ((d - z) / sz) ** 2 > r * r) continue;
          const ink = typeof c === "string" ? c : c(a, b, d);
          if (ink) this.set(a, b, d, ink, glow);
        }
    return this;
  }
  /** a round tower */
  drum(x: number, y: number, z: number, r: number, h: number, c: string | ((x: number, y: number, z: number) => string | null), glow = 0) {
    const n = Math.ceil(r);
    for (let j = 0; j < h; j++)
      for (let k = -n; k <= n; k++)
        for (let i = -n; i <= n; i++) {
          if (i * i + k * k > r * r + 0.3) continue;
          const ink = typeof c === "string" ? c : c(x + i, y + j, z + k);
          if (ink) this.set(x + i, y + j, z + k, ink, glow);
        }
    return this;
  }

  /** only the sides that can be seen, darker in the corners */
  geometry() {
    const at: number[] = [];
    const normal: number[] = [];
    const colour: number[] = [];
    const glow: number[] = [];
    const index: number[] = [];
    for (const [k, cell] of this.cells) {
      const [x, y, z] = [(k & 255) - 128, ((k >> 8) & 255) - 128, ((k >> 16) & 255) - 128];
      SIDES.forEach(([nx, ny, nz], s) => {
        if (this.has(x + nx, y + ny, z + nz)) return;
        const [u, v] = nx ? [[0, 1, 0], [0, 0, 1]] : ny ? [[0, 0, 1], [1, 0, 0]] : [[1, 0, 0], [0, 1, 0]];
        const first = at.length / 3;
        const flip = nx + ny + nz < 0;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          at.push((x + 0.5 * (nx + a * u[0] + b * v[0])) * CUBE, (y + 0.5 + 0.5 * (ny + a * u[1] + b * v[1])) * CUBE, (z + 0.5 * (nz + a * u[2] + b * v[2])) * CUBE);
          normal.push(nx, ny, nz);
          const near = (p: number, q: number) => +this.has(x + nx + p * a * u[0] + q * b * v[0], y + ny + p * a * u[1] + q * b * v[1], z + nz + p * a * u[2] + q * b * v[2]);
          const [e, f] = [near(1, 0), near(0, 1)];
          const shade = cell.glow ? 1 : FACING[s] * [1, 0.8, 0.64, 0.5][e && f ? 3 : e + f + near(1, 1)];
          colour.push(cell.c.r * shade, cell.c.g * shade, cell.c.b * shade);
          glow.push(cell.glow);
        }
        index.push(...(flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).map((i) => first + i));
      });
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(at), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(colour), 3));
    g.setAttribute("aGlow", new BufferAttribute(new Float32Array(glow), 1));
    g.setIndex(index);
    return g;
  }
}

/** where the rug surely is, for whatever has left it */
const span = (at: number, size: number) => [at - size * 0.47, at + size * 0.47].map((n) => n.toFixed(4));

/**
 * What the cubes are made of: painted wood, in the light that falls on the
 * floor where they stand, wherever they go. `lamp` is how bright their
 * windows and headlights are.
 */
export function cubeMaterial(host: Host, rug: Parameters<typeof lay>[0]) {
  const m = new MeshStandardMaterial({ roughness: 0.62, metalness: 0, vertexColors: true, lightMap: host.light, lightMapIntensity: 0 });
  const seat = lay(rug).map((n) => n.toFixed(6));
  const [u, v] = [seat.slice(0, 3).join(), seat.slice(3).join()];
  const lamp = { value: 1 };
  dress(m, host.shared, host.file.groups.length, { mapped: true });
  const inner = m.onBeforeCompile;
  m.onBeforeCompile = (s, gl) => {
    inner.call(m, s, gl);
    s.uniforms.uLamp = lamp;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aGlow; varying float vGlow;")
      .replace("#include <worldpos_vertex>", `#include <worldpos_vertex>\nvGlow = aGlow; { vec4 on = modelMatrix * vec4(transformed, 1.); on.xz = clamp(on.xz, vec2(${span(RUG.x, RUG.w)[0]}, ${span(RUG.z, RUG.d)[0]}), vec2(${span(RUG.x, RUG.w)[1]}, ${span(RUG.z, RUG.d)[1]})); vLightMapUv = vec2(dot(vec3(${u}), vec3(on.x, on.z, 1.)), dot(vec3(${v}), vec3(on.x, on.z, 1.))); }`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGlow; uniform float uLamp;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * max(vGlow, 0.) * uLamp;")
      // (a ball has no sides to paint: it is darker below)
      .replace("#include <lights_physical_fragment>", "if (vGlow < 0.) { float up = dot(normal, (viewMatrix*vec4(0., 1., 0., 0.)).xyz); gBaked *= .74 + .42*up + .1*up*up; }\n#include <lights_physical_fragment>");
  };
  m.customProgramCacheKey = () => "cubes";
  return Object.assign(m, { lamp });
}
