import { BoxGeometry, BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial } from "three";
import type { Fixture, Host } from "@/components/room/fixture";
import type { Perch } from "@/components/room/room";
import { smooth } from "@/components/room/ease";
import { HOME, lay, pixels, PX, RUG, TOP, wool } from "@/components/room/rug";
import { dress } from "@/components/room/surface";
import type { ReliefData } from "./relief/load";
import { Car, SEAT } from "./car";
import { along, build, type Road } from "./road";
import type { Stop } from "./terrain";

/**
 * The rug becomes a country: every pixel of it is a column that goes up or
 * down to that land's real height, in a wave that starts at Poupie's paws.
 * Where Elliot has travelled, Poupie does the trip again in a small car,
 * from stop to stop, and the road is laid behind her.
 */

type Paws = Leg & { size: number };
/** how far before and behind the car the road says which way it points, and how fast she drives (m, m/s) */
const AHEAD = 0.04;
const FAST = 0.5;
/** how long the wave takes over the whole rug, and one column in it (s) */
const WAVE = 0.95;
const ONE = 0.5;
const HOP = 0.62;

const LAND = ["#dfe08c", "#b9d56f", "#8fc262", "#66a95c", "#4c8f58", "#6d8a52", "#a08a5a", "#a98873", "#cfc9c4", "#ffffff"].map((c) => new Color(c));
const SEA = [new Color("#3f9fd8"), new Color("#58b4e4"), new Color("#8fd3ee")];
const [WAY, ROAD, DASH] = ["#ff3b2f", "#3b3a4c", "#fff3d6"].map((c) => { const v = new Color(c); return `vec3(${v.r.toFixed(3)}, ${v.g.toFixed(3)}, ${v.b.toFixed(3)})`; });

type Field = { high: Float32Array; paint: Float32Array; way: Float32Array };
export type Leg = { x: number; y: number; z: number };

export class Country implements Fixture {
  private readonly mesh: InstancedMesh<BufferGeometry, MeshStandardMaterial>;
  private readonly rug: Field;
  private now: Field;
  private next: Field;
  private readonly at = { a: null! as InstancedBufferAttribute, b: null! as InstancedBufferAttribute, w: null! as InstancedBufferAttribute };
  private readonly u = { uGo: { value: 9 }, uFrom: { value: [0, 0] as [number, number] }, uWay: { value: 0 }, uTick: { value: 0 } };
  private t = 9;
  private up = false;
  private live = true;
  /** the trip: the road, the last stop she came to and the next, how far along she is and has been */
  private road: Road | null = null;
  private readonly car: Car;
  private riding = false;
  /** nobody has asked for a stop: she goes from one to the next by herself */
  private alone = true;
  private leg = 0;
  private goal = 0;
  private far = 0;
  private reach = 0;
  private speed = 0;
  private rolled = 0;
  /** 1 along the road, −1 back */
  private facing = 1;
  private tilt = 0;
  private parked = 0;
  private spot: Leg = { ...HOME };
  private from: Paws = { ...HOME, size: 1 };
  private to = { ...this.from };
  private paws = { ...this.from };
  private hop = 1;
  private lasts = HOP;
  private rest = 0;
  private landed = 9;
  private turn = -0.3;
  private turned = -0.3;
  /** the place it gave Poupie last: another scene may have taken over since */
  private mine: Perch | null = null;
  private told: ((leg: number, here: boolean) => void) | null = null;

  constructor(
    private readonly host: Host,
    private readonly dog: { perch: Perch | null }
  ) {
    const count = RUG.px * RUG.py;
    const rug = wool(host);
    const px = pixels(rug);
    const blank = (): Field => ({ high: new Float32Array(count), paint: new Float32Array(count * 3), way: new Float32Array(count * 2).fill(9) });
    this.rug = blank();
    const c = new Color();
    for (let i = 0; i < count; i++) c.setRGB(px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255, "srgb").toArray(this.rug.paint, i * 3);
    this.now = this.next = this.rug;

    const g = new BoxGeometry(PX, 1, PX).translate(0, 0.5, 0) as BufferGeometry;
    g.deleteAttribute("uv");
    const uv1 = new Float32Array(count * 2);
    const l = lay(rug);
    const m4 = new Matrix4();
    const m = new MeshStandardMaterial({ roughness: 0.82, metalness: 0, lightMap: host.light, lightMapIntensity: 0 });
    dress(m, host.shared, host.file.groups.length, { mapped: true });
    const inner = m.onBeforeCompile;
    m.onBeforeCompile = (s, gl) => {
      inner.call(m, s, gl);
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 aA, aB; attribute vec2 aWay; uniform float uGo, uWay, uTick; uniform vec2 uFrom; varying vec3 vInk, vUp; varying float vH;")
        .replace(
          "#include <begin_vertex>",
          `vec2 seat = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          float e = clamp((uGo - distance(seat, uFrom)*${(WAVE / 1.9).toFixed(3)})/${ONE.toFixed(2)}, 0., 1.);
          // down first, a little below where it was, then up past its new height and back
          float k = e < .4 ? 0. : 1. - exp(-6.*(e - .4)/.6)*cos(8.*(e - .4)/.6)*(1. - smoothstep(.85, 1., e));
          float tall = mix(aA.a*(1. - smoothstep(0., .4, e)), aB.a, k);
          if (e < .4) tall = aA.a*(1. - smoothstep(0., .4, e));
          vInk = e < .4 ? aA.rgb : aB.rgb;
          float sea = step(aB.a, .004)*step(.4, e);
          tall += sea*(.004 + .003*sin(seat.x*9. + uTick*1.7)*sin(seat.y*11. - uTick*1.1));
          // the way there: dotted ahead, a road behind Poupie, and a square for each stop
          if (aWay.y < 8.5 && e >= .99) {
            bool been = aWay.x <= uWay;
            if (aWay.y > 1.5) { vInk = been ? ${WAY} : ${DASH}; tall += ${(PX * 0.35).toFixed(4)}; }
            else if (been) vInk = aWay.y > .5 ? ${DASH} : ${ROAD};
            else if (aWay.y > .5) vInk = ${DASH};
          }
          tall = max(tall, .001);
          vUp = normal; vH = tall;
          vec3 transformed = vec3(position.x, position.y*tall, position.z); vH = transformed.y;`
        );
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vInk, vUp; varying float vH;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = vInk*(vUp.y > .5 ? 1. : .56 + .24*step(.5, vUp.z));");
    };
    m.customProgramCacheKey = () => "country";
    this.mesh = new InstancedMesh(g, m, count);
    for (let j = 0; j < RUG.py; j++)
      for (let i = 0; i < RUG.px; i++) {
        const [x, z] = [RUG.x + (i + 0.5 - RUG.px / 2) * PX, RUG.z + (j + 0.5 - RUG.py / 2) * PX];
        const n = j * RUG.px + i;
        this.mesh.setMatrixAt(n, m4.makeTranslation(x, TOP, z));
        uv1.set([l[0] * x + l[1] * z + l[2], l[3] * x + l[4] * z + l[5]], n * 2);
      }
    g.setAttribute("uv1", new InstancedBufferAttribute(uv1, 2));
    this.at.a = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.at.b = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.at.w = new InstancedBufferAttribute(new Float32Array(count * 2).fill(9), 2);
    g.setAttribute("aA", this.at.a);
    g.setAttribute("aB", this.at.b);
    g.setAttribute("aWay", this.at.w);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    host.scene.add(this.mesh);
    this.write();
    this.car = new Car(host, rug);
  }

  private write() {
    const { a, b, w } = this.at;
    const count = RUG.px * RUG.py;
    for (const [to, f] of [[a, this.now], [b, this.next]] as const) {
      const v = to.array as Float32Array;
      for (let i = 0; i < count; i++) {
        v[i * 4] = f.paint[i * 3];
        v[i * 4 + 1] = f.paint[i * 3 + 1];
        v[i * 4 + 2] = f.paint[i * 3 + 2];
        v[i * 4 + 3] = f.high[i];
      }
      to.needsUpdate = true;
    }
    (w.array as Float32Array).set(this.next.way);
    w.needsUpdate = true;
  }

  /** says which stop Poupie came to last, and whether she is still there; −1 when there is no trip */
  whenThere(run: ((leg: number, here: boolean) => void) | null) {
    this.told = run;
  }
  /** where the stops stand, for whoever touches one */
  get stops(): Leg[] {
    const r = this.road;
    return r ? r.stops.map((far) => along(r, far)) : [];
  }

  /** this land next; null: a rug again */
  become(d: ReliefData | null, place: { lat: number; lon: number }, stops: Stop[]) {
    const made = d ? raise(d, stops) : null;
    // cut short in the middle of the last change: from there on it counts as done
    this.now = this.next;
    this.next = made?.field ?? this.rug;
    this.write();
    this.t = this.host.calm ? 9 : 0;
    this.u.uFrom.value = [this.paws.x, this.paws.z];
    this.road = made?.road ?? null;
    this.riding = false;
    this.far = this.reach = this.speed = 0;
    this.leg = this.goal = this.rest = 0;
    this.alone = true;
    this.up = !!d;
    this.mesh.visible = true;
    if (this.road) {
      const a = along(this.road, 0);
      const b = along(this.road, AHEAD);
      this.turn = this.turned = Math.atan2(b.x - a.x, b.z - a.z);
      this.jump(this.seat(a), 0.95);
    } else this.jump(made ? { ...made.spot(place.lat, place.lon), size: 1 } : { ...HOME, size: 1 }, made ? 0.95 : 0.6);
    this.wake();
  }
  /** go and see that stop, on the road that is already there or a new stretch of it */
  drive(stop: number) {
    if (!this.road || !this.riding) return;
    this.goal = Math.max(0, Math.min(this.road.stops.length - 1, stop));
    this.alone = false;
    this.rest = 0;
    if (this.host.calm) {
      this.far = this.road.stops[this.goal];
      this.leg = this.goal;
      this.told?.(this.leg, true);
    }
    this.wake();
  }

  /** where she sits when the car is there */
  private seat(p: Leg): Paws {
    return { x: p.x + Math.sin(this.turned) * SEAT.z, y: p.y + SEAT.y, z: p.z + Math.cos(this.turned) * SEAT.z, size: SEAT.size };
  }
  private jump(to: Paws, lasts = HOP) {
    this.from = { ...this.paws };
    this.to = to;
    this.lasts = lasts;
    this.hop = this.host.calm ? 1 : 0;
    const dx = to.x - this.from.x;
    if (!this.road && Math.abs(dx) > 0.02) this.turn = Math.max(-0.85, Math.min(0.85, Math.atan2(dx, 0.5)));
    if (!this.host.calm) return;
    this.paws = { ...to };
    this.land();
  }
  private land() {
    this.landed = 0;
    if (!this.up) return;
    if (!this.road) return this.told?.(-1, true);
    this.riding = true;
    if (this.host.calm) {
      this.goal = this.leg = this.road.stops.length - 1;
      this.far = this.reach = this.road.stops[this.goal];
    }
    this.told?.(this.leg, true);
  }
  /** the car on its way: from one stop to the next by itself, or to the one that was asked for */
  private ride(road: Road, dt: number) {
    const to = road.stops[this.goal];
    const left = Math.abs(to - this.far);
    const way = Math.sign(to - this.far);
    const last = this.goal === road.stops.length - 1;
    if (left > 1e-5) {
      if (this.speed === 0) this.told?.(this.leg, false);
      const top = this.alone ? FAST : Math.max(FAST, left / 1.1);
      this.speed = Math.min(top, this.speed + dt * 1.5, Math.sqrt(2 * 1.7 * left) + 0.015);
      const by = Math.min(left, this.speed * dt);
      this.far += way * by;
      this.rolled += by;
      this.reach = Math.max(this.reach, this.far);
      if (left - by <= 1e-5) {
        this.far = to;
        this.speed = 0;
        this.leg = this.goal;
        this.rest = 0;
        this.told?.(this.leg, true);
      }
    } else {
      this.rest += dt;
      if (this.alone && !last && this.rest > 0.7) this.goal++;
    }
    const [a, b] = [along(road, this.far - AHEAD), along(road, this.far + AHEAD)];
    const dir = way || this.facing;
    this.facing = dir;
    let turn = Math.atan2((b.x - a.x) * dir, (b.z - a.z) * dir);
    // the trip is over: a pull on the handbrake, and she looks at you
    const parked = last && left <= 1e-5;
    if (parked) turn = turn < 0 ? -0.75 : 0.75;
    const d = Math.atan2(Math.sin(turn - this.turned), Math.cos(turn - this.turned));
    this.turned += this.host.calm ? d : d * (1 - Math.exp(-(parked ? 6 : 11) * dt));
    this.tilt = parked ? 0 : (-Math.atan2(b.y - a.y, AHEAD * 2) * dir + this.tilt * 3) / 4;
  }
  private wake() {
    this.live = true;
    this.host.redraw();
  }

  frame(_now: number, dt: number) {
    if (!this.mesh.visible) return false;
    const { calm } = this.host;
    const { road } = this;
    this.t += dt;
    this.u.uGo.value = this.t;
    if (!calm) this.u.uTick.value += dt;
    if (this.hop < 1) {
      this.hop = Math.min(1, this.hop + dt / this.lasts);
      const k = this.hop;
      const s = smooth(k);
      const [a, b] = [this.from, this.to];
      const far = Math.hypot(b.x - a.x, b.z - a.z);
      this.paws = { x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s, y: a.y + (b.y - a.y) * s + (0.16 + far * 0.35 + (this.lasts > 0.9 ? 0.3 : 0)) * 4 * k * (1 - k), size: a.size + (b.size - a.size) * s };
      if (k === 1) this.land();
    }
    if (road && this.riding) this.ride(road, dt);
    else if (!road) {
      if (this.hop >= 1 && this.landed > 0.8) this.turn = Math.max(-0.35, Math.min(0.35, (0.2 - this.paws.x) * 0.3));
      this.turned += (this.turn - this.turned) * (calm ? 1 : 1 - Math.exp(-8 * dt));
    }
    this.u.uWay.value = this.reach;
    this.landed += dt;
    // the car waits for her at the first stop, and drives off the page with the country
    const out = +(!!road && (calm || this.t > 0.4));
    this.parked = calm ? out : this.parked + Math.sign(out - this.parked) * Math.min(Math.abs(out - this.parked), dt / 0.3);
    const bump = 0.16 * Math.exp(-this.landed * 13) * Math.cos(this.landed * 22);
    if (road) {
      const p = along(road, this.far);
      const [x, y, z] = [p.x, p.y - (this.riding ? bump * 0.06 : 0), p.z];
      this.spot = { x, y, z };
      if (this.riding) this.paws = this.seat(this.spot);
    }
    const pop = this.parked * (1 + 0.35 * Math.sin(this.parked * Math.PI));
    this.car.place(this.spot.x, this.spot.y, this.spot.z, this.turned, this.tilt, pop, this.rolled * this.facing, this.riding && !calm ? this.t : 0);
    const squash = this.hop < 1 ? 1 + 0.09 * Math.sin(this.hop * Math.PI) : 1 - bump;
    if (this.up || this.dog.perch === this.mine) this.dog.perch = this.mine = { ...this.paws, turn: this.turned, squash };
    this.host.gl.shadowMap.needsUpdate = true;
    if (!this.up && this.t > WAVE + ONE + 0.1 && this.hop >= 1) {
      // flat again: the real rug takes over
      this.mesh.visible = false;
      this.car.group.visible = false;
      if (this.dog.perch === this.mine) this.dog.perch = null;
      this.live = true;
    }
    // the sea never lies still; a visitor who wants less movement has it frozen
    const moves = !calm || this.live;
    this.live = false;
    return moves;
  }

  dispose() {
    this.car.dispose();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

/** a land's heights and paint on the rug's own pixels */
function raise(d: ReliefData, stops: Stop[]) {
  const { W, H, b } = d;
  const raw = Uint8Array.from(atob(d.d), (c) => c.charCodeAt(0));
  const margin = 5;
  const k = Math.max(W / (RUG.px - margin * 2), H / (RUG.py - margin * 2));
  const [ox, oy] = [(RUG.px - W / k) / 2, (RUG.py - H / k) / 2];
  const count = RUG.px * RUG.py;
  const field: Field = { high: new Float32Array(count), paint: new Float32Array(count * 3), way: new Float32Array(count * 2).fill(9) };
  const lands = new Uint8Array(count);
  const steep = 0.07 + Math.min(0.2, (d.max / 4000) * 0.2);
  // each pixel of the rug is the middle value of the ground it covers
  for (let j = 0; j < RUG.py; j++)
    for (let i = 0; i < RUG.px; i++) {
      const [x0, x1, y0, y1] = [(i - ox) * k, (i + 1 - ox) * k, (j - oy) * k, (j + 1 - oy) * k];
      let [n, land, sum] = [0, 0, 0];
      for (let y = Math.floor(y0); y < Math.max(y1, Math.floor(y0) + 1); y++)
        for (let x = Math.floor(x0); x < Math.max(x1, Math.floor(x0) + 1); x++) {
          n++;
          const v = x < 0 || y < 0 || x >= W || y >= H ? 0 : raw[y * W + x];
          if (!v) continue;
          land++;
          sum += ((v - 1) / 254) ** 2;
        }
      const at = j * RUG.px + i;
      if (!n || land / n < 0.42) continue;
      lands[at] = 1;
      field.high[at] = PX * 0.8 + Math.round((sum / land) * (steep / (PX / 2))) * (PX / 2);
    }
  const c = new Color();
  const h = (i: number, j: number) => (i < 0 || j < 0 || i >= RUG.px || j >= RUG.py ? 0 : field.high[j * RUG.px + i]);
  for (let j = 0; j < RUG.py; j++)
    for (let i = 0; i < RUG.px; i++) {
      const at = j * RUG.px + i;
      const speck = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1;
      if (lands[at]) {
        const up = Math.max(0, field.high[at] - PX * 0.8) / steep;
        const t = Math.min(LAND.length - 1, Math.floor(up ** 0.6 * (LAND.length - 1) * Math.min(1, 0.5 + d.max / 3000) + speck * 0.8));
        // the slopes that look at the window are lighter
        const slope = Math.max(-0.2, Math.min(0.2, (h(i, j) - h(i - 1, j - 1)) * 5));
        c.copy(LAND[t]).multiplyScalar(0.95 + slope + speck * 0.05);
      } else {
        let near = 9;
        for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (i + x >= 0 && i + x < RUG.px && j + y >= 0 && j + y < RUG.py && lands[(j + y) * RUG.px + i + x]) near = Math.min(near, Math.hypot(x, y));
        c.copy(SEA[near < 1.5 ? 2 : near < 3.2 ? 1 : 0]).multiplyScalar(0.97 + speck * 0.05);
      }
      c.toArray(field.paint, at * 3);
    }
  const cell = (lat: number, lon: number) => {
    const x = ((lon - b[0]) / (b[1] - b[0])) * W;
    const y = ((b[3] - lat) / (b[3] - b[2])) * H;
    return [Math.max(0, Math.min(RUG.px - 1, Math.floor(ox + x / k))), Math.max(0, Math.min(RUG.py - 1, Math.floor(oy + y / k)))] as const;
  };
  const spot = (lat: number, lon: number): Leg => {
    const [i, j] = cell(lat, lon);
    return { x: RUG.x + (i + 0.5 - RUG.px / 2) * PX, z: RUG.z + (j + 0.5 - RUG.py / 2) * PX, y: TOP + field.high[j * RUG.px + i] };
  };
  if (stops.length < 2) return { field, spot, road: null };
  const cells = stops.map(([, lon, lat]) => cell(lat, lon));
  const road = build(cells, stops.map(([, , , via]) => via && cell(via[1], via[0])), field.high, lands);
  // the ground gives way to it: three pixels wide, dashes down the middle
  const near = new Float32Array(count).fill(9);
  road.x.forEach((x, n) => {
    const [px, py] = [(x - RUG.x) / PX + RUG.px / 2 - 0.5, (road.z[n] - RUG.z) / PX + RUG.py / 2 - 0.5];
    for (let j = Math.max(0, Math.round(py) - 2); j <= Math.min(RUG.py - 1, Math.round(py) + 2); j++)
      for (let i = Math.max(0, Math.round(px) - 2); i <= Math.min(RUG.px - 1, Math.round(px) + 2); i++) {
        const at = j * RUG.px + i;
        const d = Math.hypot(i - px, j - py);
        // (the way back on the same road is the same road)
        if (d > 1.55 || d >= near[at] - 0.05 || (near[at] < 9 && road.far[n] - field.way[at * 2] > PX * 6)) continue;
        near[at] = d;
        field.way[at * 2] = road.far[n];
        field.way[at * 2 + 1] = d < 0.62 && Math.floor(road.far[n] / PX / 2) % 2 ? 1 : 0;
        field.high[at] = road.y[n] - TOP;
      }
  });
  // each stop a little square
  cells.forEach(([x, y], n) => {
    for (let j = Math.max(0, y - 1); j <= Math.min(RUG.py - 1, y + 1); j++)
      for (let i = Math.max(0, x - 1); i <= Math.min(RUG.px - 1, x + 1); i++) {
        const at = j * RUG.px + i;
        if (field.way[at * 2 + 1] === 2) continue;
        field.way.set([road.stops[n], 2], at * 2);
      }
  });
  return { field, spot, road };
}
