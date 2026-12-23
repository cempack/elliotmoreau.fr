import { BoxGeometry, BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial } from "three";
import type { Fixture, Host } from "@/components/room/fixture";
import type { Perch } from "@/components/room/room";
import { dress } from "@/components/room/surface";
import type { ReliefData } from "./relief/load";
import type { Stop } from "./terrain";

/**
 * The rug becomes a country: every pixel of it is a column that goes up or
 * down to that land's real height, in a wave that starts at Poupie's paws.
 * Where Elliot has travelled, Poupie does the trip again from stop to stop,
 * and the way turns red behind them.
 */

/** the rug on the floor (scripts/room/room.py), in metres, and how many pixels it was drawn with */
const RUG = { x: 0.2, z: 2.75, w: 2.55, d: 1.76, px: 104, py: 72 };
const PX = RUG.w / RUG.px;
const GROUND = 0.012;
/** how long the wave takes over the whole rug, and one column in it (s) */
const WAVE = 0.95;
const ONE = 0.5;
const HOP = 0.62;

const LAND = ["#dfe08c", "#b9d56f", "#8fc262", "#66a95c", "#4c8f58", "#6d8a52", "#a08a5a", "#a98873", "#cfc9c4", "#ffffff"].map((c) => new Color(c));
const SEA = [new Color("#3f9fd8"), new Color("#58b4e4"), new Color("#8fd3ee")];
const WAY = new Color("#ff3b2f");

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
  /** the stops of the trip, on the rug, and how far along it is */
  private legs: Leg[] = [];
  private leg = -1;
  private from: Leg = { x: RUG.x - 0.1, y: GROUND, z: RUG.z - 0.05 };
  private to = { ...this.from };
  private paws = { ...this.from };
  private hop = 1;
  private lasts = HOP;
  private rest = 0;
  private landed = 9;
  private turn = -0.3;
  private turned = -0.3;
  private told: ((leg: number) => void) | null = null;

  constructor(
    private readonly host: Host,
    private readonly dog: { perch: Perch | null }
  ) {
    const count = RUG.px * RUG.py;
    const rug = host.part("rug").find((m) => m.geometry.hasAttribute("uv1") && (m.material as MeshStandardMaterial).map);
    const pen = Object.assign(document.createElement("canvas"), { width: RUG.px, height: RUG.py }).getContext("2d", { willReadFrequently: true })!;
    const image = (rug?.material as MeshStandardMaterial | undefined)?.map?.image as CanvasImageSource | undefined;
    pen.imageSmoothingEnabled = false;
    if (image) pen.drawImage(image, 0, 0, RUG.px, RUG.py);
    const px = pen.getImageData(0, 0, RUG.px, RUG.py).data;
    const blank = (): Field => ({ high: new Float32Array(count), paint: new Float32Array(count * 3), way: new Float32Array(count).fill(9) });
    this.rug = blank();
    const c = new Color();
    for (let i = 0; i < count; i++) c.setRGB(px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255, "srgb").toArray(this.rug.paint, i * 3);
    this.now = this.next = this.rug;

    const g = new BoxGeometry(PX, 1, PX).translate(0, 0.5, 0) as BufferGeometry;
    g.deleteAttribute("uv");
    const uv1 = new Float32Array(count * 2);
    const lay = rug ? spot(rug.geometry) : () => [0.5, 0.5] as const;
    const m4 = new Matrix4();
    const m = new MeshStandardMaterial({ roughness: 0.82, metalness: 0, lightMap: host.light, lightMapIntensity: 0 });
    dress(m, host.shared, host.file.groups.length, { mapped: true });
    const inner = m.onBeforeCompile;
    m.onBeforeCompile = (s, gl) => {
      inner.call(m, s, gl);
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 aA, aB; attribute float aWay; uniform float uGo, uWay, uTick; uniform vec2 uFrom; varying vec3 vInk, vUp; varying float vH;")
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
          if (aWay < uWay && e >= .99) { vInk = vec3(${WAY.r.toFixed(3)}, ${WAY.g.toFixed(3)}, ${WAY.b.toFixed(3)}); tall += ${(PX * 0.45).toFixed(4)}; }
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
        this.mesh.setMatrixAt(n, m4.makeTranslation(x, GROUND, z));
        uv1.set(lay(x, z), n * 2);
      }
    g.setAttribute("uv1", new InstancedBufferAttribute(uv1, 2));
    this.at.a = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.at.b = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.at.w = new InstancedBufferAttribute(new Float32Array(count).fill(9), 1);
    g.setAttribute("aA", this.at.a);
    g.setAttribute("aB", this.at.b);
    g.setAttribute("aWay", this.at.w);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    host.scene.add(this.mesh);
    this.write();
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

  /** says which stop Poupie has come to; −1 when there is no trip */
  whenThere(run: ((leg: number) => void) | null) {
    this.told = run;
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
    this.u.uWay.value = 0;
    this.legs = made ? (made.legs.length ? made.legs : [made.spot(place.lat, place.lon)]) : [];
    this.leg = -1;
    this.rest = 0;
    this.up = !!d;
    this.mesh.visible = true;
    if (made) this.jump(this.legs[0], 0.95);
    else this.jump({ x: RUG.x - 0.1, y: GROUND, z: RUG.z - 0.05 }, 0.6);
    this.wake();
  }
  private jump(to: Leg, lasts = HOP) {
    this.from = { ...this.paws };
    this.to = to;
    this.lasts = lasts;
    this.hop = this.host.calm ? 1 : 0;
    if (this.host.calm) {
      this.paws = { ...to };
      this.land();
    }
    const dx = to.x - this.from.x;
    if (Math.abs(dx) > 0.02) this.turn = Math.max(-0.85, Math.min(0.85, Math.atan2(dx, 0.5)));
  }
  private land() {
    this.landed = 0;
    this.rest = 0;
    if (!this.up) return;
    this.leg = this.host.calm ? this.legs.length - 1 : this.leg + 1;
    if (this.host.calm) this.paws = { ...this.legs[this.leg] };
    this.told?.(this.legs.length > 1 ? this.leg : -1);
  }
  private wake() {
    this.live = true;
    this.host.redraw();
  }

  frame(_now: number, dt: number) {
    if (!this.mesh.visible) return false;
    const { calm } = this.host;
    this.t += dt;
    this.u.uGo.value = this.t;
    if (!calm) this.u.uTick.value += dt;
    if (this.hop < 1) {
      this.hop = Math.min(1, this.hop + dt / this.lasts);
      const k = this.hop;
      const s = k * k * (3 - 2 * k);
      const [a, b] = [this.from, this.to];
      const far = Math.hypot(b.x - a.x, b.z - a.z);
      this.paws = { x: a.x + (b.x - a.x) * s, z: a.z + (b.z - a.z) * s, y: a.y + (b.y - a.y) * s + (0.16 + far * 0.35 + (this.lasts > 0.9 ? 0.3 : 0)) * 4 * k * (1 - k) };
      if (this.legs.length > 1 && this.leg >= 0) this.u.uWay.value = this.leg + s;
      if (k === 1) this.land();
    } else if (this.up && this.leg >= 0 && this.leg < this.legs.length - 1) {
      this.rest += dt;
      if (this.rest > 0.75) this.jump(this.legs[this.leg + 1], HOP + 0.1);
    } else if (this.landed > 0.8) this.turn = Math.max(-0.35, Math.min(0.35, (0.2 - this.paws.x) * 0.3));
    if (calm && this.legs.length > 1) this.u.uWay.value = this.legs.length;
    this.landed += dt;
    this.turned += (this.turn - this.turned) * (calm ? 1 : 1 - Math.exp(-8 * dt));
    const squash = this.hop < 1 ? 1 + 0.09 * Math.sin(this.hop * Math.PI) : 1 - 0.16 * Math.exp(-this.landed * 13) * Math.cos(this.landed * 22);
    this.dog.perch = { ...this.paws, turn: this.turned, squash };
    this.host.gl.shadowMap.needsUpdate = true;
    if (!this.up && this.t > WAVE + ONE + 0.1 && this.hop >= 1) {
      // flat again: the real rug takes over
      this.mesh.visible = false;
      this.dog.perch = null;
      this.live = true;
    }
    // the sea never lies still; a visitor who wants less movement has it frozen
    const moves = !calm || this.live;
    this.live = false;
    return moves;
  }

  dispose() {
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
  const field: Field = { high: new Float32Array(count), paint: new Float32Array(count * 3), way: new Float32Array(count).fill(9) };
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
        const up = (field.high[at] - PX * 0.8) / steep;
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
    return { x: RUG.x + (i + 0.5 - RUG.px / 2) * PX, z: RUG.z + (j + 0.5 - RUG.py / 2) * PX, y: GROUND + field.high[j * RUG.px + i] };
  };
  // the way, pixel by pixel
  stops.slice(1).forEach(([, lon, lat], n) => {
    const [x0, y0] = cell(stops[n][2], stops[n][1]);
    const [x1, y1] = cell(lat, lon);
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= steps; s++) {
      const at = Math.round(y0 + ((y1 - y0) * s) / steps) * RUG.px + Math.round(x0 + ((x1 - x0) * s) / steps);
      field.way[at] = Math.min(field.way[at], n + s / steps);
    }
  });
  return { field, spot, legs: stops.map(([, lon, lat]) => spot(lat, lon)) };
}

/** where a point of the rug finds its light on the room's light picture */
function spot(g: BufferGeometry) {
  const [p, uv] = [g.getAttribute("position"), g.getAttribute("uv1")];
  const far = (f: (i: number) => number) => {
    let best = 0;
    for (let i = 1; i < p.count; i++) if (f(i) > f(best)) best = i;
    return best;
  };
  const a = far((i) => -p.getX(i) - p.getZ(i));
  const b = far((i) => p.getX(i) - p.getZ(i));
  const c = far((i) => p.getZ(i) - p.getX(i));
  const [ax, az, bx, bz, cx, cz] = [p.getX(a), p.getZ(a), p.getX(b) - p.getX(a), p.getZ(b) - p.getZ(a), p.getX(c) - p.getX(a), p.getZ(c) - p.getZ(a)];
  const d = bx * cz - cx * bz;
  return (x: number, z: number) => {
    const s = ((x - ax) * cz - cx * (z - az)) / d;
    const t = (bx * (z - az) - (x - ax) * bz) / d;
    return [uv.getX(a) + (uv.getX(b) - uv.getX(a)) * s + (uv.getX(c) - uv.getX(a)) * t, uv.getY(a) + (uv.getY(b) - uv.getY(a)) * s + (uv.getY(c) - uv.getY(a)) * t] as const;
  };
}
