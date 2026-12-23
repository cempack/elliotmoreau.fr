import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Group,
  LinearFilter,
  Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Shape,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fixture, Host } from "@/components/room/fixture";
import { dress } from "@/components/room/surface";
import { WORDS, drawSleeve, type Record } from "./sleeves";
import { LEDGE_X, SLEEVE, TV, TV_H, TV_KNOB, TV_W, sleeveAt, type Plan } from "./places";

/**
 * What Now brings into the room: the records in real sleeves, the ledge they
 * stand on when the screen is upright, the little television, and the record
 * that goes from its sleeve to the turntable. Where they stand: places.ts.
 */

/** how many sleeves there are; each takes the place of the one that has just left */
const POOL = 8;
/** before the front one, and after it */
const [BEHIND, AHEAD] = [2, 5];
type Rgb = [number, number, number];
const CREAM: Rgb = [0.8, 0.7, 0.52];
const SHELL: Rgb = [0.5, 0.115, 0.04];
const DARK: Rgb = [0.012, 0.01, 0.011];
const BRASS: Rgb = [0.72, 0.46, 0.14];
const WALL: Rgb = [0.62, 0.47, 0.37];
const CARD: Rgb = [0.74, 0.66, 0.52];

const smooth = (t: number) => t * t * (3 - 2 * t);
const c01 = (v: number) => Math.min(1, Math.max(0, v));

/** a sleeve is card, folded: this thick with its record in it */
const THICK = 0.0095;

type Sleeve = { group: Group; front: MeshStandardMaterial; title: Mesh<BufferGeometry, MeshStandardMaterial>; holds: number | null };
type Prints = { art: Texture; words: Texture | null };

export class Stand implements Fixture {
  private plan: Plan | null = null;
  private readonly root = new Group();
  private readonly sleeves: Sleeve[] = [];
  private readonly tele = new Group();
  private readonly ledge = new Group();
  private readonly shade: ShaderMaterial;
  private readonly glow: ShaderMaterial;
  private readonly teleShade: Mesh;
  /** under the records that lean on the cabinet */
  private readonly rowShade = new Mesh();
  /** the room's own way of painting small things */
  private readonly paintwork: Material;
  /** the light where the records are, as the room keeps it on corners */
  private readonly light: number[];
  private readonly made: { dispose(): void }[] = [];

  private songs: Record[] = [];
  private readonly prints = new Map<string, Prints>();
  private readonly coming = new Set<string>();
  private readonly blank: Texture;
  private goal = 0;
  private at = 0;
  /** in records a second */
  private speed = 0;
  /** a finger has hold of them */
  private held = false;
  /** the television has come out: 0 to 1 */
  private watch = 0;
  private watching = false;
  private lit = 0;
  private dirty = true;

  /** a record on its way, and the one it takes over from */
  private readonly flying: { group: Group; label: MeshStandardMaterial; back: boolean }[] = [];
  private flight = 1;

  constructor(private readonly host: Host) {
    const lp = host.part("lp0");
    this.paintwork = lp.find((m) => (m.material as Material).name === "plain")!.material as Material;
    this.light = lightOf(lp.find((m) => (m.material as Material).name === "lp0")!.geometry);
    this.shade = this.keep(shadow());
    this.glow = this.keep(halo());
    this.blank = this.keep(plainCard());

    const body = this.keep(this.painted([[new RoundedBoxGeometry(SLEEVE, SLEEVE, THICK, 2, 0.0022).translate(0, SLEEVE / 2, 0), CARD, 0.8]]));
    const face = this.keep(this.lit_(bowed()));
    const disc = this.keep(this.painted([[new CylinderGeometry(0.15, 0.15, 0.0016, 56).rotateX(Math.PI / 2).translate(0.006, SLEEVE / 2 + 0.016, 0), [0.016, 0.014, 0.015], 0.24]]));
    const title = this.keep(this.lit_(bowed(WORDS)));
    const under = this.keep(new PlaneGeometry(1, 1));
    for (let k = 0; k < POOL; k++) {
      const front = this.keep(dress(new MeshStandardMaterial({ map: this.blank, roughness: 0.5, metalness: 0 }), host.shared, host.file.groups.length, { mapped: false, print: true }) as MeshStandardMaterial);
      const group = new Group();
      const back = new Mesh(under, this.shade);
      // the light comes from above and from the left
      back.scale.set(SLEEVE + 0.1, SLEEVE + 0.07, 1);
      back.position.set(0.022, SLEEVE / 2 - 0.018, -THICK / 2 - 0.0008);
      back.renderOrder = 1;
      const ink = this.keep(dress(new MeshStandardMaterial({ map: this.blank, roughness: 0.5, metalness: 0, transparent: true, depthWrite: false }), host.shared, host.file.groups.length, { mapped: false, print: true }) as MeshStandardMaterial);
      const words = new Mesh<BufferGeometry, MeshStandardMaterial>(title, ink);
      words.renderOrder = 2;
      group.add(new Mesh(body, this.paintwork), new Mesh(disc, this.paintwork), new Mesh(face, front), back, words);
      this.sleeves.push({ group, front, title: words, holds: null });
      this.root.add(group);
    }

    this.tele.add(...this.television());
    this.teleShade = new Mesh(under, this.shade);
    this.teleShade.renderOrder = 1;
    this.root.add(this.tele, this.teleShade);
    this.rowShade.geometry = under;
    this.rowShade.material = this.shade;
    this.rowShade.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    this.rowShade.renderOrder = 1;
    this.root.add(this.rowShade);

    // an oak ledge, and the wall behind it: from this close a picture hanging there would only be a corner of it
    const oak = (host.part("room").find((m) => (m.material as Material).name === "walnut" && !m.geometry.hasAttribute("uv1"))?.material as Material) ?? this.paintwork;
    const deep = LEDGE_X + 2.998;
    const plank = this.keep(this.lit_(planed(new RoundedBoxGeometry(deep, 0.022, 1.6, 2, 0.003)), 1.25));
    const p = new Mesh(plank, oak);
    p.position.set(LEDGE_X - deep / 2, -0.011, 1.76);
    const wall = new Mesh(this.keep(this.painted([[new PlaneGeometry(1.6, 1.3).rotateY(Math.PI / 2).translate(-2.94, 0.65, 1.76), WALL, 0.95]])), this.paintwork);
    const cast = new Mesh(under, this.shade);
    cast.rotation.y = Math.PI / 2;
    cast.scale.set(1.9, 0.24, 1);
    cast.position.set(-2.994, -0.075, 1.752);
    this.ledge.add(p, wall, cast);
    this.root.add(this.ledge);

    const flat = this.keep(this.painted([[new CylinderGeometry(0.171, 0.171, 0.003, 64), [0.016, 0.014, 0.015], 0.24]]));
    const label = this.keep(this.lit_(new CircleGeometry(0.056, 32).rotateX(-Math.PI / 2).translate(0, 0.002, 0), 1.2));
    for (const back of [false, true]) {
      const m = this.keep(dress(new MeshStandardMaterial({ map: this.blank, roughness: 0.5 }), host.shared, host.file.groups.length, { mapped: false, print: true }) as MeshStandardMaterial);
      const group = new Group();
      group.add(new Mesh(flat, this.paintwork), new Mesh(label, m));
      group.visible = false;
      this.flying.push({ group, label: m, back });
      this.root.add(group);
    }
    this.root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh || m.material === this.shade || m.material === this.glow || (m.material as Material).transparent) return;
      m.castShadow = m.receiveShadow = true;
    });
    this.root.visible = false;
    host.scene.add(this.root);
  }

  private keep<T extends { dispose(): void }>(x: T) {
    this.made.push(x);
    return x;
  }

  /* ── making things ── */

  /** gives a shape the light of the place, a little more on top and less underneath */
  private lit_<G extends BufferGeometry>(g: G, much = 1): G {
    const n = g.getAttribute("position").count;
    const normal = g.getAttribute("normal");
    const wide = Math.ceil(this.light.length / 4);
    for (let a = 0; a < wide; a++) {
      const q = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const k = Math.sqrt(much * (0.92 + 0.45 * normal.getY(i)) * (1 - 0.4 * Math.max(0, -normal.getY(i))));
        for (let c = 0; c < 4; c++) q[i * 4 + c] = (this.light[a * 4 + c] ?? 0) * k;
      }
      g.setAttribute(`aLight${a}`, new BufferAttribute(q, 4));
    }
    return g;
  }
  /** several shapes in one, each its own colour and shine */
  private painted(list: [BufferGeometry, Rgb, number, number?][]) {
    const all = list.map(([g0, rgb, rough, metal = 0]) => {
      const g = g0.index ? g0.toNonIndexed() : g0;
      g.deleteAttribute("uv");
      const n = g.getAttribute("position").count;
      const c = new Float32Array(n * 4);
      const s = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        c.set(rgb.map(Math.sqrt), i * 4);
        s.set([rough, metal], i * 4);
      }
      g.setAttribute("aColor", new BufferAttribute(c, 4));
      g.setAttribute("aSurface", new BufferAttribute(s, 4));
      return g;
    });
    return this.lit_(mergeGeometries(all));
  }

  /**
   * A portable set from the seventies: an orange shell, a cream front with its picture on the
   * left, a brass knob and a loudspeaker on the right, rabbit ears. In
   * units of the picture's height, its foot at the origin, facing +z. The
   * front has a true hole: that is where the page puts YouTube's player.
   */
  private television() {
    const [x0, x1] = [-TV_W / 2, TV_W / 2];
    const hole = { l: x0 + TV.left, r: x0 + TV.left + TV.w, b: TV.bottom, t: TV.bottom + 1 };
    const rim = rounded(x0, 0, x1, TV_H, 0.1);
    rim.holes.push(rounded(x0 + 0.022, 0.022, x1 - 0.022, TV_H - 0.022, 0.08));
    const front = rounded(x0 + 0.018, 0.018, x1 - 0.018, TV_H - 0.018, 0.08);
    // (the dark surround covers its edge)
    front.holes.push(rect(hole.l - 0.02, hole.b - 0.02, hole.r + 0.02, hole.t + 0.02));
    const bezel = rounded(x0 + 0.036, 0.045, hole.r + 0.036, TV_H - 0.036, 0.05);
    bezel.holes.push(rect(hole.l, hole.b, hole.r, hole.t));
    const col = (hole.r + 0.03 + x1) / 2 + 0.002;
    const parts: [BufferGeometry, Rgb, number, number?][] = [
      [new ExtrudeGeometry(rim, { depth: 0.14, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -0.12), SHELL, 0.34],
      [new ExtrudeGeometry(front, { depth: 0.1, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -0.112), CREAM, 0.42],
      [new RoundedBoxGeometry(TV_W - 0.03, TV_H - 0.03, TV.deep - 0.1, 3, 0.09).translate(0, TV_H / 2, -0.1 - (TV.deep - 0.1) / 2), SHELL, 0.4],
      [new ExtrudeGeometry(bezel, { depth: 0.012, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -0.004), DARK, 0.35],
      // the tube itself, dark until someone listens
      [new BoxGeometry(TV.w + 0.03, 1.03, 0.012).translate((hole.l + hole.r) / 2, (hole.b + hole.t) / 2, -0.03), [0.02, 0.026, 0.026], 0.1],
    ];
    parts.push([new CylinderGeometry(0.068, 0.076, 0.05, 28).rotateX(Math.PI / 2).translate(col, TV_KNOB, 0.03), BRASS, 0.3, 0.9]);
    parts.push([new BoxGeometry(0.014, 0.052, 0.01).translate(col, TV_KNOB + 0.03, 0.056), DARK, 0.5]);
    for (let i = 0; i < 12; i++) parts.push([new BoxGeometry(0.13, 0.014, 0.01).translate(col, 0.16 + i * 0.045, 0.001), DARK, 0.7]);
    for (const s of [-1, 1]) {
      const rod = new CylinderGeometry(0.007, 0.009, 0.62, 8).translate(0, 0.31, 0);
      parts.push([rod.rotateZ(-s * 0.52).translate(-0.12 + s * 0.02, TV_H - 0.01, -0.34), [0.6, 0.6, 0.58], 0.28, 1]);
      parts.push([new CylinderGeometry(0.02, 0.026, 0.05, 12).translate(s * TV_W * 0.16, -0.018, -0.14), DARK, 0.7]);
    }
    parts.push([new CylinderGeometry(0.04, 0.05, 0.04, 20).translate(-0.12, TV_H + 0.004, -0.34), DARK, 0.5]);
    const set = new Mesh(this.keep(this.painted(parts)), this.paintwork);
    const light = new Mesh(this.keep(new PlaneGeometry(TV.w + 1.1, 2.1)), this.glow);
    light.position.set((hole.l + hole.r) / 2, (hole.b + hole.t) / 2, 0.02);
    light.renderOrder = 6;
    // the glass, with the window somewhere in it
    const glass = new Mesh(this.keep(new PlaneGeometry(TV.w, 1)), this.keep(sheen()));
    glass.position.set((hole.l + hole.r) / 2, (hole.b + hole.t) / 2, -0.02);
    glass.renderOrder = 5;
    return [set, light, glass];
  }

  /* ── what the page asks ── */

  place(p: Plan) {
    this.plan = p;
    this.ledge.visible = p.ledge != null;
    if (p.ledge != null) this.ledge.position.y = p.ledge;
    this.dirty = true;
    this.host.redraw();
  }
  /** here with the page, away without it: the room's own small sleeves stand in from afar */
  here(yes: boolean) {
    this.root.visible = yes;
    for (let k = 0; k < 4; k++) for (const m of this.host.part(`lp${k}`)) m.visible = !yes;
    this.settle();
  }
  records(songs: Record[]) {
    this.songs = songs;
    for (const s of this.sleeves) s.holds = null;
    const kept = new Set(songs.map((s) => s.key));
    for (const [k, t] of this.prints)
      if (!kept.has(k)) {
        t.art.dispose();
        t.words?.dispose();
        this.prints.delete(k);
      }
    this.fetch();
    this.dirty = true;
    this.host.redraw();
  }
  /** record `n` to the front; `held`: it follows a hand, there and then; `speed`: how fast that hand let go, in records a second */
  front(n: number, held = false, speed?: number) {
    this.goal = n;
    this.held = held;
    if (speed != null) this.speed = speed;
    if (held || this.host.calm) [this.at, this.speed] = [n, 0];
    this.dirty = true;
    if (!held) this.fetch();
    this.host.redraw();
  }
  /** the television comes out, or goes away where there's no room for it to stay */
  tv(on: boolean) {
    this.watching = on;
    if (this.host.calm) this.watch = on ? 1 : 0;
    this.dirty = true;
    this.host.redraw();
  }
  /** its picture is on: some of the light falls on what's around it */
  shine(on: boolean) {
    this.lit = on ? 1 : 0;
    this.host.redraw();
  }
  /** the television is where the page's own player goes, with nothing in front of it */
  get clear() {
    return this.watch > 0.72 && (this.plan?.rests || this.watch === 1);
  }

  /** the front record goes on the turntable, and the one that was there goes home */
  fly(from: string | null) {
    if (this.host.calm || !this.plan) return;
    const next = this.prints.get(this.songs[this.goal]?.key ?? "");
    const last = from ? this.prints.get(from) : null;
    this.wear(this.flying[0].label, next?.art ?? this.blank);
    this.wear(this.flying[1].label, last?.art ?? this.blank);
    this.flying[1].group.userData.on = !!from;
    this.flight = 0;
    this.host.redraw();
  }
  /** a tap: it's there */
  land() {
    this.flight = 1;
    this.host.redraw();
  }

  private wear(m: MeshStandardMaterial, t: Texture) {
    if (m.map !== t) m.map = t;
  }
  private print(s: Sleeve, p: Prints | undefined) {
    this.wear(s.front, p?.art ?? this.blank);
    s.title.userData.on = !!p?.words;
    if (p?.words) this.wear(s.title.material, p.words);
  }
  /** the pictures of the sleeves in sight, one after the other */
  private fetch() {
    const px = this.host.small ? 384 : 512;
    const order = [0, 1, 2, 3, -1, 4, 5, -2].map((d) => this.songs[this.goal + d]).filter(Boolean);
    void (async () => {
      for (const s of order) {
        if (this.prints.has(s.key) || this.coming.has(s.key)) continue;
        this.coming.add(s.key);
        const c = await drawSleeve(s, px).catch(() => null);
        this.coming.delete(s.key);
        if (!c || this.gone) continue;
        const made = (c: HTMLCanvasElement) => {
          const t = new CanvasTexture(c);
          t.colorSpace = SRGBColorSpace;
          t.anisotropy = this.host.small ? 4 : 8;
          t.magFilter = LinearFilter;
          this.host.gl.initTexture(t);
          return t;
        };
        const t = { art: made(c.art), words: c.words && made(c.words) };
        this.prints.set(s.key, t);
        for (const q of this.sleeves) if (q.holds != null && this.songs[q.holds]?.key === s.key) this.print(q, t);
        this.dirty = true;
        this.host.redraw();
      }
    })();
  }
  private gone = false;

  /* ── every picture ── */

  frame(_now: number, dt: number) {
    if (!this.root.visible || !this.plan) return false;
    let moved = false;
    if (this.at !== this.goal) {
      // a spring that never overshoots by itself, but carries on from the hand that let go
      const w = 11.5;
      const off = this.at - this.goal;
      const pull = this.speed + w * off;
      const e = Math.exp(-w * dt);
      const next = (off + pull * dt) * e;
      this.speed = (this.speed - pull * w * dt) * e;
      this.at = Math.abs(next) < 0.002 && Math.abs(this.speed) < 0.05 ? this.goal : this.goal + next;
      this.dirty = moved = true;
    }
    const to = this.watching ? 1 : 0;
    if (this.watch !== to) {
      const step = dt / 0.62;
      this.watch = Math.abs(to - this.watch) <= step ? to : this.watch + Math.sign(to - this.watch) * step;
      this.dirty = moved = true;
    }
    const on = this.glow.uniforms.uOn;
    if (on.value !== this.lit) {
      on.value = this.host.calm || Math.abs(this.lit - on.value) < 0.01 ? this.lit : on.value + (this.lit - on.value) * (1 - Math.exp(-5 * dt));
      moved = true;
    }
    if (this.dirty) {
      this.arrange(this.plan);
      if (this.at === this.goal && this.watch === to && !this.held) {
        this.dirty = false;
        this.settle();
      }
    }
    if (this.flight < 1 || this.flying[0].group.visible) {
      this.flight = Math.min(1, this.flight + dt / 1.25);
      this.carry(this.plan);
      moved = true;
    }
    return moved;
  }
  /** the sun's shadows are only drawn again once things have come to rest */
  private settle() {
    this.host.gl.shadowMap.needsUpdate = true;
    this.host.redraw();
  }

  private readonly m = new Matrix4();
  private arrange(p: Plan) {
    const w = smooth(this.watch);
    this.sleeves.forEach((s, k) => {
      const n = Math.ceil((this.at - BEHIND + 0.001 - k) / POOL) * POOL + k;
      const song = this.songs[n];
      if (s.holds !== n) {
        s.holds = n;
        if (song) this.print(s, this.prints.get(song.key));
      }
      const d = n - this.at;
      const q = sleeveAt(p, d, w);
      s.group.visible = !!song && q.size > 0.02 && d <= AHEAD;
      if (!s.group.visible) return;
      pose(s.group, q.at, q.turn + (p.ledge == null ? 0 : ((n * 5) % 3) * 0.008), q.lean + (((n * 5) % 3) - 1) * 0.008);
      // only the one in front says what it is
      const reads = c01(1 - Math.abs(d) * 2.6) * (p.rests && p.ledge != null ? 1 - w : 1);
      s.title.visible = !!s.title.userData.on && reads > 0.01;
      s.title.material.opacity = reads;
      s.group.scale.setScalar(q.size);
    });
    // as long as the row is, and gone where they stand on the ledge
    const left = Math.min(3, Math.max(0, this.songs.length - 1 - this.at));
    this.rowShade.visible = this.songs.length > 0;
    if (this.rowShade.visible) {
      const a = sleeveAt(p, 0, w).at[2] + SLEEVE / 2 + 0.05;
      const b = sleeveAt(p, left, w).at[2] - SLEEVE / 2 - 0.05;
      if (p.ledge == null) this.rowShade.position.set(-2.56, 0.6435, (a + b) / 2);
      else this.rowShade.position.set(LEDGE_X - 0.075 - 0.08 * w, p.ledge + 0.0012, (a + b) / 2);
      this.rowShade.scale.set(a - b, p.ledge == null ? 0.17 : 0.17 + 0.12 * w, 1);
    }
    const { at, pitch, size } = p.tv;
    // where it can't stay, it comes in from the side
    const away = p.rests ? 0 : (1 - w) * (p.kind === "stack" ? 0.95 : -1.1);
    this.tele.visible = this.teleShade.visible = Math.abs(away) < 0.94;
    pose(this.tele, [at[0], at[1] + 0.004, at[2] + away], 0, pitch);
    this.tele.scale.set(size, size, size * p.tv.deep);
    const s = this.teleShade;
    if (p.kind === "stack" && p.rests) {
      s.rotation.set(0, Math.PI / 2, 0);
      s.position.set(-2.936, at[1] + TV_H * size * 0.47, at[2] + away - 0.02);
      s.scale.set(TV_W * size + 0.2, TV_H * size + 0.16, 1);
    } else {
      s.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      s.position.set(at[0] - TV.deep * p.tv.deep * size * 0.45, at[1] + 0.0015, at[2] + away - 0.01);
      s.scale.set(TV_W * size + 0.1, TV.deep * size + 0.12, 1);
    }
  }

  /** out of the top of its sleeve, over in an arc, down on the platter; the other one goes the same way back */
  private carry(p: Plan) {
    const done = this.flight >= 1;
    for (const n of ["disc", "label"]) for (const m of this.host.part(n)) if (n === "label" || (m.material as Material).name === "vinyl") m.visible = done;
    const q = sleeveAt(p, 0, smooth(this.watch));
    const start = new Vector3(...q.at).add(new Vector3(-0.01, SLEEVE / 2, 0));
    const table = new Vector3(-2.72, 0.913 + 0.15 * (p.tall - 1), 1.822);
    const stood = new Quaternion().setFromEuler(new Euler(0, 0, -Math.PI / 2 + q.lean));
    const flat = new Quaternion();
    for (const f of this.flying) {
      const t = f.back ? 1 - c01(this.flight / 0.72) : c01((this.flight - 0.2) / 0.8);
      f.group.visible = !done && t > 0.001 && (!f.back || (f.group.userData.on && t < 0.999));
      if (!f.group.visible) continue;
      const out = smooth(c01(t / 0.34));
      const over = smooth(c01((t - 0.24) / 0.5));
      const down = smooth(c01((t - 0.68) / 0.32));
      const high = Math.max(start.y + 0.3, table.y + 0.26);
      const at = start.clone();
      at.y += (high - start.y) * out;
      at.lerp(new Vector3(table.x + 0.05 * Math.sin(over * Math.PI), high, table.z), over);
      at.x += Math.sin(over * Math.PI) * 0.12;
      at.y += (table.y - high) * down;
      at.x += (table.x - at.x) * down;
      f.group.position.copy(at);
      f.group.quaternion.slerpQuaternions(stood, flat, over);
      f.group.scale.setScalar(0.88 + 0.12 * over);
    }
    if (done) this.settle();
  }

  dispose() {
    this.gone = true;
    this.root.removeFromParent();
    this.made.forEach((x) => x.dispose());
    this.prints.forEach((t) => {
      t.art.dispose();
      t.words?.dispose();
    });
  }
}

/** stands something up facing the room: turned about the upright, leaning back towards the wall */
function pose(g: Group, at: readonly number[], turn: number, lean: number) {
  g.position.set(at[0], at[1], at[2]);
  g.quaternion.setFromEuler(new Euler(-lean, Math.PI / 2 + turn, 0, "YXZ"));
}

function lightOf(g: BufferGeometry) {
  const out: number[] = [];
  for (let k = 0, l; (l = g.getAttribute(`aLight${k}`)); k++) for (let c = 0; c < 4; c++) out.push(l.getComponent(0, c));
  return out;
}
/** card holding a record is never flat: it swells a little in the middle */
function bowed(share = 1) {
  const g = new PlaneGeometry(SLEEVE - 0.0012, (SLEEVE - 0.0012) * share, 12, 12).translate(0, SLEEVE * (1 - share / 2) - (share < 1 ? 0.0006 : 0), 0);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [(p.getX(i) / SLEEVE) * 2, (p.getY(i) / SLEEVE) * 2 - 1];
    p.setZ(i, THICK / 2 + (share < 1 ? 0.0005 : 0.0002) + 0.0022 * (1 - u * u) * (1 - v * v));
  }
  g.computeVertexNormals();
  return g;
}
/** the grain runs along a plank */
function planed(g: BufferGeometry) {
  const p = g.getAttribute("position");
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv.set([p.getZ(i) * 1.6, (p.getX(i) + p.getY(i)) * 1.6], i * 2);
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  return g;
}
function rounded(x0: number, y0: number, x1: number, y1: number, r: number) {
  const s = new Shape();
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0).quadraticCurveTo(x1, y0, x1, y0 + r);
  s.lineTo(x1, y1 - r).quadraticCurveTo(x1, y1, x1 - r, y1);
  s.lineTo(x0 + r, y1).quadraticCurveTo(x0, y1, x0, y1 - r);
  s.lineTo(x0, y0 + r).quadraticCurveTo(x0, y0, x0 + r, y0);
  return s;
}
function rect(x0: number, y0: number, x1: number, y1: number) {
  const s = new Shape();
  s.moveTo(x0, y0);
  s.lineTo(x0, y1);
  s.lineTo(x1, y1);
  s.lineTo(x1, y0);
  return s.closePath();
}
/** the soft shadow something leaves on what's right behind or under it */
const shadow = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec2 vUv; void main(){ vec2 q = min(vUv, 1. - vUv)*2.; float a = smoothstep(0., .34, q.x)*smoothstep(0., .34, q.y); gl_FragColor = vec4(.05, .03, .014, .74*a*a); }",
  });
const halo = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uOn: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec2 vUv; uniform float uOn; void main(){ float d = length((vUv - .5)*2.); float a = pow(max(1. - d, 0.), 1.6); gl_FragColor = vec4(vec3(.55, .72, .8)*a*.05*uOn, 1.); }",
  });
const sheen = () =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec2 vUv; void main(){ vec2 p = vUv - .5; float d = length(p*vec2(1.1, 1.2));
      float a = smoothstep(.02, .5, p.y*.9 - p.x*.45)*(1. - smoothstep(.42, .66, d))*.5 + .22*(1. - smoothstep(.1, .75, d)); gl_FragColor = vec4(vec3(.8, .92, 1.)*a*.055, 1.); }`,
  });
function plainCard() {
  const c = document.createElement("canvas");
  c.width = c.height = 4;
  const g = c.getContext("2d")!;
  g.fillStyle = "#cbb48c";
  g.fillRect(0, 0, 4, 4);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
