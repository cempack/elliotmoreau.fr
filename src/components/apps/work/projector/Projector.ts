import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
  Euler,
} from "three";
import { c01, smooth } from "@/components/room/ease";
import type { Fixture, Host } from "@/components/room/fixture";
import type { Perch, Stand } from "@/components/room/gait";
import { HOME, TOP } from "@/components/room/rug";
import { brew, FULL } from "@/lib/crystal";
import { CLOTH, fitted, LENS, PANEL, rows, staging, TRAY, WIDE } from "./layout";
import { loadProjector } from "./model";
import { beamFragment, beamVertex, clothFragment, dustFragment, dustVertex, flatVertex, poolFragment, slideFragment, slideVertex } from "./shaders";
import { Crystals } from "./crystals";
import { open, prepare, shapeOf, type Film } from "./film";
import { cast, PER_ROW, Sheet, type Cast, type Slide } from "./slides";

type Theatre = { perch: Perch | null; readonly stands: Stand; readonly moving: boolean; readonly unseen: boolean; dim(c: Color | null): void; gather(stage: "canvas"): () => void };

/** seconds: the canvas coming down, a slide on its way to the machine, the lens finding its focus */
const DOWN = 0.75;
const FLIGHT = 0.42;
const FOCUS = 0.55;
/** one slide pushing the other off the canvas */
const PUSH = 0.44;
/** and crystals filling theirs */
const GROWTH = 2.4;
const SLOT = (Math.PI * 2) / 44;
const HOP = 0.62;

/** seconds: a slide on its own before its film, and the one turning into the other */
const LOOK = 0.12;
const TAKEOVER = 0.5;
/** the visitor's browser is counting every megabyte */
const saving = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

type Laid = { slide: Slide; x: number; z: number; /** 0 to 1: pointed at; out of its place, in the machine */ near: number; out: number; /** its picture is there, and how far it has lit up */ here: boolean; lit: number };

/**
 * The slide projector: the room goes dark, a canvas comes down in front of
 * the window, and the chosen project is thrown on it. The others lie on a
 * light table next to the machine, one slide each.
 */
export class Projector implements Fixture {
  private readonly all = new Group();
  private readonly hung = new Group();
  private readonly u = {
    uPic: { value: new Texture() as Texture },
    uLie: { value: null as Texture | null },
    /** crystals: how far they have grown and how far the polariser has turned; a picture is -1 */
    uGrow: { value: new Vector2(-1, 0) },
    /** its film: the frames, the present one's place among them, its colours in the air, and how far it has taken over */
    uFilm: { value: null as Texture | null },
    uCell: { value: new Vector4(0, 0, 1, 1) },
    /** how much of the slide there is room for, across and down, when its film has another shape */
    uHold: { value: new Vector2(1, 1) },
    uAir: { value: null as Texture | null },
    uRun: { value: 0 },
    /** the slide before, while it's pushed out: `uShift` 0 to 1, to the side `uWay` */
    uPic0: { value: new Texture() as Texture },
    uLie0: { value: null as Texture | null },
    uGrow0: { value: new Vector2(-1, 0) },
    uSize0: { value: new Vector2(2.6, 1.6) },
    uShift: { value: 1 },
    uWay: { value: 1 },
    uFilm0: { value: null as Texture | null },
    uCell0: { value: new Vector4(0, 0, 1, 1) },
    uHold0: { value: new Vector2(1, 1) },
    uAir0: { value: null as Texture | null },
    uRun0: { value: 0 },
    uOn: { value: 0 },
    /** the beam is there for whoever looks at it from behind the machine, not from inside it */
    uHaze: { value: 1 },
    uTime: { value: 0 },
    uSize: { value: new Vector2(2.6, 1.6) },
    uBlur: { value: 0 },
    uRoom: { value: new Color(0.0065, 0.0075, 0.017) },
    uCloth: { value: new Vector2(CLOTH.w, CLOTH.h) },
    uDog: { value: null as Texture | null },
    uWalk: { value: new Vector3(0, 0, 0) },
    uEye: { value: new Vector3() },
    uDeep: { value: 3 },
    uPx: { value: 9 },
    /** the machine and the light table: they come up out of the dark */
    uUp: { value: 0 },
  };
  private readonly beam: Mesh;
  private readonly dust: Points;
  /** the machine, the light table and what they stand on */
  private readonly table = new Group();
  private readonly tray = new Group();
  private readonly lit: MeshBasicMaterial[] = [];
  private readonly panel: MeshBasicMaterial;
  private slides: InstancedMesh | null = null;
  private sheet: Sheet | null = null;
  private laid: Laid[] = [];
  private side = 0.1;
  private readonly casts = new Map<string, Promise<Cast>>();
  private readonly order: string[] = [];
  private up = false;
  private t = 0;
  private lamp = 0;
  private chosen = -1;
  private near = -1;
  /** the picture that goes on next, as soon as there is room for it */
  private ready: { name: string; cast: Cast; way: number } | null = null;
  private shift = 1;
  /** how large the slide is that is on its way in */
  private readonly size = new Vector2(2.6, 1.6);
  /** and how large it's meant to be: a film can turn out to have another shape */
  private readonly want = new Vector2(2.6, 1.6);
  /** seconds the canvas has held still with this slide on it */
  private rest = 0;
  private readonly crystals: Crystals;
  private showing = "";
  /** ends the wait for the chosen picture */
  private late = () => {};
  private focus = 1;
  /** the size of the picture on the canvas, before its film */
  private readonly own = new Vector2(2.6, 1.6);
  private film: Film | null = null;
  /** the one before, while its light goes out */
  private past: Film | null = null;
  /** ends the wait for a film; null when none was asked for since the slide was chosen */
  private asked: AbortController | null = null;
  private stopping = false;
  /** how far the film has taken over from the slide, and how long that one has been looked at, in seconds */
  private run = 0;
  private held = 0;
  /** seconds since the crystals on the canvas began to grow, or -1 */
  private grown = -1;
  private step = 0;
  private walk = -1;
  private readonly mean = new Color(0.2, 0.2, 0.3);
  private live = true;
  private hop = 1;
  private readonly from = new Vector3(HOME.x, HOME.y, HOME.z);
  private readonly to = this.from.clone();
  private readonly paws = this.from.clone();
  private turned = -0.2;
  private mine: Perch | null = null;

  constructor(
    private readonly host: Host,
    private readonly room: Theatre
  ) {
    const { u } = this;
    this.all.visible = false;
    host.scene.add(this.all);
    this.crystals = new Crystals(host.gl);
    brew();

    // the canvas on its two brass rods and its cords
    const cloth = new Mesh(new PlaneGeometry(CLOTH.w, CLOTH.h), new ShaderMaterial({ uniforms: u, vertexShader: flatVertex, fragmentShader: clothFragment }));
    const back = new Mesh(new PlaneGeometry(CLOTH.w, CLOTH.h), new MeshBasicMaterial({ color: 0x05060d, side: BackSide }));
    const brass = new MeshStandardMaterial({ color: 0xc99544, metalness: 1, roughness: 0.28, emissive: 0x2a1c0a, emissiveIntensity: 0.25 });
    const rod = new CylinderGeometry(0.015, 0.015, CLOTH.w + 0.16, 14).rotateZ(Math.PI / 2);
    const cord = new CylinderGeometry(0.0028, 0.0028, 2, 5);
    this.hung.add(cloth, back);
    for (const s of [1, -1]) {
      const r = new Mesh(rod, brass);
      r.position.set(0, s * (CLOTH.h / 2 + 0.008), 0.004);
      const c = new Mesh(cord, new MeshBasicMaterial({ color: 0x0a0a10 }));
      c.position.set(s * CLOTH.w * 0.42, CLOTH.h / 2 + 1, 0);
      this.hung.add(r, c);
    }
    this.hung.position.set(CLOTH.x, CLOTH.y, CLOTH.z);

    // the beam: a pyramid from the lens to the picture, in measures of its own (see `aim`); it stops just short of the canvas, or that would hide it
    const steps = host.small ? 9 : 16;
    const glow = { transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: u } as const;
    const v = new Float32Array([0, 0, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1].map((v) => v * 0.985));
    const g = new BufferGeometry().setAttribute("position", new BufferAttribute(v, 3)).setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1, 1, 3, 2, 1, 4, 3]);
    this.beam = new Mesh(g, new ShaderMaterial({ ...glow, vertexShader: beamVertex, fragmentShader: beamFragment(steps), side: BackSide }));
    this.beam.renderOrder = 8;
    const n = host.small ? 90 : 220;
    const seeds = Float32Array.from({ length: n * 3 }, () => Math.random());
    const d = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(n * 3), 3)).setAttribute("aSeed", new BufferAttribute(seeds, 3));
    this.dust = new Points(d, new ShaderMaterial({ ...glow, vertexShader: dustVertex, fragmentShader: dustFragment }));
    this.dust.renderOrder = 9;
    for (const o of [this.beam, this.dust]) {
      o.frustumCulled = false;
      o.matrixAutoUpdate = false;
    }
    const pool = new Mesh(new PlaneGeometry(4.4, 2.6).rotateX(-Math.PI / 2), new ShaderMaterial({ ...glow, vertexShader: flatVertex, fragmentShader: poolFragment }));
    pool.position.set(CLOTH.x, 0.017, CLOTH.z + 1.32);
    pool.renderOrder = 2;

    this.panel = new MeshBasicMaterial({ color: 0x000000 });
    const panel = new Mesh(new PlaneGeometry(PANEL.w, PANEL.d).rotateX(-Math.PI / 2), this.panel);
    panel.position.set(PANEL.x, PANEL.y, PANEL.z);
    this.tray.position.set(TRAY.x, 0, TRAY.z);
    this.table.add(panel, this.tray);
    // (not before its model is there: a lit panel on its own floats in the room)
    this.table.visible = false;
    this.all.add(this.hung, this.beam, this.dust, pool, this.table);

    new TextureLoader().load("/desk/poupie-run.png", (t) => {
      t.magFilter = t.minFilter = NearestFilter;
      t.generateMipmaps = false;
      u.uDog.value = t;
    });
    void loadProjector().then(({ still, tray, light }) => {
      const map = new TextureLoader().load(light, () => {
        this.table.visible = true;
        u.uUp.value = 0;
        this.wake();
      });
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 4;
      const m = new MeshBasicMaterial({ map });
      this.lit.push(m);
      tray.translate(-TRAY.x, 0, -TRAY.z);
      this.table.add(new Mesh(still, m));
      this.tray.add(new Mesh(tray, m));
      this.wake();
    });
  }

  private wake() {
    this.live = true;
    this.host.redraw();
  }

  /** one slide for every project, however many there are */
  fill(slides: Slide[]) {
    if (this.laid.length === slides.length && slides.every((s, i) => s.name === this.laid[i].slide.name && s.src === this.laid[i].slide.src && s.film?.url === this.laid[i].slide.film?.url)) return;
    this.sheet?.dispose();
    if (this.slides) {
      this.slides.removeFromParent();
      this.slides.dispose();
    }
    const { side, at } = rows(slides.length);
    this.side = side;
    this.laid = slides.map((slide, i) => ({ slide, x: at[i][0], z: at[i][1], near: 0, out: 0, here: false, lit: 0 }));
    const { laid } = this;
    this.sheet = new Sheet(slides, this.still, (came) => {
      for (const i of came) laid[i].here = true;
      this.wake();
    });
    const down = Math.max(1, Math.ceil(slides.length / PER_ROW));
    const g = new BoxGeometry(1, 0.045, 1);
    g.setAttribute("aCell", new InstancedBufferAttribute(Float32Array.from(slides.flatMap((_, i) => [(i % PER_ROW) / PER_ROW, Math.floor(i / PER_ROW) / down, 1 / PER_ROW, 1 / down])), 4));
    g.setAttribute("aGlow", new InstancedBufferAttribute(new Float32Array(slides.length).fill(1), 1));
    const m = new ShaderMaterial({ uniforms: { uSheet: { value: this.sheet.texture }, uOn: this.u.uUp }, vertexShader: slideVertex, fragmentShader: slideFragment });
    this.slides = new InstancedMesh(g, m, slides.length);
    this.slides.frustumCulled = false;
    this.table.add(this.slides);
    this.leave();
    this.chosen = -1;
    this.showing = "";
    this.wake();
  }

  /** told whether a film can be heard right now */
  heard: (on: boolean) => void = () => {};
  /**
   * The chosen project's film with its sound, from the beginning, or silent
   * again. For a visitor who asked for less movement it only runs meanwhile.
   */
  hear(on: boolean) {
    this.stopping = !on && this.host.calm;
    if (!this.film && on) void this.roll(true);
    else this.film?.hear?.(on);
    this.heard(on && (!this.film || !!this.film.hear));
    this.wake();
  }
  private async roll(aloud: boolean) {
    const src = this.laid[this.chosen]?.slide.film;
    if (!src) return;
    this.asked?.abort();
    const { signal } = (this.asked = new AbortController());
    // on its way at once, and playing as soon as nothing else moves
    const film = await open(src, signal, aloud, aloud ? undefined : this.quiet());
    if (film && src.kind === "gif") {
      // (all its frames are one large picture)
      await this.still();
      if (!signal.aborted) this.host.gl.initTexture(film.texture);
    }
    if (signal.aborted || this.film) return film?.dispose();
    this.film = film;
    if (!film) this.heard(false);
    this.wake();
  }
  /** the film goes on, silent, for as long as its slide is on the canvas */
  private leave() {
    this.asked?.abort();
    this.asked = null;
    this.stopping = false;
    if (!this.film) return;
    this.film.hear?.(false);
    this.heard(false);
    // (one that never got onto the canvas isn't missed, and the one that's still there goes on)
    if (this.on) {
      this.past?.dispose();
      this.past = this.film;
    } else this.film.dispose();
    this.film = null;
  }
  /** the chosen slide is the one on the canvas */
  private get on() {
    return this.laid[this.chosen]?.slide.name === this.showing;
  }
  private cut() {
    const { u } = this;
    if (!this.film) {
      u.uRun.value = this.run = 0;
      u.uFilm.value = u.uAir.value = null;
    }
    u.uRun0.value = 0;
    u.uFilm0.value = u.uAir0.value = null;
    this.past?.dispose();
    this.past = null;
  }

  show(on: boolean) {
    if (on === this.up) return;
    this.up = on;
    if (on) {
      // from wherever she is by now
      const { x, y, z, turn } = this.room.stands;
      this.paws.set(x, y, z);
      this.turned = turn;
    }
    // (already down, if that's how the photo in front of the room has it)
    this.t = this.host.calm || this.room.unseen ? 9 : 0;
    this.settle();
    this.leap(on ? new Vector3(this.place.x, TOP, this.place.z) : new Vector3(HOME.x, HOME.y, HOME.z));
    if (on) {
      this.all.visible = true;
      this.room.dim(this.mean);
    } else {
      this.late();
      this.leave();
      this.chosen = this.near = -1;
      this.ready = null;
      this.room.dim(null);
    }
    this.wake();
  }

  /** this one goes into the machine */
  choose(name: string) {
    const i = this.laid.findIndex((l) => l.slide.name === name);
    if (i < 0 || i === this.chosen) return;
    this.leave();
    const n = this.laid.length;
    // the shorter way round, so that the last and the first are neighbours too
    const by = (i - this.chosen + n) % n;
    const way = this.chosen < 0 || by <= n / 2 ? 1 : -1;
    this.chosen = i;
    this.ready = null;
    this.late();
    // (with a picture on the canvas already, that one stays until this one is here)
    if (!this.showing) this.late = this.room.gather("canvas");
    // the tray turns at once, whatever the picture does
    if (!this.host.calm) {
      this.step = 1;
      if (!saving()) void this.roll(false);
    }
    void this.picture(i).then((c) => {
      if (this.chosen !== i || !this.up) return;
      this.ready = { name, cast: c, way };
      this.late();
      this.wake();
    });
    this.wake();
  }
  /** once nothing here is on its way anywhere: the time for what would hold it up */
  private readonly still = async () => {
    while (this.room.moving || (this.up && (this.shift < 1 || this.t < DOWN))) await new Promise((f) => window.setTimeout(f, 60));
  };
  private readonly quiet = async () => {
    while (this.room.moving) await new Promise((f) => window.setTimeout(f, 30));
  };
  private picture(i: number) {
    const w = this.host.small ? 1080 : 1200;
    const { slide } = this.laid[i];
    const key = `${slide.name} ${slide.src ?? ""}`;
    let c = this.casts.get(key);
    if (!c) {
      c = cast(slide, w, this.crystals).then((made) => {
        // on the graphics card before it's needed there
        if (!made.lie) this.host.gl.initTexture(made.texture);
        return made;
      });
      this.casts.set(key, c);
      this.order.push(key);
      // a phone hasn't the room for all of them
      while (this.order.length > 6) {
        const old = this.order.findIndex((k) => !k.startsWith(`${this.showing} `) && k !== key);
        const [gone] = this.order.splice(old, 1);
        void this.casts.get(gone)?.then((x) => (x.texture === this.u.uPic.value || x.texture === this.u.uPic0.value ? this.over.push(x) : x.free()));
        this.casts.delete(gone);
      }
    }
    return c;
  }
  /** still on the canvas when their place was needed */
  private over: Cast[] = [];
  hover(name: string) {
    const i = this.laid.findIndex((l) => l.slide.name === name);
    if (i === this.near) return;
    this.near = i;
    this.wake();
  }
  /** Poupie walks through the beam */
  shadow() {
    if (this.walk >= 0 || this.host.calm) return;
    this.walk = 0;
    this.wake();
  }

  /** the box round a project's slide, for `room.rect` */
  box(name: string): readonly number[] | null {
    const l = this.laid.find((q) => q.slide.name === name);
    if (!l) return null;
    const s = this.side / 2;
    const { x, z } = this.table.position;
    return [x + l.x - s, PANEL.y, z + l.z - s, x + l.x + s, PANEL.y + 0.004, z + l.z + s];
  }
  /** the box round the canvas */
  readonly canvas = [CLOTH.x - CLOTH.w / 2, CLOTH.y - CLOTH.h / 2, CLOTH.z, CLOTH.x + CLOTH.w / 2, CLOTH.y + CLOTH.h / 2, CLOTH.z] as const;

  /** the table and Poupie stand where this window has room for them */
  private place: { x: number; z: number; turn: number } = WIDE.dog;
  private settle() {
    const { table, dog } = staging(this.host.camera.aspect);
    if (this.table.position.x === table[0] && this.place === dog) return;
    this.table.position.set(table[0], 0, table[1]);
    this.place = dog;
    if (this.up) this.leap(new Vector3(dog.x, TOP, dog.z));
  }
  private leap(to: Vector3) {
    this.from.copy(this.paws);
    this.to.copy(to);
    const there = this.host.calm || this.room.unseen;
    this.hop = there ? 1 : 0;
    if (there) this.paws.copy(to);
  }

  /** the pyramid's tip in the lens, its foot on the picture */
  private aim() {
    // (on the way from one slide to the next, as wide as something in between)
    this.u.uSize.value.copy(this.size);
    const { x: w, y: h } = this.shift < 1 ? this.u.uSize0.value.clone().lerp(this.size, this.u.uShift.value) : this.size;
    const tip = new Vector3(...LENS).add(this.table.position);
    const foot = new Vector3(this.hung.position.x, this.hung.position.y, CLOTH.z);
    const m = new Matrix4().makeBasis(new Vector3(w / 2, 0, 0), new Vector3(0, h / 2, 0), foot.clone().sub(tip)).setPosition(tip);
    for (const o of [this.beam, this.dust]) {
      o.matrix.copy(m);
      o.matrixWorldNeedsUpdate = true;
    }
    this.u.uDeep.value = foot.distanceTo(tip);
    this.u.uEye.value.copy(this.host.camera.position).applyMatrix4(m.clone().invert());
    this.u.uHaze.value = smooth(c01(-this.u.uEye.value.z / 0.6));
  }

  frame(now: number, dt: number) {
    if (!this.all.visible) return false;
    const { calm } = this.host;
    const { u } = this;
    this.t += dt;
    this.settle();
    u.uTime.value = calm ? 0 : (now / 1000) % 1000;
    const ease = (v: number, to: number, rate: number) => (calm || Math.abs(to - v) < 0.002 ? to : v + (to - v) * (1 - Math.exp(-rate * dt)));

    // the canvas unrolls down to its place, a little too far, and settles
    const k = calm ? 1 : c01((this.t - (this.up ? 0.12 : 0)) / DOWN);
    const down = this.up ? (k >= 1 ? 1 : 1 - Math.exp(-6 * k) * Math.cos(8 * k) * (1 - k)) : 1 - smooth(k);
    this.hung.position.y = CLOTH.y + (1 - down) * 2.4;
    this.hung.visible = down > 0.01;

    u.uUp.value = ease(u.uUp.value, +(this.up && this.table.visible), this.up ? 5 : 9);
    for (const m of this.lit) m.color.setScalar(u.uUp.value * 1.25);
    this.panel.color.setRGB(1.9, 1.68, 1.4).multiplyScalar(u.uUp.value * 0.62);

    // The first slide lights up and is brought into focus; the next ones push
    // each other off the canvas, and it never goes dark. Asked for another in
    // the middle of that, it hurries.
    if (this.shift < 1) {
      this.shift = Math.min(1, this.shift + (dt / PUSH) * (this.ready ? 2.4 : 1));
      if (this.shift === 1) {
        this.cut();
        for (const x of this.over) if (x.texture !== u.uPic.value) x.free();
        this.over = this.over.filter((x) => x.texture === u.uPic.value);
      }
    } else if (this.ready?.name === this.showing && this.ready) {
      // back to the one that's still there
      this.ready = null;
      if (this.past) {
        this.asked?.abort();
        this.film?.dispose();
        this.film = this.past;
        this.past = null;
      }
    } else if (this.ready && this.up && (calm || this.t > DOWN)) {
      const { name, cast: c, way } = this.ready;
      const first = !this.showing;
      this.ready = null;
      this.showing = name;
      this.rest = this.held = this.run = 0;
      if (first || calm) this.cut();
      else {
        u.uPic0.value = u.uPic.value;
        u.uLie0.value = u.uLie.value;
        u.uGrow0.value.copy(u.uGrow.value);
        u.uSize0.value.copy(this.size);
        // (what was playing on it goes on until it's off the canvas)
        u.uFilm0.value = u.uFilm.value;
        u.uAir0.value = u.uAir.value;
        u.uCell0.value.copy(u.uCell.value);
        u.uHold0.value.copy(u.uHold.value);
        u.uRun0.value = u.uRun.value;
        u.uRun.value = 0;
        u.uFilm.value = u.uAir.value = null;
        u.uWay.value = way;
        this.shift = 0;
      }
      u.uPic.value = c.texture;
      u.uLie.value = c.lie;
      // (pushed in, crystals have begun to grow on the way)
      this.grown = c.lie ? (first ? 0 : 0.5) : -1;
      const f = fitted(c.aspect);
      this.own.set(f.w, f.h);
      // in the shape of its film from the start, where that is known
      const film = !calm && this.laid[this.chosen]?.slide.film;
      const shape = this.film?.aspect ?? (film && shapeOf(film)) ?? 0;
      const { w, h } = fitted(shape || c.aspect);
      this.want.set(w, h);
      this.size.copy(this.want);
      // (one that's there already is what comes on)
      if (this.film && !calm) this.run = 1;
      this.focus = calm || !first ? 0 : 1;
      this.lamp = calm || !first ? 1 : 0;
      // (a white page mustn't light the room up: the words on the floor are white too)
      // (nor may a dark one leave nothing of it)
      const most = Math.max(...c.mean, 0.02);
      this.mean.setRGB(...c.mean).multiplyScalar(Math.min(0.26, Math.max(0.17, most)) / most);
      this.room.dim(this.mean);
    }
    const pushed = smooth(this.shift);
    u.uShift.value = pushed;
    // the ones next to it, once this one is there for good, so that they are there when asked for
    if (this.showing && this.shift === 1 && this.rest >= 0 && !this.room.moving && (this.rest += dt) > 0.35) {
      this.rest = -1;
      const n = this.laid.length;
      void this.picture((this.chosen + 1) % n).then(() => {
        if (this.up && this.chosen >= 0) void this.picture((this.chosen - 1 + n) % n);
      });
      if (!calm && !saving()) prepare([1, n - 1].flatMap((d) => this.laid[(this.chosen + d) % n].slide.film ?? []));
    }
    if (this.grown >= 0) this.grown += dt;
    if (this.grown < 0) u.uGrow.value.set(-1, 0);
    else if (calm) u.uGrow.value.set(9, 0.5);
    else u.uGrow.value.set(0.16 + FULL * (this.grown / GROWTH) ** 1.5, 0.3 + this.grown * 0.075);
    const dark = !this.showing || !this.up;
    this.lamp = calm ? +!dark : dark ? Math.max(0, this.lamp - dt / 0.09) : Math.min(1, this.lamp + dt / 0.13);
    u.uOn.value = this.lamp;
    if (this.focus > 0 && !dark) this.focus = Math.max(0, this.focus - dt / FOCUS);
    // past the point, and back
    const f = this.focus;
    u.uBlur.value = Math.abs(f > 0 ? 3 * f * f * Math.cos((1 - f) * 5.2) : 0);
    if (this.past) {
      this.past.step(dt);
      if (this.shift < 1) u.uCell0.value.set(...this.past.cell);
    }
    // once it has been looked at, the picture starts to move
    if (this.showing && !dark) {
      this.held += dt;
      const it = this.on ? this.film : null;
      if (it) {
        u.uFilm.value = it.texture;
        u.uAir.value = it.air;
        it.step(dt);
        if (calm) this.run = +!this.stopping;
        else if (this.stopping || (this.shift === 1 && this.focus < 0.15 && this.held > LOOK)) this.run = c01(this.run + (this.stopping ? -dt : dt) / TAKEOVER);
        u.uRun.value = smooth(this.run);
        if (this.run > 0) {
          const { w, h } = fitted(it.aspect);
          this.want.set(w, h);
        }
        if (this.stopping && !this.run) {
          it.dispose();
          this.film = null;
          this.stopping = false;
          this.want.copy(this.own);
        }
      }
      this.size.x = ease(this.size.x, this.want.x, 7);
      this.size.y = ease(this.size.y, this.want.y, 7);
      // whatever is on the canvas fills it, and loses a little at the sides rather than being stretched
      const shape = this.size.x / this.size.y;
      const by = (own: number) => (shape > own ? [1, own / shape] : [shape / own, 1]);
      u.uHold.value.set(...(by(this.own.x / this.own.y) as [number, number]));
      const film = it ?? (this.shift === 1 ? this.past : null);
      if (film) {
        const [x, y, cw, ch] = film.cell;
        const [kx, ky] = by(film.aspect);
        u.uCell.value.set(x + (cw * (1 - kx)) / 2, y + (ch * (1 - ky)) / 2, cw * kx, ch * ky);
      }
    }
    if (this.step > 0) this.step = Math.max(0, this.step - dt / 0.22);
    this.tray.rotation.y = smooth(1 - this.step) * SLOT;

    // the slides: the chosen one leaves its place for the machine
    const s = this.slides;
    if (s) {
      const glow = s.geometry.getAttribute("aGlow") as InstancedBufferAttribute;
      const [m, q, at, size] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3()];
      this.laid.forEach((l, i) => {
        const chosen = i === this.chosen;
        l.near = ease(l.near, +(i === this.near && !chosen), 16);
        l.out = calm ? +chosen : c01(l.out + ((chosen ? 1 : -1) * dt) / FLIGHT);
        const o = smooth(l.out);
        if (l.here) l.lit = calm ? 1 : c01(l.lit + dt / 0.7);
        const lie = Math.sin(i * 12.9898) * 0.05;
        at.set(l.x + (TRAY.x + 0.098 - l.x) * o, PANEL.y + 0.004 + l.near * 0.03 + 0.2 * 4 * o * (1 - o) + 0.12 * o, l.z + (TRAY.z - l.z) * o);
        q.setFromEuler(new Euler(l.near * 0.22 + o * 0.2, lie * (1 - o), -o * 1.45));
        const w = this.side * (1 + 0.16 * l.near) * (1 - o) + 0.05 * o;
        // (in the tray there is one of its kind already)
        s.setMatrixAt(i, m.compose(at, q, size.setScalar(l.out >= 1 ? 0.0001 : w)));
        glow.setX(i, (1.15 + 0.5 * l.near) * (1 - 0.55 * o) * (0.42 + 0.58 * smooth(l.lit)));
      });
      s.instanceMatrix.needsUpdate = true;
      glow.needsUpdate = true;
    }

    // Poupie's shadow on the picture, as large as she likes
    if (this.walk >= 0) {
      this.walk += dt / 3.4;
      const w = u.uSize.value.x / 2 + 0.6;
      // (she runs from right to left, so the drawing is turned round)
      u.uWalk.value.set(w - this.walk * 2 * w, Math.floor((this.walk * 3.4) / 0.085) % 4, this.walk < 1 ? -1 : 0);
      if (this.walk >= 1) this.walk = -1;
    }

    if (this.hop < 1) {
      this.hop = Math.min(1, this.hop + dt / HOP);
      this.paws.lerpVectors(this.from, this.to, smooth(this.hop));
      this.paws.y += 0.36 * 4 * this.hop * (1 - this.hop);
    }
    this.turned = ease(this.turned, this.up ? this.place.turn : -0.2, 7);
    // (let go of, she finds her own way home: room/gait.ts)
    if (this.up) this.room.perch = this.mine = { x: this.paws.x, y: this.paws.y, z: this.paws.z, turn: this.turned, squash: 1 + 0.08 * Math.sin(this.hop * Math.PI) };
    else if (this.room.perch === this.mine) this.room.perch = null;

    this.aim();
    this.beam.visible = this.dust.visible = this.lamp > 0 && down > 0.6;
    if (!this.up && k >= 1 && u.uUp.value < 0.004 && this.hop >= 1) {
      this.all.visible = false;
      this.showing = "";
      this.cut();
      this.live = true;
    }
    const moves = this.live || !!this.film || !!this.past || this.shift < 1 || (!calm && (this.up || this.all.visible));
    this.live = false;
    return moves;
  }

  dispose() {
    this.all.removeFromParent();
    this.leave();
    this.cut();
    this.sheet?.dispose();
    for (const c of this.casts.values()) void c.then((x) => x.free());
    this.crystals.dispose();
    this.all.traverse((o) => (o as Mesh).geometry?.dispose());
  }
}
