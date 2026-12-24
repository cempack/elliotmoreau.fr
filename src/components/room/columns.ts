import { BoxGeometry, BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial } from "three";
import type { Host } from "./fixture";
import { HOME, lay, pixels, PX, RUG, TOP, wool } from "./rug";
import { dress } from "./surface";

/** s: what stands there goes down, all of it at once; then what comes next goes up, in a wave of so long over the whole rug, each column in so long */
const SINK = 0.26;
const PAUSE = 0.16;
const WAVE = 0.72;
const ONE = 0.42;
/** the same sums as in the shader: how far a column is down, and up again (0 to 1) */
const step = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
const part = (v: number) => Math.max(0, Math.min(1, v));
const risen = (e: number) => (e <= 0 ? 0 : 1 - Math.exp(-6 * e) * Math.cos(8 * e) * (1 - step((e - 0.75) / 0.25)));
const COUNT = RUG.px * RUG.py;

/** what stands on each pixel of the rug: how high, in which colour, and two numbers for whoever draws on it */
export type Field = { high: Float32Array; paint: Float32Array; mark: Float32Array };
export const blank = (): Field => ({ high: new Float32Array(COUNT), paint: new Float32Array(COUNT * 3), mark: new Float32Array(COUNT * 2).fill(9) });

/** the middle of a pixel of the rug, on the floor */
export const spotOf = (i: number, j: number) => ({ x: RUG.x + (i + 0.5 - RUG.px / 2) * PX, z: RUG.z + (j + 0.5 - RUG.py / 2) * PX });

/**
 * The rug as 7,488 columns, one for each of its pixels: they go up or down
 * to a new landscape in a wave that starts at Poupie's paws. There is only
 * ever one of them: the one before goes flat first. `ink` is GLSL
 * run once a column stands (`e` ≥ .99): it may change `vInk` and `tall`,
 * and reads `aMark`, `seat` and `uTick`.
 */
export class Columns {
  readonly mesh: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  /** the rug as it is */
  readonly rug = blank();
  private now: Field;
  private next: Field;
  private readonly at;
  private readonly u = { uGo: { value: 9 }, uFrom: { value: [HOME.x, HOME.z] as [number, number] }, uTick: { value: 0 } };
  private t = 9;

  constructor(
    private readonly host: Host,
    o: { key: string; decl?: string; ink?: string; uniforms?: Record<string, { value: unknown }> }
  ) {
    const rug = wool(host);
    const px = pixels(rug);
    const c = new Color();
    for (let i = 0; i < COUNT; i++) c.setRGB(px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255, "srgb").toArray(this.rug.paint, i * 3);
    this.now = this.next = this.rug;

    const g = new BoxGeometry(PX, 1, PX).translate(0, 0.5, 0) as BufferGeometry;
    g.deleteAttribute("uv");
    const m = new MeshStandardMaterial({ roughness: 0.82, metalness: 0, lightMap: host.light, lightMapIntensity: 0 });
    dress(m, host.shared, host.file.groups.length, { mapped: true });
    const inner = m.onBeforeCompile;
    m.onBeforeCompile = (s, gl) => {
      inner.call(m, s, gl);
      Object.assign(s.uniforms, this.u, o.uniforms);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>\nattribute vec4 aA, aB; attribute vec2 aMark; uniform float uGo, uTick; uniform vec2 uFrom; varying vec3 vInk, vUp;\n${o.decl ?? ""}`)
        .replace(
          "#include <begin_vertex>",
          `vec2 seat = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          float e = clamp((uGo - ${PAUSE.toFixed(2)} - distance(seat, uFrom)*${(WAVE / 1.9).toFixed(3)})/${ONE.toFixed(2)}, 0., 1.);
          // what was there goes flat; what comes lies there as a map, and then rises a little past its height and back
          float sink = smoothstep(0., 1., uGo/${SINK.toFixed(2)});
          float k = e <= 0. ? 0. : 1. - exp(-6.*e)*cos(8.*e)*(1. - smoothstep(.75, 1., e));
          float tall = max(aA.a*(1. - sink), aB.a*k);
          vInk = mix(aA.rgb, aB.rgb, sink);
          ${o.ink ?? ""}
          tall = max(tall, .001);
          vUp = normal;
          vec3 transformed = vec3(position.x, position.y*tall, position.z);`
        );
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vInk, vUp;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = vInk*(vUp.y > .5 ? 1. : .56 + .24*step(.5, vUp.z));");
    };
    m.customProgramCacheKey = () => o.key;
    this.mesh = new InstancedMesh(g, m, COUNT);
    const l = lay(rug);
    const uv1 = new Float32Array(COUNT * 2);
    const m4 = new Matrix4();
    for (let j = 0; j < RUG.py; j++)
      for (let i = 0; i < RUG.px; i++) {
        const { x, z } = spotOf(i, j);
        this.mesh.setMatrixAt(j * RUG.px + i, m4.makeTranslation(x, TOP, z));
        uv1.set([l[0] * x + l[1] * z + l[2], l[3] * x + l[4] * z + l[5]], (j * RUG.px + i) * 2);
      }
    g.setAttribute("uv1", new InstancedBufferAttribute(uv1, 2));
    this.at = {
      a: new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4),
      b: new InstancedBufferAttribute(new Float32Array(COUNT * 4), 4),
      mark: new InstancedBufferAttribute(new Float32Array(COUNT * 2), 2),
    };
    g.setAttribute("aA", this.at.a);
    g.setAttribute("aB", this.at.b);
    g.setAttribute("aMark", this.at.mark);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    host.scene.add(this.mesh);
    this.write();
  }

  private write() {
    for (const [to, f] of [[this.at.a, this.now], [this.at.b, this.next]] as const) {
      const v = to.array as Float32Array;
      for (let i = 0; i < COUNT; i++) {
        v[i * 4] = f.paint[i * 3];
        v[i * 4 + 1] = f.paint[i * 3 + 1];
        v[i * 4 + 2] = f.paint[i * 3 + 2];
        v[i * 4 + 3] = f.high[i];
      }
      to.needsUpdate = true;
    }
    (this.at.mark.array as Float32Array).set(this.next.mark);
    this.at.mark.needsUpdate = true;
  }

  /** what stands on the rug at this moment, as a landscape of its own */
  private present(): Field {
    if (this.settled) return this.next;
    const f = blank();
    const [a, b] = [this.now, this.next];
    const sink = step(this.t / SINK);
    const [x0, z0] = this.u.uFrom.value;
    for (let j = 0, i = 0; j < RUG.py; j++)
      for (let c = 0; c < RUG.px; c++, i++) {
        const { x, z } = spotOf(c, j);
        const e = part((this.t - PAUSE - (Math.hypot(x - x0, z - z0) * WAVE) / 1.9) / ONE);
        f.high[i] = Math.max(a.high[i] * (1 - sink), b.high[i] * risen(e));
        for (let n = i * 3; n < i * 3 + 3; n++) f.paint[n] = a.paint[n] + (b.paint[n] - a.paint[n]) * sink;
      }
    return f;
  }

  /** this landscape next, starting from here, whatever the one before had come to */
  become(next: Field, from: { x: number; z: number }) {
    this.now = this.present();
    this.next = next;
    this.write();
    this.t = this.host.calm ? 9 : 0;
    this.u.uFrom.value = [from.x, from.z];
    this.mesh.visible = true;
  }
  /** the wave has gone over the whole rug */
  get settled() {
    return this.t > PAUSE + WAVE + ONE + 0.1;
  }
  frame(dt: number) {
    this.t += dt;
    this.u.uGo.value = this.t;
    if (!this.host.calm) this.u.uTick.value += dt;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
