import { BoxGeometry, BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial } from "three";
import type { Host } from "./fixture";
import { HOME, lay, pixels, PX, RUG, TOP, wool } from "./rug";
import { dress } from "./surface";

/** how long the wave takes over the whole rug, and one column in it (s) */
export const WAVE = 0.95;
export const ONE = 0.5;
const COUNT = RUG.px * RUG.py;

/** what stands on each pixel of the rug: how high, in which colour, and two numbers for whoever draws on it */
export type Field = { high: Float32Array; paint: Float32Array; mark: Float32Array };
export const blank = (): Field => ({ high: new Float32Array(COUNT), paint: new Float32Array(COUNT * 3), mark: new Float32Array(COUNT * 2).fill(9) });

/** the middle of a pixel of the rug, on the floor */
export const spotOf = (i: number, j: number) => ({ x: RUG.x + (i + 0.5 - RUG.px / 2) * PX, z: RUG.z + (j + 0.5 - RUG.py / 2) * PX });

/**
 * The rug as 7,488 columns, one for each of its pixels: they go up or down
 * to a new landscape in a wave that starts at Poupie's paws. `ink` is GLSL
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
          float e = clamp((uGo - distance(seat, uFrom)*${(WAVE / 1.9).toFixed(3)})/${ONE.toFixed(2)}, 0., 1.);
          // down first, a little below where it was, then up past its new height and back
          float k = e < .4 ? 0. : 1. - exp(-6.*(e - .4)/.6)*cos(8.*(e - .4)/.6)*(1. - smoothstep(.85, 1., e));
          float tall = e < .4 ? aA.a*(1. - smoothstep(0., .4, e)) : aB.a*k;
          vInk = e < .4 ? aA.rgb : aB.rgb;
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

  /** this landscape next, starting from here; one still on its way counts as done */
  become(next: Field, from: { x: number; z: number }) {
    this.now = this.next;
    this.next = next;
    this.write();
    this.t = this.host.calm ? 9 : 0;
    this.u.uFrom.value = [from.x, from.z];
    this.mesh.visible = true;
  }
  /** the wave has gone over the whole rug */
  get settled() {
    return this.t > WAVE + ONE + 0.1;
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
