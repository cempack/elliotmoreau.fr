import { BoxGeometry, BufferGeometry, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Raycaster, Vector2, Vector3 } from "three";
import type { Fixture, Host } from "@/components/room/fixture";
import type { Perch } from "@/components/room/room";
import { c01 } from "@/components/room/ease";
import { HOME, lay, pixels, PX, RUG, TOP, wool } from "@/components/room/rug";
import { dress } from "@/components/room/surface";

/**
 * The rug grows into the city of the code: every plot is four of its pixels
 * wide and keeps their colour. Each project is a quarter of it, as tall as
 * there is code in it, and Poupie, the only giant in town, stands in the
 * one that's chosen.
 */

const PLOT = 4;
const [NX, NZ] = [RUG.px / PLOT - 2, RUG.py / PLOT - 2];
/** the coffee stands here */
const STOOL = [-0.86, 1.95, 0.27] as const;
/** how long a jump takes at least (s) */
const LEAP = 0.42;

/** the colours of the rug, one for each quarter and never the same next door */
const INKS = ["#c8402c", "#e0a63a", "#1f7468", "#f0e2c6", "#3b2350", "#e98a80", "#3f83c9"].map((c) => new Color(c));

export type Lot = { name: string; /** 0 to 1: how much there is of it */ weight: number };
type House = { lot: number; x: number; z: number; wide: number; tall: number; late: number; now: number; lit: number; cap: number };
type Quarter = { x: number; z: number; tall: number; ink: Color; houses: number[] };

const roll = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export class City implements Fixture {
  private readonly walls: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  private readonly caps: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  private readonly lit: InstancedBufferAttribute;
  private readonly houses: House[] = [];
  /** what the rug has where each house stands */
  private readonly ground: Color[] = [];
  private readonly ink = new Color();
  private quarters: Quarter[] = [];
  private lots: Lot[] = [];
  private readonly m = new Matrix4();
  private up = false;
  /** since it started to rise, or to go (s) */
  private t = 0;
  private live = false;
  private chosen = -1;
  private near = -1;
  /** Poupie, on the way from one quarter to the next */
  private readonly from = new Vector3(HOME.x, HOME.y, HOME.z);
  private readonly to = this.from.clone();
  private leap = 1;
  private lasts = LEAP;
  private readonly paws = this.from.clone();
  private turn = -0.3;
  private turned = -0.3;
  private landed = 9;
  private landing = false;
  private night = 0;
  private readonly ray = new Raycaster();

  constructor(
    private readonly host: Host,
    private readonly dog: { perch: Perch | null; readonly evening: number }
  ) {
    const rug = wool(host);
    const px = pixels(rug);
    const m = lay(rug);
    const light = (x: number, z: number) => [m[0] * x + m[1] * z + m[2], m[3] * x + m[4] * z + m[5]] as const;

    const colours = this.ground;
    for (let j = 1; j <= NZ; j++)
      for (let i = 1; i <= NX; i++) {
        const [cx, cy] = [i * PLOT + 2, j * PLOT + 2];
        const x = RUG.x + (cx - RUG.px / 2) * PX;
        const z = RUG.z + (cy - RUG.py / 2) * PX;
        if (Math.hypot(x - STOOL[0], z - STOOL[1]) < STOOL[2]) continue;
        const n = i * 100 + j;
        this.houses.push({ lot: -1, x, z, wide: roll(n) < 0.33 ? 2 : 3, tall: 0, late: roll(n + 0.5), now: 0, lit: 0, cap: 0 });
        const at = (cy * RUG.px + cx) * 4;
        colours.push(new Color().setRGB(px[at] / 255, px[at + 1] / 255, px[at + 2] / 255, "srgb"));
      }
    const count = this.houses.length;
    const material = (glass: boolean) => {
      const m = new MeshStandardMaterial({ roughness: 0.86, metalness: 0, lightMap: host.light, lightMapIntensity: 0 });
      dress(m, host.shared, host.file.groups.length, { mapped: true });
      const inner = m.onBeforeCompile;
      m.onBeforeCompile = (s, gl) => {
        inner.call(m, s, gl);
        s.vertexShader = s.vertexShader
          .replace("#include <common>", "#include <common>\nattribute float aLit; attribute float aSeed; varying vec3 vCell, vFace; varying float vLit, vSeed, vTall;")
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            vFace = normal; vLit = aLit; vSeed = aSeed; vTall = instanceMatrix[1][1];
            vCell = vec3((position.x + .5)*instanceMatrix[0][0], position.y*vTall, (position.z + .5)*instanceMatrix[2][2])/${PX.toFixed(6)};`
          );
        s.fragmentShader = s.fragmentShader
          .replace("#include <common>", "#include <common>\nvarying vec3 vCell, vFace; varying float vLit, vSeed, vTall;\nfloat pick(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y)*p.z); }")
          // the streets between the walls get less of the room's light than the roofs do
          .replace("#include <lights_physical_fragment>", (all) => all)
          .replace(
            "#include <lights_fragment_begin>",
            `float side = 1. - step(.5, vFace.y);
            gBaked *= mix(1., (.52 + .3*step(.5, vFace.z) + .14*step(vFace.x, -.5))*mix(.34, 1., smoothstep(0., 9., vCell.y)), side);
            #include <lights_fragment_begin>`
          )
          .replace(
            "#include <emissivemap_fragment>",
            glass
              ? `#include <emissivemap_fragment>
            if (abs(vFace.y) < .5) {
              vec2 g = vec2(abs(vFace.x) > .5 ? vCell.z : vCell.x, vCell.y*.5);
              vec2 id = floor(g), q = abs(fract(g) - .5);
              float pane = step(q.x, .27)*step(q.y, .3)*step(.9, id.y)*step(id.y + 1.4, vTall/${(PX * 2).toFixed(6)});
              float dice = pick(vec3(id + 7., vSeed*91. + dot(vFace, vec3(3., 5., 9.))));
              float on = step(dice, vLit);
              diffuseColor.rgb *= 1. - .5*pane*(1. - on);
              totalEmissiveRadiance += pane*on*vec3(1., .56, .2)*uGlow*(.75 + .5*fract(dice*57.));
            }`
              : "#include <emissivemap_fragment>"
          )
          .replace("void main() {", "uniform float uGlow;\nvoid main() {");
        s.uniforms.uGlow = this.glow;
      };
      m.customProgramCacheKey = () => `city-${glass}`;
      return m;
    };
    const box = () => {
      const g = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
      g.deleteAttribute("uv");
      return g;
    };
    const uv1 = new Float32Array(count * 2);
    this.houses.forEach((h, i) => uv1.set(light(h.x, h.z), i * 2));
    this.lit = new InstancedBufferAttribute(new Float32Array(count), 1).setUsage(DynamicDrawUsage);
    const make = (glass: boolean) => {
      const g = box();
      g.setAttribute("uv1", new InstancedBufferAttribute(uv1, 2));
      g.setAttribute("aLit", this.lit);
      g.setAttribute("aSeed", new InstancedBufferAttribute(new Float32Array(this.houses.map((h) => h.late)), 1));
      const mesh = new InstancedMesh(g, material(glass), count);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      colours.forEach((c, i) => mesh.setColorAt(i, c));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.visible = false;
      host.scene.add(mesh);
      return mesh;
    };
    this.walls = make(true);
    this.caps = make(false);
  }
  private readonly glow = { value: 1 };
  /** the place it gave Poupie last: another scene may have taken over since */
  private mine: Perch | null = null;

  /** the projects, the most important first; the tallest quarters stand at the back, so none hides another */
  fill(lots: Lot[]) {
    this.lots = lots;
    const n = lots.length;
    if (!n) return;
    // even quarters: points that push each other to the middle of what is nearest to them
    const at = lots.map((_, i) => ({ x: RUG.x + (roll(i + 3) - 0.5) * RUG.w * 0.9, z: RUG.z + (roll(i + 77) - 0.5) * RUG.d * 0.9 }));
    const mine = (h: House) => at.reduce((best, p, i) => ((p.x - h.x) ** 2 + (p.z - h.z) ** 2 < (at[best].x - h.x) ** 2 + (at[best].z - h.z) ** 2 ? i : best), 0);
    for (let turn = 0; turn < 26; turn++) {
      const sum = at.map(() => [0, 0, 0]);
      for (const h of this.houses) {
        const s = sum[mine(h)];
        s[0] += h.x;
        s[1] += h.z;
        s[2]++;
      }
      sum.forEach(([x, z, k], i) => k && Object.assign(at[i], { x: x / k, z: z / k }));
    }
    const back = at.map((_, i) => i).sort((a, b) => at[a].z - at[b].z);
    const big = lots.map((_, i) => i).sort((a, b) => lots[b].weight - lots[a].weight);
    const seat: number[] = [];
    back.forEach((spot, k) => (seat[spot] = big[k]));
    this.quarters = lots.map(() => ({ x: 0, z: 0, tall: 0, ink: INKS[0], houses: [] }));
    at.forEach((p, spot) => Object.assign(this.quarters[seat[spot]], p));
    const done: Quarter[] = [];
    const apart = (a: Quarter, b: Quarter) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
    for (const q of this.quarters) {
      const near = done.slice().sort((a, b) => apart(a, q) - apart(b, q)).slice(0, 4);
      const free = INKS.filter((ink) => !near.some((n) => n.ink === ink));
      q.ink = free[(done.length * 3) % free.length];
      done.push(q);
    }
    this.houses.forEach((h, i) => {
      h.lot = seat[mine(h)];
      const q = this.quarters[h.lot];
      q.houses.push(i);
      const far = Math.hypot(h.x - q.x, h.z - q.z);
      const peak = 0.13 + lots[h.lot].weight * 0.62;
      const depth = 1.12 - 0.42 * ((h.z - RUG.z) / RUG.d + 0.5);
      h.tall = Math.max(1, Math.round(((0.035 + peak * Math.exp(-((far / 0.2) ** 2)) * (0.55 + 0.55 * roll(i + 9)) * depth) / PX))) * PX;
      h.cap = h.tall > 0.2 && roll(i + 40) < 0.62 ? (roll(i + 60) < 0.5 ? 2 : 3) * PX : 0;
      q.tall = Math.max(q.tall, h.tall + h.cap);
    });
    this.live = true;
    this.host.redraw();
  }

  show(on: boolean) {
    if (on === this.up) return;
    this.up = on;
    this.t = this.host.calm ? 9 : 0;
    this.live = true;
    this.walls.visible = this.caps.visible = true;
    if (on) {
      this.chosen = -1;
      this.from.copy(this.to);
      // up in the air first; the city starts where the paws come down
      this.hop(this.to.x, this.to.z, 0.52);
    }
    this.host.redraw();
  }

  /** Poupie jumps over to this one */
  choose(name: string) {
    const i = this.lots.findIndex((l) => l.name === name);
    if (i === this.chosen) return;
    this.chosen = i;
    this.live = true;
    const q = this.quarters[i];
    // in front of its towers, towards whoever is looking
    if (q) this.hop(Math.max(RUG.x - 1.08, Math.min(RUG.x + 1.08, q.x)), Math.min(RUG.z + 0.66, q.z + 0.13));
    this.host.redraw();
  }
  hover(name: string) {
    const i = this.lots.findIndex((l) => l.name === name);
    if (i === this.near) return;
    this.near = i;
    this.live = true;
    this.host.redraw();
  }
  private hop(x: number, z: number, lasts = 0) {
    this.from.copy(this.paws).setY(TOP);
    this.to.set(x, TOP, z);
    const far = this.from.distanceTo(this.to);
    this.lasts = lasts || LEAP + far * 0.16;
    this.leap = this.host.calm ? 1 : 0;
    this.landing = true;
    if (far > 0.05) this.turn = Math.max(-0.8, Math.min(0.8, Math.atan2(x - this.from.x, 1.1)));
    if (this.host.calm) this.paws.copy(this.to);
  }

  /** which project is under this point of the window (−1 to 1) */
  at(x: number, y: number): string {
    this.ray.setFromCamera(new Vector2(x, y), this.host.camera);
    const hit = this.ray.intersectObjects([this.walls, this.caps], false)[0];
    if (hit?.instanceId == null) return "";
    return this.lots[this.houses[hit.instanceId].lot]?.name ?? "";
  }
  /** the box round a project's quarter, for `room.rect` */
  box(name: string): readonly number[] | null {
    const q = this.quarters[this.lots.findIndex((l) => l.name === name)];
    return q ? [q.x - 0.17, TOP, q.z - 0.13, q.x + 0.17, Math.max(0.16, q.tall * 0.8), q.z + 0.13] : null;
  }

  frame(now: number, dt: number) {
    if (!this.walls.visible) return false;
    const calm = this.host.calm;
    this.t += dt;
    // the giant
    if (this.leap < 1) {
      this.leap = Math.min(1, this.leap + dt / this.lasts);
      const k = this.leap;
      this.paws.lerpVectors(this.from, this.to, k * k * (3 - 2 * k));
      this.paws.y = TOP + (0.2 + this.from.distanceTo(this.to) * 0.24) * 4 * k * (1 - k);
      this.live = true;
    }
    if (this.leap >= 1 && this.landing) {
      this.landing = false;
      this.landed = 0;
    }
    this.landed += dt;
    this.turned += (this.turn - this.turned) * (calm ? 1 : 1 - Math.exp(-7 * dt));
    if (this.leap >= 1 && this.landed > 0.7) this.turn = Math.max(-0.35, Math.min(0.35, (0.2 - this.to.x) * 0.3));
    if (Math.abs(this.turn - this.turned) > 0.002) this.live = true;
    const squash = this.leap < 1 ? 1 + 0.1 * Math.sin(this.leap * Math.PI) : 1 - 0.16 * Math.exp(-this.landed * 13) * Math.cos(this.landed * 22);
    if (this.up || (this.t < 0.75 && this.dog.perch === this.mine)) this.dog.perch = this.mine = { x: this.paws.x, y: this.paws.y, z: this.paws.z, turn: this.turned, squash };

    const night = this.dog.evening;
    if (Math.abs(night - this.night) > 0.01) {
      this.night = night;
      this.live = true;
    }
    if (this.t < 3.2 || this.landed < 1.6) this.live = true;
    if (!this.live) return false;
    this.live = false;
    this.glow.value = 2.6 + 4.6 * (1 - night);

    let still = true;
    const near = (v: number, to: number, rate: number) => {
      if (calm || Math.abs(to - v) < 0.0006) return to;
      still = false;
      return v + (to - v) * (1 - Math.exp(-rate * dt));
    };
    for (let i = 0; i < this.houses.length; i++) {
      const h = this.houses[i];
      const far = Math.hypot(h.x - this.paws.x, h.z - this.paws.z);
      // up out of the rug in a ring round the paws, each a little past its height and back
      let rise = 1;
      if (!calm && this.up && this.t < 3.2) {
        const e = (this.t - 0.5 - Math.hypot(h.x - RUG.x + 0.1, h.z - RUG.z + 0.05) * 0.62 - h.late * 0.12) / 0.58;
        rise = e <= 0 ? 0 : 1 - Math.exp(-5.2 * e) * Math.cos(7.5 * e);
      } else if (!this.up) rise = calm ? 0 : Math.max(0, 1 - Math.max(0, this.t - h.late * 0.12) / 0.38) ** 2;
      const mine = h.lot === this.chosen;
      // the ones under the paws make room, the chosen quarter stands up straighter
      const room = c01((far - 0.13) / 0.12);
      // and nothing tall stands between Poupie's face and the visitor
      const ahead = h.z - this.paws.z;
      const front = ahead > 0.05 ? c01((0.72 - ahead) / 0.3) * c01((0.3 - Math.abs(h.x - this.paws.x)) / 0.12) : 0;
      const goal = Math.min(h.tall, h.tall + (0.13 - h.tall) * front) * (mine ? 1.42 : h.lot === this.near ? 1.2 : this.chosen >= 0 ? 0.8 : 1) * (0.04 + 0.96 * room * room);
      h.now = near(h.now || goal, goal, 11);
      const wave = 1 + 0.3 * Math.exp(-this.landed * 3) * Math.exp(-(((far - this.landed * 1.7) / 0.13) ** 2));
      const tall = Math.max(0.0008, h.now * rise * wave);
      const lit = mine || h.lot === this.near ? 0.92 : (this.chosen >= 0 ? 0.1 : 0.16) + night * 0.36;
      h.lit = near(h.lit, this.t < 1.1 && this.up ? 0 : lit, 5);
      this.lit.setX(i, h.lit);
      // the rug's own colour at first; up in the air it's the quarter's, and the chosen one's is the brightest
      const full = c01(rise * 1.6 - 0.2);
      const bright = (mine ? 1.25 : h.lot === this.near ? 1.12 : this.chosen >= 0 ? 0.72 : 0.95) * (0.88 + 0.24 * h.late);
      this.ink.copy(this.ground[i]).lerp(this.quarters[h.lot].ink, full * 0.9).multiplyScalar(1 + (bright - 1) * full);
      this.walls.setColorAt(i, this.ink);
      this.caps.setColorAt(i, this.ink);
      const w = h.wide * PX;
      this.walls.setMatrixAt(i, this.m.makeScale(w, tall, w).setPosition(h.x, TOP, h.z));
      const cap = h.cap * c01(rise * 4 - 3) * room;
      this.caps.setMatrixAt(i, this.m.makeScale(w * 0.52, Math.max(0.0004, cap), w * 0.52).setPosition(h.x, TOP + tall - 0.0004, h.z));
    }
    this.walls.instanceColor!.needsUpdate = this.caps.instanceColor!.needsUpdate = true;
    this.lit.needsUpdate = this.walls.instanceMatrix.needsUpdate = this.caps.instanceMatrix.needsUpdate = true;
    this.walls.boundingSphere = this.caps.boundingSphere = null;
    this.host.gl.shadowMap.needsUpdate = true;
    if (!still) this.live = true;
    if (!this.up && this.t > 0.75) {
      this.walls.visible = this.caps.visible = false;
      if (this.dog.perch === this.mine) this.dog.perch = null;
      this.to.set(HOME.x, HOME.y, HOME.z);
      this.paws.copy(this.to);
    }
    void now;
    return true;
  }

  dispose() {
    for (const m of [this.walls, this.caps]) {
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
      m.dispose();
    }
  }
}
