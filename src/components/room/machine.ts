import { BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, Euler, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial, Texture, Vector2, Vector3, type IUniform } from "three";
import type { Host } from "./fixture";
import { dart } from "./dart";
import { pageFor, type Page, type View } from "../apps/contact/place";
import { SHEET_L, SHEET_W } from "./sheet";
import { dress } from "./surface";

/**
 * The red typewriter. Its keys go down one by one, the sheet in it grows with
 * the letter, and when the letter leaves the sheet is pulled out, folds itself
 * into a dart and flies out of the window.
 *
 * Mail lays its form over the sheet (contact/Paper.tsx), so the sheet has to
 * land on whole CSS pixels: `page()` says where, and `shot()` is the camera
 * that puts it there.
 */

/** the model's own numbers (scripts/room/room.py, typewriter), in the carriage's units */
const R = 0.0236;
const TILT = 0.2;
const LONG = 0.27;
const ACROSS = 0.33;
const SCALE = 1.34;
const ARC = R * (TILT + 0.9);
/** the sheet in strips: round the roller, straight up, and the part that leans back */
const [COLS, ROLL, FLAT, BEND] = [20, 8, 6, 14];
/** the keys, from the row nearest you; the letters as they're printed on them */
const ROWS = ["⇧WXCVBN,;:!", "QSDFGHJKLM%", "AZERTYUIOP^", "1234567890"];
const SPACE = 43;
const KEYS: { x: number; y: number; ch: string }[] = ROWS.flatMap((row, j) => [...row].map((ch, i) => ({ x: (i - 5) * 0.0262 + (j % 2) * 0.012, y: -0.166 + j * 0.0292, ch })));
const keyFor = (ch: string) => {
  if (/\s/.test(ch)) return SPACE;
  const plain = ch.normalize("NFD")[0].toUpperCase();
  const i = KEYS.findIndex((k) => k.ch === plain);
  if (i > 0) return i;
  // what isn't on this keyboard still moves something
  return 1 + (plain.charCodeAt(0) * 7) % (KEYS.length - 1);
};

const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const c01 = (v: number) => Math.min(1, Math.max(0, v));
const span = (t: number, a: number, b: number) => smooth(c01((t - a) / (b - a)));

export type { Page };
type State = "still" | "folding" | "waiting" | "flying" | "leaving" | "opening";

/** seconds */
const FOLD = 1.05;
const FLY = 1.6;
/** by now it is out of the window, and the eye goes back to the desk */
const AWAY = 1.05;
const OPEN = 0.55;
/** the machine goes down or comes up when there's more or less to read */
const SINK = 0.26;

export class Machine {
  /** where the sheet leaves the roller, and the way it goes from there */
  private readonly root = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly out = new Vector3();

  private readonly keyMesh: { at: BufferAttribute; home: Float32Array; key: Uint8Array }[] = [];
  private readonly down = new Vector3();
  /** how far each key is down, and which are on their way */
  private readonly depth = new Float32Array(SPACE + 1);
  private readonly held = new Float32Array(SPACE + 1);
  private readonly toMachine = new Matrix4();

  private paper: { at: BufferAttribute; uv: BufferAttribute; geometry: BufferGeometry; pivot: Matrix4 } | null = null;
  private readonly size: IUniform<Vector2> = { value: new Vector2(SHEET_W, LONG * SCALE) };
  private shade: Mesh<PlaneGeometry, ShaderMaterial> | null = null;
  private veil: Mesh<PlaneGeometry, ShaderMaterial> | null = null;
  private long = LONG * SCALE;
  private guideTo = 0;
  private guideX = 0;
  private hop = 0;
  private swing = 0;

  readonly plane: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly folds = dart(SHEET_W, SHEET_L);
  private state: State = "still";
  private t = 0;
  private done: (() => void) | null = null;
  private readonly route: CatmullRomCurve3;
  private readonly hover = new Matrix4();
  /** what Mail shows, and the window it shows it in */
  private view: View = { read: false, free: null, bars: { top: 40, foot: 84 } };
  private readonly win = { W: 1, H: 1 };
  /** on its way from one height to another: where from, and how far along */
  private from = 0;
  private sunk = 1;
  /**
   * What the sheet is for just now. From writing to reading the machine
   * sinks in one short move; a keyboard that opens is there at once, and so
   * is the sheet on top of it.
   */
  stand(v: View) {
    const was = this.page(this.win.W, this.win.H).base;
    const glide = !this.h.calm && this.long > 0.01 && v.read !== this.view.read && !v.free && !this.view.free;
    this.view = v;
    this.from = was;
    this.sunk = glide ? 0 : 1;
    this.stirred = true;
  }

  constructor(private readonly h: Host) {
    const carriage = h.joint("letter")?.pivot ?? new Matrix4();
    const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)];
    this.root.set(0, 0.018 + R * sin, R * cos).applyMatrix4(carriage);
    this.right.set(1, 0, 0).transformDirection(carriage);
    this.up.set(0, cos, -sin).transformDirection(carriage);
    this.out.set(0, sin, cos).transformDirection(carriage);
    this.findKeys();
    this.findPaper();
    this.plane = this.makePlane();
    h.scene.add(this.plane);
    const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
    // up from the desk, one turn over Poupie, and out over the river; never so wide that a phone loses sight of it
    this.route = new CatmullRomCurve3([this.hoverAt(), v(1.2, 1.7, 1.35), v(0.78, 1.84, 2.05), v(0.1, 1.76, 2.15), v(-0.34, 1.66, 1.5), v(-0.42, 1.66, 0.6), v(-0.36, 1.76, -0.2), v(-0.34, 2.02, -1.8), v(-0.9, 2.5, -4.3), v(-1.7, 2.8, -6.6)], false, "centripetal");
  }

  /* ── the keys ── */
  private findKeys() {
    const j = this.h.joint("keys");
    if (!j) return;
    this.toMachine.copy(j.pivot).invert();
    this.down.set(0, -0.0068, 0).applyMatrix4(new Matrix4().extractRotation(j.pivot)).multiplyScalar(SCALE);
    const v = new Vector3();
    for (const m of this.h.part("keys")) {
      const at = m.geometry.getAttribute("position") as BufferAttribute;
      const key = new Uint8Array(at.count);
      // (a key is many corners in a row: most often it is the one before)
      let [x, y, last] = [NaN, NaN, 0];
      for (let i = 0; i < at.count; i++) {
        v.fromBufferAttribute(at, i).applyMatrix4(this.toMachine);
        if (Math.abs(v.x - x) + Math.abs(-v.z - y) > 0.0004) last = this.nearest((x = v.x), (y = -v.z));
        key[i] = last;
      }
      this.keyMesh.push({ at, home: Float32Array.from(at.array), key });
    }
  }
  private nearest(x: number, y: number) {
    if (y < -0.1825) return SPACE;
    let best = 0;
    let far = 1e9;
    for (let i = 0; i < KEYS.length; i++) {
      const [a, b] = [KEYS[i].x - x, KEYS[i].y - y];
      const d = a * a + b * b;
      if (d >= far) continue;
      best = i;
      far = d;
    }
    return best;
  }
  /** a letter is typed */
  press(ch: string) {
    if (this.h.calm) return;
    this.held[keyFor(ch)] = 0.07;
    if (ch !== ch.toLowerCase()) this.held[0] = 0.12;
    this.hop = 1;
  }
  /** what the key under a point says; the point is a ray from the eye */
  keyAt(from: Vector3, towards: Vector3): string | null {
    const o = from.clone().applyMatrix4(this.toMachine);
    const d = towards.clone().transformDirection(this.toMachine);
    // the tops of the keys lie on one slope: y = 0.0795 + 0.531 (back + 0.166)
    const slope = 0.531;
    const t = (0.0795 + slope * 0.166 - o.y - slope * o.z) / (d.y + slope * d.z);
    if (!(t > 0)) return null;
    const [x, y] = [o.x + d.x * t, -(o.z + d.z * t)];
    if (Math.abs(x) < 0.08 && y < -0.1825 && y > -0.21) return " ";
    const i = this.nearest(x, y);
    const k = KEYS[i];
    return i !== SPACE && i > 0 && Math.hypot(k.x - x, k.y - y) < 0.0135 ? k.ch.toLowerCase() : null;
  }
  private keys(dt: number) {
    let moved = false;
    for (let k = 0; k <= SPACE; k++) {
      this.held[k] = Math.max(0, this.held[k] - dt);
      const to = this.held[k] > 0 ? 1 : 0;
      const was = this.depth[k];
      if (was === to) continue;
      const v = was + (to - was) * (1 - Math.exp(-(to ? 60 : 26) * dt));
      this.depth[k] = Math.abs(to - v) < 0.01 ? to : v;
      moved = true;
    }
    if (!moved) return false;
    const { x, y, z } = this.down;
    for (const m of this.keyMesh) {
      const a = m.at.array as Float32Array;
      for (let i = 0; i < m.key.length; i++) {
        const d = this.depth[m.key[i]];
        a[i * 3] = m.home[i * 3] + x * d;
        a[i * 3 + 1] = m.home[i * 3 + 1] + y * d;
        a[i * 3 + 2] = m.home[i * 3 + 2] + z * d;
      }
      m.at.needsUpdate = true;
    }
    return true;
  }

  /* ── the carriage ── */
  /** the next letter falls here: metres from the middle of the sheet */
  aim(x: number) {
    this.guideTo = Math.max(-0.15, Math.min(0.15, x / SCALE));
    if (this.h.calm) this.guideX = this.guideTo;
  }
  /** a new line: the lever is thrown */
  feed() {
    if (!this.h.calm) this.swing = 1;
  }
  private carriage(dt: number) {
    if (Math.abs(this.guideTo - this.guideX) < 1e-5 && this.hop === 0 && this.swing === 0) return false;
    const g = this.h.joint("guide");
    const l = this.h.joint("lever");
    this.guideX += (this.guideTo - this.guideX) * (1 - Math.exp(-22 * dt));
    this.hop = Math.max(0, this.hop - dt * 9);
    g?.shift.set(this.guideX, Math.sin(this.hop * Math.PI) * 0.0035, 0);
    g?.apply();
    this.swing = Math.max(0, this.swing - dt * 3.2);
    l?.turn.setFromEuler(new Euler(0, Math.sin(this.swing * Math.PI) * 0.75, 0));
    l?.apply();
    return true;
  }

  /* ── the sheet ── */
  private findPaper() {
    const j = this.h.joint("letter");
    if (!j) return;
    const mesh = this.h.part("letter")[0];
    if (!mesh) return;
    const back = j.pivot.clone().invert();
    const v = new Vector3();
    const from = mesh.geometry;
    const old = from.getAttribute("position");
    const s = new Float32Array(old.count);
    const uv = new Float32Array(old.count * 2);
    for (let i = 0; i < old.count; i++) {
      v.fromBufferAttribute(old, i).applyMatrix4(back);
      // along the sheet: round the roller first, then straight up
      const along = (v.y - 0.018 - R * Math.sin(TILT)) * Math.cos(TILT) - (v.z - R * Math.cos(TILT)) * Math.sin(TILT);
      s[i] = along > 1e-4 ? ARC + along : ARC + R * (Math.atan2(v.y - 0.018, v.z) - TILT);
      uv[i * 2] = v.x / ACROSS + 0.5;
      uv[i * 2 + 1] = c01((s[i] - ARC) / LONG);
    }
    this.even(from, uv, s);
    // the modelled sheet is a few flat strips; this one is fine enough to bend
    const g = new BufferGeometry();
    const n = (COLS + 1) * (ROLL + FLAT + BEND + 1);
    const at = new BufferAttribute(new Float32Array(n * 3), 3);
    const skin = new BufferAttribute(new Float32Array(n * 2), 2);
    g.setAttribute("position", at);
    g.setAttribute("normal", new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("uv", skin);
    for (let a = 0; ; a++) {
      const light = from.getAttribute(`aLight${a}`);
      if (!light) break;
      const to = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / (COLS + 1));
        const u = (i % (COLS + 1)) / COLS;
        if (row >= ROLL) for (let k = 0; k < 4; k++) to[i * 4 + k] = this.glow[a * 4 + k](u, row < ROLL + FLAT ? ((row - ROLL) / FLAT) * 0.86 : 0.86 + ((row - ROLL - FLAT) / BEND) * 0.14);
        // round the roller it turns away from the lamps; what was baked there is a corner here and there, and shows as streaks
        else for (let k = 0; k < 4; k++) to[i * 4 + k] = this.glow[a * 4 + k](u, 0) * (0.62 + 0.38 * (row / ROLL));
      }
      g.setAttribute(`aLight${a}`, new BufferAttribute(to, 4));
    }
    const index: number[] = [];
    for (let y = 0; y < ROLL + FLAT + BEND; y++)
      for (let x = 0; x < COLS; x++) {
        const i = y * (COLS + 1) + x;
        index.push(i, i + 1, i + COLS + 1, i + 1, i + COLS + 2, i + COLS + 1);
      }
    g.setIndex(index);
    mesh.geometry = g;
    from.dispose();
    // it changes length: let nothing cull it by its old size
    mesh.frustumCulled = false;
    const m = mesh.material as MeshStandardMaterial;
    m.side = DoubleSide;
    dress(m, this.h.shared, this.h.file.groups.length, { mapped: false, paper: this.size });
    m.needsUpdate = true;
    this.paper = { at, uv: skin, geometry: g, pivot: j.pivot };
    this.shade = this.makeShade();
    this.veil = this.makeVeil();
    this.h.scene.add(this.veil, this.shade);
    this.long = 0;
    this.roll(LONG * SCALE);
  }
  /** the soft shadow it throws on whatever stands behind it */
  private makeShade() {
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uSheet: this.size, uDark: { value: 0.72 } },
      vertexShader: "varying vec2 vAt; uniform vec2 uSheet; void main(){ vAt = position.xy*(uSheet + .16); gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 0., 1.); }",
      fragmentShader: `varying vec2 vAt; uniform vec2 uSheet; uniform float uDark;
        float soft(vec2 p, vec2 half_, float by){ vec2 a = smoothstep(-by, by, half_ - abs(p)); return a.x*a.y; }
        void main(){ float a = soft(vAt - vec2(-.016, -.014), uSheet*.5, .045)*.8 + soft(vAt - vec2(-.003, -.003), uSheet*.5, .009)*.45; gl_FragColor = vec4(.05, .015, .02, min(a, 1.)*uDark); }`,
    });
    const mesh = new Mesh(new PlaneGeometry(1, 1), m);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
  /** the lamps behind it are turned down while someone writes: the pictures on the wall can wait */
  private makeVeil() {
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uDark: { value: 0 } },
      vertexShader: "varying vec2 vAt; void main(){ vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: "varying vec2 vAt; uniform float uDark; void main(){ float d = length((vAt - .5)*2.); gl_FragColor = vec4(.07, .025, .03, uDark*(1. - smoothstep(.35, 1., d))); }",
    });
    const mesh = new Mesh(new PlaneGeometry(3.2, 3.2), m);
    mesh.visible = false;
    mesh.position.copy(this.root).addScaledVector(this.up, 0.3).addScaledVector(this.out, -0.06);
    mesh.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(this.right, this.up, this.out));
    return mesh;
  }
  private quiet = 0;
  /** someone is at the machine, or has left */
  hush(on: boolean) {
    this.quiet = on ? 1 : 0;
    this.stirred = true;
  }
  private hushing(dt: number) {
    const u = this.veil?.material.uniforms.uDark;
    if (!u || !this.veil) return false;
    // only where the wall is all there is around it
    const to = (this.state === "flying" ? 0 : this.quiet) * 0.2;
    if (u.value === to) return false;
    const v = u.value + (to - u.value) * (1 - Math.exp(-5 * dt));
    u.value = this.h.calm || Math.abs(to - v) < 0.004 ? to : v;
    this.veil.visible = u.value > 0;
    return true;
  }
  /**
   * The light on the sheet was baked at its corners, a little uneven from one
   * to the next, and paper shows it. This keeps where it comes from and drops
   * the blotches: for each lamp, one slope across the sheet and one up it.
   */
  private even(g: BufferGeometry, uv: Float32Array, s: Float32Array) {
    const flat = [...s.keys()].filter((i) => s[i] > ARC + 0.012);
    const n = flat.length;
    if (!n) return;
    const mean = (f: (i: number) => number) => flat.reduce((sum, i) => sum + f(i), 0) / n;
    const [mu, mv] = [mean((i) => uv[i * 2]), mean((i) => uv[i * 2 + 1])];
    const vu = mean((i) => (uv[i * 2] - mu) ** 2) || 1;
    const vv = mean((i) => (uv[i * 2 + 1] - mv) ** 2) || 1;
    this.glow = [];
    for (let a = 0; ; a++) {
      const at = g.getAttribute(`aLight${a}`);
      if (!at) break;
      for (let k = 0; k < 4; k++) {
        const c = mean((i) => at.getComponent(i, k));
        const cu = mean((i) => (uv[i * 2] - mu) * at.getComponent(i, k)) / vu;
        const cv = mean((i) => (uv[i * 2 + 1] - mv) * at.getComponent(i, k)) / vv;
        const light = (u: number, v: number) => c01(c + cu * (u - mu) + cv * (v - mv));
        this.glow.push(light);
        for (let i = 0; i < s.length; i++) if (s[i] > ARC - 0.004) at.setComponent(i, k, light(uv[i * 2], uv[i * 2 + 1]));
      }
      at.needsUpdate = true;
    }
  }
  private glow: ((u: number, v: number) => number)[] = [];
  /** metres of sheet standing over the roller; what's printed on the rest of it is still behind (`onPaper` says how long it is) */
  roll(long: number) {
    for (const m of this.h.part("letter")) {
      const map = (m.material as MeshStandardMaterial).map;
      if (!map) continue;
      const whole = (map.userData.long as number | undefined) ?? long;
      const out = whole > 0 ? Math.max(0.0001, long / whole) : 1;
      map.repeat.setY(out);
      map.offset.setY(1 - out);
    }
    if (Math.abs(long - this.long) < 1e-5) return false;
    this.stirred = true;
    this.long = long;
    const p = this.paper;
    if (!p) return true;
    const L = Math.max(0.0001, long / SCALE);
    // the last few centimetres lean back, one corner more than the other: it came out of a pad
    const bend = Math.min(0.042, L * 0.5);
    const [sin, cos] = [Math.sin(TILT), Math.cos(TILT)];
    const v = new Vector3();
    for (let row = 0, i = 0; row <= ROLL + FLAT + BEND; row++)
      for (let col = 0; col <= COLS; col++, i++) {
        const u = col / COLS;
        const x = (u - 0.5) * ACROSS;
        let up = 0;
        if (row < ROLL) {
          // the paper goes on round the roller, and so does what's on it
          up = -ARC * (1 - row / ROLL);
          const a = (ARC * row) / ROLL / R - 0.9;
          v.set(x, 0.018 + R * Math.sin(a), R * Math.cos(a));
        } else {
          let away = 0;
          let d = 0;
          if (row < ROLL + FLAT) d = up = ((L - bend) * (row - ROLL)) / FLAT;
          else {
            const t = (row - ROLL - FLAT) / BEND;
            const turn = 0.62 + 0.42 * (1 - u) ** 2 + 0.16 * u ** 4;
            up = L - bend + bend * t;
            d = L - bend + (bend * Math.sin(turn * t)) / turn;
            away = (bend * (1 - Math.cos(turn * t))) / turn;
          }
          // and the whole of it bows a little from side to side, more the further it is from the roller
          const bow = Math.min(1, up / 0.1);
          away += (u - 0.5) ** 2 * 0.022 * bow;
          v.set(x * (1 - 0.006 * bow * (2 * u - 1) ** 2), 0.018 + R * sin + cos * d - sin * away, R * cos - sin * d - cos * away);
        }
        // nothing in the machine: the end of the sheet goes with it
        if (long < 0.002) v.y = 0.01;
        v.applyMatrix4(p.pivot);
        p.at.setXYZ(i, v.x, v.y, v.z);
        p.uv.setXY(i, u, up / L);
      }
    p.at.needsUpdate = p.uv.needsUpdate = true;
    p.geometry.computeVertexNormals();
    this.size.value.set(SHEET_W, Math.max(0.001, long));
    if (this.shade) {
      this.shade.visible = long > 0.02;
      const mid = this.root.clone().addScaledVector(this.up, long / 2).addScaledVector(this.out, -0.03);
      this.shade.matrix.makeBasis(this.right, this.up, this.out).setPosition(mid);
      this.shade.matrixWorldNeedsUpdate = true;
    }
    return true;
  }
  /** white enough to read on, whatever the hour does to the desk */
  bright(k: number) {
    for (const m of [...this.h.part("letter"), this.plane]) (m.material as MeshStandardMaterial).color.setScalar(k);
  }
  get length() {
    return this.long;
  }
  /** as it stands when nobody is writing */
  rest() {
    this.roll(LONG * SCALE);
    this.aim(0);
  }

  /** where the sheet goes in a window this size, in CSS px */
  page(W: number, H: number): Page {
    this.win.W = W;
    this.win.H = H;
    const p = pageFor(W, H, this.view);
    if (this.sunk < 1) p.base = Math.round(this.from + (p.base - this.from) * (1 - (1 - this.sunk) ** 3));
    return p;
  }
  private lens(p: Page, H: number) {
    // a long lens on a phone: what's nearer than the sheet, the keys, hardly grows, and all of them fit across
    const fov = p.full ? 17 : 30;
    const ppm = p.w / SHEET_W;
    return { fov, ppm, far: H / ppm / (2 * Math.tan((fov * Math.PI) / 360)) };
  }
  /** the top of the sheet leans back and bows: how many px lower than flat it looks, `u` of the way across */
  edge(u: number) {
    const { W, H } = this.win;
    const p = this.page(W, H);
    const { ppm, far } = this.lens(p, H);
    const [bend, turn] = [0.042, 0.62 + 0.42 * (1 - u) ** 2 + 0.16 * u ** 4];
    const up = this.long - (bend - (bend * Math.sin(turn)) / turn) * SCALE;
    const away = ((bend * (1 - Math.cos(turn))) / turn + (u - 0.5) ** 2 * 0.022) * SCALE;
    const eye = (p.base - H / 2) / ppm;
    return (this.long - eye - ((up - eye) * far) / (far + away)) * ppm;
  }
  /** square to the sheet, at the distance where it fills its place exactly */
  shot(W: number, H: number) {
    const p = this.page(W, H);
    const { fov, ppm, far } = this.lens(p, H);
    const look = this.root
      .clone()
      .addScaledVector(this.right, (W / 2 - p.x - p.w / 2) / ppm)
      .addScaledVector(this.up, (p.base - H / 2) / ppm);
    const eye = look.clone().addScaledVector(this.out, far);
    return { eye: eye.toArray() as [number, number, number], look: look.toArray() as [number, number, number], fov };
  }

  /** a step back from the desk, to see the whole sheet fold */
  aside(W: number, H: number) {
    const tall = Math.max(1.15, (0.62 * H) / W);
    const far = tall / (2 * Math.tan((this.lens(this.page(W, H), H).fov * Math.PI) / 360)) + 0.34;
    const look = this.root.clone().addScaledVector(this.up, 0.27);
    return { eye: look.clone().addScaledVector(this.out, far).add(new Vector3(-0.1, 0.12, 0)), look };
  }
  /** someone should be standing there now */
  get wide() {
    return this.state === "folding" || this.state === "waiting" || this.state === "flying";
  }

  /* ── the paper plane ── */
  private makePlane() {
    const g = new BufferGeometry();
    const n = this.folds.count;
    g.setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("uv", new BufferAttribute(this.folds.uv, 2));
    // the light on it: what falls on the sheet in the machine
    const { uv } = this.folds;
    const lights = Math.ceil((this.h.file.groups.length * 3) / 4);
    for (let a = 0; a < lights; a++) {
      g.setAttribute(`aLight${a}`, new BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => this.glow[a * 4 + (i & 3)]?.(uv[(i >> 2) * 2], uv[(i >> 2) * 2 + 1]) ?? 0), 4));
    }
    const m = new MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: DoubleSide, map: new Texture() });
    m.name = "plane";
    dress(m, this.h.shared, this.h.file.groups.length, { mapped: false, creased: this.creased });
    const mesh = new Mesh(g, m);
    mesh.name = "plane";
    mesh.visible = false;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
  private hoverAt() {
    return this.root.clone().addScaledVector(this.up, 0.27).addScaledVector(this.out, 0.34);
  }
  /** the sheet as it lies: `mid` is the middle of the paper, its top away from the roller */
  private lie(mid: Vector3, out: Matrix4) {
    return out.makeBasis(this.right, this.up, this.out).setPosition(mid);
  }
  /**
   * The sheet comes out of the machine and folds itself. `print` is the whole
   * sheet, written on; resolves once the plane is ready to go.
   */
  fold(print: Texture) {
    this.plane.material.map?.dispose();
    this.plane.material.map = print;
    this.creased.value = 0;
    this.plane.material.needsUpdate = true;
    return this.begin("folding");
  }
  /** off it goes; resolves once it's a speck over the river */
  fly() {
    return this.begin("flying");
  }
  /** it couldn't leave: it opens again and goes back in */
  open() {
    return this.begin("opening");
  }
  private begin(s: State) {
    this.done?.();
    this.state = s;
    this.t = 0;
    return new Promise<void>((done) => {
      this.done = done;
    });
  }
  /** don't make them wait: whatever is under way is done at once */
  hurry() {
    if (this.state === "folding") this.t = Math.max(this.t, FOLD);
    else if (this.state === "opening") this.t = Math.max(this.t, OPEN);
    else if (this.state === "flying") this.t = Math.max(this.t, AWAY);
  }
  /** back to a machine with nothing going on */
  settle() {
    this.done?.();
    this.done = null;
    this.state = "still";
    this.plane.visible = false;
  }
  get busy() {
    return this.state !== "still" && this.state !== "leaving";
  }
  get airborne() {
    return this.state === "flying";
  }
  readonly planeAt = new Vector3();
  private before = LONG * SCALE;

  /** once it has been folded it shows, on the wings most of all */
  private readonly creased: IUniform<number> = { value: 0 };
  private fold01(p: number) {
    // each fold waits for the one before: the corners, the edges, in half, the wings
    this.folds.shape(this.plane.geometry, [span(p, 0.26, 0.45), span(p, 0.45, 0.62), span(p, 0.62, 0.8), span(p, 0.76, 0.96)]);
  }
  private paperPlane(now: number, dt: number) {
    if (this.state === "still") return;
    const mesh = this.plane;
    if (this.t === 0 && this.state === "folding") {
      this.before = this.long;
      this.roll(0);
      mesh.visible = true;
    }
    this.t += dt;
    const m = mesh.matrix;
    const start = this.root.clone().addScaledVector(this.up, this.before - SHEET_L / 2);
    const rest = this.hoverAt();
    const bob = new Vector3(Math.sin(now * 0.0017) * 0.012, Math.sin(now * 0.0031) * 0.016, 0);
    const at = new Matrix4();
    /** p: 0 in the machine, 1 a plane in the air over it */
    const pose = (p: number) => {
      this.fold01(p);
      const lift = span(p, 0, 0.24);
      const mid = start.clone().addScaledVector(this.up, (SHEET_L - this.before) * lift + 0.02 * lift);
      mid.lerp(rest, span(p, 0.12, 0.5)).addScaledVector(bob, span(p, 0.5, 1));
      this.lie(mid, at);
      // nose up towards the window as the wings come down
      const turn = span(p, 0.66, 1);
      const q = new Quaternion().setFromRotationMatrix(at).slerp(this.heading(0, 0), turn);
      m.compose(mid, q, new Vector3().setScalar(1 - 0.3 * span(p, 0.6, 1)));
      this.planeAt.copy(mid);
    };
    if (this.state === "folding" || this.state === "waiting") {
      const p = this.state === "waiting" ? 1 : c01(this.t / FOLD);
      this.creased.value = span(p, 0.4, 0.8);
      pose(p);
      if (p >= 1 && this.state === "folding") {
        this.state = "waiting";
        this.finish();
      }
    } else if (this.state === "opening") {
      const p = 1 - c01(this.t / OPEN);
      pose(p);
      if (p <= 0) {
        this.roll(this.before);
        mesh.visible = false;
        this.state = "still";
        this.finish();
      }
    } else {
      const t = c01(this.t / FLY);
      // a push, a glide round the room, then away
      const k = t < 0.12 ? (t * t) / 0.24 / 0.94 : (t - 0.06) / 0.94;
      this.route.getPointAt(c01(k), this.planeAt);
      this.planeAt.y += Math.sin(t * 15) * 0.012;
      const ease = smooth(c01(t / 0.16));
      const q = this.heading(c01(k), ease);
      m.compose(this.planeAt, q, new Vector3().setScalar(0.7));
      if (this.state === "flying" && this.t >= AWAY) {
        this.state = "leaving";
        this.finish();
      }
      if (t >= 1) {
        mesh.visible = false;
        this.state = "still";
        this.finish();
      }
    }
    mesh.matrixWorldNeedsUpdate = true;
  }
  private finish() {
    const d = this.done;
    this.done = null;
    d?.();
  }
  /** which way the plane points at `k` along its route; it leans into the turns */
  private heading(k: number, bank: number) {
    const to = this.route.getTangentAt(k);
    const ahead = this.route.getTangentAt(c01(k + 0.05));
    const lean = Math.max(-0.9, Math.min(0.9, (to.x * ahead.z - to.z * ahead.x) * 3.2)) * bank;
    const wing = new Vector3().crossVectors(to, new Vector3(0, 1, 0)).normalize();
    const top = new Vector3().crossVectors(wing, to);
    const m = new Matrix4().makeBasis(wing, to, top);
    return new Quaternion().setFromRotationMatrix(m).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), lean));
  }

  /** true while something in it moves */
  frame(now: number, dt: number) {
    if (this.sunk < 1) {
      const was = this.page(this.win.W, this.win.H);
      this.sunk = Math.min(1, this.sunk + dt / SINK);
      const p = this.page(this.win.W, this.win.H);
      // the sheet reaches down after the roller
      if (p.full && this.long > 0) this.roll((this.long * (p.base - p.top)) / (was.base - was.top));
      this.stirred = true;
    }
    const hushed = this.hushing(dt);
    const stirred = this.stirred || hushed || this.state !== "still";
    this.stirred = false;
    if (this.h.calm) return stirred;
    const typing = this.keys(dt);
    const sliding = this.carriage(dt);
    this.paperPlane(now, dt);
    return stirred || typing || sliding;
  }
  private stirred = false;
  dispose() {
    this.done?.();
    this.plane.geometry.dispose();
    this.plane.material.map?.dispose();
    this.plane.material.dispose();
    this.shade?.geometry.dispose();
    this.shade?.material.dispose();
    this.veil?.geometry.dispose();
    this.veil?.material.dispose();
  }
}
