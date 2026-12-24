import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Euler,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
} from "three";
import { breathe } from "@/components/room/breathe";
import type { Fixture, Host } from "@/components/room/fixture";
import { dress } from "@/components/room/surface";
import type { PlaceRow } from "@/lib/content";
import type { Locale } from "@/i18n/config";
import type { ReliefData } from "../relief/load";
import type { Stop } from "../terrain";
import { block, type Block } from "./block";
import { carve, Cube, paint, Pile, tint } from "./light";
import { CARDS, cell, ink, postcards } from "./paper";
import { Print } from "./print";
import { onSheet, SHEET, type Spot, type Stage, type View, type Zone } from "./sheet";

/**
 * The corner of the room that belongs to Atlas: the globe, the map on the
 * wall with its red strings and postcards, and the chest under it with a
 * piece of country standing on a board that turns.
 *
 * The globe hangs in two rings, as real ones do: it spins on its axis in
 * the brass one, and the brass one tips in the wooden one. `facing` is the
 * point that looks at the visitor; everything about it follows from that.
 */

type Shot = { eye: [number, number, number]; look: [number, number, number]; fov: number; lean: number; gain: number };

const RAD = Math.PI / 180;
/** the ball (scripts/room/room.py, globe) */
const C = new Vector3(2.47, 0.79, 2.0);
const R = 0.29;
/** where the visitor stands, seen from the ball: on a narrow screen the ball alone, on a wide one the map and the chest behind it too */
const EYES = { narrow: new Vector3(-0.5, 0.62, 1.0).normalize(), wide: new Vector3(-1, 0.3, 0.62).normalize() };
const FAR = 1.7;
/** what's in the middle of the wide picture, from the ball */
const WIDE = { at: new Vector3(0.1, 0.26, -0.12), tall: 1.06 };
/** the map's lower left corner, and how far the sheet is from the middle of the room */
const WALL = { x: 2.9665, y: 1.24, z: 0.54 };
const CHEST = { x0: 2.5, x1: 2.966, z0: 0.86, z1: 1.54, top: 0.6 };
const BOARD = { at: new Vector3(2.735, 0.62, 1.2), r: 0.212 };
const LAND_EYE = new Vector3(-0.78, 0.74, 0.1).normalize();
const LAND_FAR = 1.35;
/** how near two fingers may bring it */
const ZOOM = { globe: 3.2, map: 3.4, land: 2.6 } as const;

const PIN = { home: "#eab64a", been: "#b3281a", want: "#2f74bd" };
const STRING = "#c1281b";
const BRASS = { color: "#e6b75c", rough: 0.3, metal: 0.35 };
/** turned on a lathe: the light goes round it in streaks, which the room's own light is too even for */
const LATHE = { color: "#f0c878", rough: 0.28, metal: 0.3, form: (p: Vector3) => 0.58 + 0.86 * Math.abs(Math.sin(Math.atan2(p.y, p.x) * 1.5 + 0.9)) ** 5 };

const c01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const glide = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
/** a place as a direction on the globe: the north pole up, Greenwich in front */
const onBall = (lat: number, lon: number, r = 1) => new Vector3(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)).multiplyScalar(r);
const mat = (x: number, y: number, z: number, e?: [number, number, number], s = 1) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(...(e ?? [0, 0, 0]))), new Vector3(s, s, s));

const SHINE = new Vector3(-0.35, 0.86, 0.36).normalize();
/** a pin stuck in something, its head `long` out along +y */
function pin(pile: Pile, m: Matrix4, color: string, r: number, long: number) {
  pile.add(new CylinderGeometry(r * 0.12, r * 0.12, long, 5, 1, true), { color: "#c9c4bd", rough: 0.3, metal: 0.4 }, m.clone().multiply(mat(0, long / 2, 0)));
  // (it hardly gets any light of its own: rounder than it would look)
  const form = (_: Vector3, n: Vector3) => {
    const up = n.dot(SHINE);
    return up > 0.72 ? 0.85 + smooth((up - 0.72) / 0.28) * 0.85 : 0.4 + 0.45 * c01(0.45 + 0.76 * up);
  };
  pile.add(new SphereGeometry(r, 18, 13), { color, rough: 0.24, form }, m.clone().multiply(mat(0, long, 0)));
}
const upTo = (p: Vector3, n: Vector3) => new Matrix4().compose(p, new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), n), new Vector3(1, 1, 1));

export class World implements Fixture, Stage {
  view: View | null = null;
  private W = 1;
  private H = 1;
  private zone: Zone = { x: 0, y: 0, w: 1, h: 1 };
  /** px to a metre for the zone, and on its way there when the label grows or shrinks */
  private fit = 0;
  private eye = EYES.narrow;

  /* the globe */
  private readonly ball = new Group();
  private readonly ring = new Group();
  private readonly base = new Quaternion();
  private lon = -30;
  private lat = 18;
  private readonly drift = new Vector2();
  private held = false;
  private flight: { a: Vector3; b: Vector3; wide: number; t: number; lasts: number; plane: boolean; from: [number, number]; to: [number, number] } | null = null;
  private plane!: Mesh;
  private trail: Mesh | null = null;
  private fading = 0;
  private mark!: Mesh;
  private pop = 1;
  private landed: ((id: string) => void) | null = null;
  /** asked for before the places were in */
  private waiting: { plane?: boolean; now?: boolean } | null = null;

  /* the map */
  private readonly aim = { x: 0, y: 0, zoom: 1 };
  private readonly pan = { x: 0, y: 0, zoom: 1 };
  private wallMark!: Mesh;

  /* the board */
  private readonly board = new Group();
  private piece: { mesh: Mesh; block: Block } | null = null;
  private trip: { thread: Mesh; count: number; pins: Mesh; bead: Mesh; way: CatmullRomCurve3; at: Vector3[]; share: number[] } | null = null;
  /** no trip through it: the highest ground has the flag */
  private summit: Mesh | null = null;
  private passed: ((i: number | null) => void) | null = null;
  private told = 0;
  private rise = 1;
  private angle = 0;
  private angleTo: number | null = null;
  private twist = 0;
  /** how much of the trip's thread is out, 0 to 1, and where it is going */
  private spun = 1;
  private spinning = false;
  private readonly focus = new Vector3();
  private readonly focusTo = new Vector3();

  private readonly zoom = { globe: 1, map: 1, land: 1 };
  private readonly zoomTo = { globe: 1, map: 1, land: 1 };

  private places: PlaceRow[] = [];
  private chosen: string | null = null;
  private readonly made: { dispose(): void }[] = [];
  private pins: Mesh[] = [];
  private cards: { mesh: Mesh; shade: Mesh; pins: Mesh; ids: string[]; at: Vector3[] } | null = null;
  private readonly paint: Material;
  private readonly soft: ShaderMaterial;
  /** the picture lamp over the map: on while Atlas is open */
  private lamp = 0;
  private readonly glow: ShaderMaterial;
  private light!: { ball: Cube; wall: Cube; chest: Cube };
  private stirred = true;

  private constructor(
    private readonly h: Host,
    private readonly print: Print
  ) {
    this.paint = paint(h) ?? new MeshStandardMaterial();
    this.soft = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec2 vUv; void main(){ vec2 a = 1. - smoothstep(.45, 1., abs(vUv)); gl_FragColor = vec4(.05, .015, .02, .62*a.x*a.y); }",
    });
    this.glow = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uLamp: this.print.lamp },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "varying vec2 vUv; uniform float uLamp; void main(){ vec2 a = 1. - smoothstep(vec2(.35, .2), vec2(1.), abs(vUv - vec2(0., .12))); gl_FragColor = vec4(vec3(1., .72, .42)*uLamp*.16*a.x*a.y, 1.); }",
    });
    this.stand(EYES.narrow);
  }
  /** a piece at a time, so the page never waits for it */
  private async build() {
    const { h } = this;
    // the light before anything of the old corner is taken away
    const ball = new Cube(h, C, 0.42);
    await breathe();
    const wall = new Cube(h, new Vector3(2.9, 1.5, 1.24), 0.8);
    await breathe();
    this.light = { ball, wall, chest: new Cube(h, new Vector3(2.5, 0.6, 1.3), 1.1) };
    for (const piece of [this.clear, this.globe, this.chest, this.lights, this.marks]) {
      await breathe();
      piece.call(this);
    }
    this.pose();
    return this;
  }
  /** what shows the place that's chosen, and the paper plane that goes there */
  private marks() {
    const { h } = this;
    this.plane = this.shape(new Pile().add(dart(), { color: "#fffaf0", rough: 0.8 }), this.light.ball, 1.5);
    this.plane.visible = false;
    const head = new Pile();
    pin(head, new Matrix4(), "#e2412b", 0.0125, 0.034);
    this.mark = this.shape(head, this.light.ball);
    this.ball.add(this.plane, this.mark);
    const other = new Pile();
    pin(other, new Matrix4(), "#e2412b", 0.0135, 0.032);
    this.wallMark = this.shape(other, this.light.wall);
    this.wallMark.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2 + 0.2);
    this.mark.visible = this.wallMark.visible = false;
    h.scene.add(this.wallMark);
  }

  /** once its pictures are here; its shaders are built with the room's (Room.prepare) */
  static async make(h: Host): Promise<World> {
    const print = await Print.load(h);
    return new World(h, print).build();
  }

  /** the brass ring faces whoever stands there */
  private stand(eye: Vector3) {
    this.eye = eye;
    this.base.setFromRotationMatrix(new Matrix4().lookAt(eye, new Vector3(), new Vector3(0, 1, 0)));
  }

  /* ── building ── */

  private keep<T extends { dispose(): void }>(x: T) {
    this.made.push(x);
    return x;
  }
  /** a pile as one mesh, in the light of where it stands */
  private shape(p: Pile, cube: Cube, by = 1, turning = true) {
    const g = this.keep(p.geometry());
    if (turning) cube.even(g, by);
    else cube.wash(g, by);
    const m = new Mesh(g, this.paint);
    m.receiveShadow = true;
    return m;
  }

  /** the ring, pins and strings the room was modelled with stood for these */
  private clear() {
    const d = (p: Vector3) => p.distanceTo(C);
    carve(
      this.h.part("room").filter((m) => (m.material as Material).name !== "relief"),
      (p) => {
        if (p.x > 2.9 && p.x < 2.9695 && p.y > 1.7 && p.y < 2.11 && p.z > 0.56 && p.z < 1.92) return true;
        // (the lamp there was)
        if (p.x > 2.7 && p.y > 2.165 && p.y < 2.4 && p.z > 0.9 && p.z < 1.6) return true;
        const r = d(p);
        return r > 0.294 && r < 0.3245 && (r < 0.3192 || Math.abs(p.y - C.y) > 0.05);
      },
      // the rings were modelled with a black lid right through the ball
      (p) => Math.abs(p.y - C.y) < 0.02 && Math.hypot(p.x - C.x, p.z - C.z) < 0.315
    );
  }

  private globe() {
    const { h } = this;
    for (const m of h.part("earth")) m.material = this.print.globe;
    for (const m of h.part("room")) if ((m.material as Material).name === "relief") m.material = this.print.wall;
    this.print.middle.value.copy(C);
    this.ball.position.copy(C);
    this.ring.position.copy(C);
    // flat brass, with the degrees cut into its face
    const p = new Pile();
    const [a, b, t] = [0.3015, 0.3165, 0.0055];
    for (const s of [1, -1]) {
      const at = (z: number) => mat(0, 0, s * z, s < 0 ? [0, Math.PI, 0] : undefined);
      p.add(new RingGeometry(a, b, 96, 1), LATHE, at(t));
      for (const [lo, hi] of [[a, a + 0.0011], [b - 0.0011, b]]) p.add(new RingGeometry(lo, hi, 96, 1), { color: "#ffe9b4", rough: 0.3 }, at(t + 0.0002));
    }
    p.add(new CylinderGeometry(b, b, t * 2, 96, 1, true), BRASS, mat(0, 0, 0, [Math.PI / 2, 0, 0]));
    const inner = new CylinderGeometry(a, a, t * 2, 96, 1, true).toNonIndexed();
    flip(inner);
    p.add(inner, BRASS, mat(0, 0, 0, [Math.PI / 2, 0, 0]));
    for (let k = 0; k < 72; k++) {
      const q = (k * 5 * Math.PI) / 180;
      const long = k % 6 ? 0.0035 : 0.0085;
      for (const s of [1, -1]) p.add(new BoxGeometry(long, 0.0007, 0.0003), { color: "#4a2f12", rough: 0.6 }, mat(Math.cos(q) * (b - 0.001 - long / 2), Math.sin(q) * (b - 0.001 - long / 2), s * t, [0, 0, q]));
    }
    for (const s of [1, -1]) {
      p.add(new CylinderGeometry(0.008, 0.008, 0.034, 20), BRASS, mat(0, s * 0.305, 0));
      p.add(new SphereGeometry(0.0115, 18, 12), BRASS, mat(0, s * 0.325, 0));
    }
    const m = this.shape(p, this.light.ball, 1.3);
    m.castShadow = true;
    this.ring.add(m);
    // between the ball and the wood, where one looked down into the dark
    const rim = new Pile();
    const down: [number, number, number] = [-Math.PI / 2, 0, 0];
    rim.add(new RingGeometry(0.2955, 0.336, 120, 1), LATHE, mat(0, 0, 0, down));
    for (const [r, w, color] of [[0.297, 0.0012, "#ffe9b4"], [0.3185, 0.0007, "#6b4312"], [0.3205, 0.0004, "#6b4312"]] as const) rim.add(new RingGeometry(r, r + w, 120, 1), { color, rough: 0.4 }, mat(0, 0.0003, 0, down));
    const plate = this.shape(rim, this.light.ball, 1.15);
    plate.position.copy(C).setY(C.y + 0.0076);
    h.scene.add(this.ball, this.ring, plate);
  }

  /** a plan chest under the map: two drawers of charts, and the board on top */
  private chest() {
    const { h } = this;
    const { x0, x1, z0, z1, top } = CHEST;
    const oak = h.part("room").find((m) => (m.material as Material).name === "oak" && m.geometry.hasAttribute("aLight0"))?.material as Material | undefined;
    const wood = new Pile();
    const box = (a: number, b: number, c: number, d: number, e: number, f: number) => {
      const g = new BoxGeometry(d - a, e - b, f - c).toNonIndexed();
      g.translate((a + d) / 2, (b + e) / 2, (c + f) / 2);
      grain(g);
      wood.add(g, { color: "#b98a58", rough: 0.55 });
    };
    box(x0 - 0.014, top - 0.024, z0 - 0.014, x1, top, z1 + 0.014);
    box(x0, 0.1, z0, x1, top - 0.024, z0 + 0.022);
    box(x0, 0.1, z1 - 0.022, x1, top - 0.024, z1);
    box(x0 + 0.012, 0.1, z0 + 0.022, x1, 0.122, z1 - 0.022);
    const rows = 4;
    const from = 0.122;
    const each = (top - 0.024 - from) / rows;
    for (let k = 1; k < rows; k++) box(x0 + 0.002, from + k * each - 0.006, z0 + 0.022, x0 + 0.03, from + k * each + 0.006, z1 - 0.022);
    for (const x of [x0 + 0.03, x1 - 0.03]) for (const z of [z0 + 0.03, z1 - 0.03]) box(x - 0.018, 0, z - 0.018, x + 0.018, 0.1, z + 0.018);
    const g = this.keep(wood.geometry());
    const shade = (i: number) => {
      const p = g.getAttribute("position");
      const n = g.getAttribute("normal");
      return (n.getY(i) > 0.5 ? 1 : 0.92) * (0.45 + 0.55 * c01(p.getY(i) / 0.35));
    };
    this.light.chest.wash(g, shade);
    const m = new Mesh(g, oak ?? this.paint);
    m.castShadow = m.receiveShadow = true;

    const p = new Pile();
    const middle = (z0 + z1) / 2;
    for (let k = 0; k < rows; k++) {
      const [lo, hi] = [from + k * each + 0.0085, from + (k + 1) * each - 0.0085];
      p.add(new BoxGeometry(0.02, hi - lo, z1 - z0 - 0.052), { color: "#2f5d4c", rough: 0.42 }, mat(x0 + 0.012, (lo + hi) / 2, middle));
      for (const z of [z0 + 0.15, z1 - 0.15]) {
        const cup = new SphereGeometry(0.021, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        p.add(cup, BRASS, new Matrix4().compose(new Vector3(x0 + 0.002, (lo + hi) / 2 - 0.004, z), new Quaternion(), new Vector3(0.62, 0.72, 1.35)));
      }
      p.add(new BoxGeometry(0.003, 0.034, 0.09), BRASS, mat(x0 + 0.0012, (lo + hi) / 2 + 0.002, middle));
      p.add(new BoxGeometry(0.003, 0.026, 0.082), { color: "#f6ebcf", rough: 0.9 }, mat(x0 + 0.0002, (lo + hi) / 2 + 0.002, middle));
    }
    const drawers = this.shape(p, this.light.chest, 0.92, false);
    drawers.castShadow = true;

    const b = new Pile();
    const { r } = BOARD;
    b.add(new CylinderGeometry(r, r, 0.014, 72), { color: "#7d4a28", rough: 0.5 }, mat(0, -0.009, 0));
    b.add(new CylinderGeometry(r * 0.955, r * 0.955, 0.003, 72), { color: "#5fb0dc", rough: 0.62 }, mat(0, -0.0015, 0));
    for (const [q, w] of [[0.92, 0.0016], [0.895, 0.0007]] as const) b.add(new RingGeometry(r * q - w, r * q, 72, 1), { color: "#f3e7c9", rough: 0.8 }, mat(0, 0.0004, 0, [-Math.PI / 2, 0, 0]));
    for (let k = 0; k < 24; k++) {
      const q = (k * Math.PI) / 12;
      b.add(new BoxGeometry(k % 6 ? 0.007 : 0.013, 0.0004, 0.0012), { color: "#f3e7c9", rough: 0.8 }, mat(Math.cos(q) * r * 0.865, 0.0003, Math.sin(q) * r * 0.865, [0, -q, 0]));
    }
    // north, for whoever turned it
    const north = new BufferGeometry();
    north.setAttribute("position", new BufferAttribute(new Float32Array([0, 0, -0.022, -0.0085, 0, 0, 0.0085, 0, 0]), 3));
    north.setAttribute("normal", new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    b.add(north, { color: "#c23a24", rough: 0.8 }, mat(0, 0.0007, -r * 0.8));
    const top_ = this.shape(b, this.light.chest, 1.25, false);
    this.board.add(top_);
    this.board.position.copy(BOARD.at);
    this.turnBoard(0);

    // what touches the floor, the wall and the wood darkens it there
    const s = this.shades([
      [mat((x0 + x1) / 2, 0.0142, middle, [-Math.PI / 2, 0, 0]), (x1 - x0) / 2 + 0.1, (z1 - z0) / 2 + 0.12],
      [mat(WALL.x + 0.021, 0.3, middle, [0, -Math.PI / 2, 0]), (z1 - z0) / 2 + 0.1, 0.42],
      [mat(BOARD.at.x, top + 0.0008, BOARD.at.z, [-Math.PI / 2, 0, 0]), r + 0.035, r + 0.035],
    ]);
    h.scene.add(m, drawers, this.board, s);
    h.gl.shadowMap.needsUpdate = true;
  }

  /** a brass picture lamp on two arms over the map, and what it does to the wall */
  private lights() {
    const { h } = this;
    const [x, y, z] = [WALL.x - 0.13, WALL.y + SHEET.h + 0.075, WALL.z + SHEET.w / 2];
    const long = 0.62;
    const p = new Pile();
    const lie: [number, number, number] = [Math.PI / 2, 0, 0];
    p.add(new CylinderGeometry(0.0165, 0.0165, long, 20, 1), { ...BRASS, form: (_, n) => 0.55 + 0.5 * Math.max(0, n.x * 0.5 - n.z * 0.8) }, mat(x, y, z, lie));
    for (const s of [1, -1]) {
      p.add(new SphereGeometry(0.0172, 16, 10), BRASS, mat(x, y, z + (s * long) / 2));
      const from = new Vector3(WALL.x + 0.02, y - 0.03, z + s * 0.17);
      const arm = new CatmullRomCurve3([from, from.clone().add(new Vector3(-0.05, 0.05, 0)), new Vector3(x, y + 0.012, z + s * 0.17)]);
      p.add(new TubeGeometry(arm, 14, 0.0042, 8), BRASS);
      p.add(new CylinderGeometry(0.019, 0.019, 0.006, 20), BRASS, mat(WALL.x + 0.018, y - 0.03, z + s * 0.17, [0, 0, Math.PI / 2]));
    }
    const brass = this.shape(p, this.light.wall, 2);
    const tube = new Mesh(this.keep(new BoxGeometry(0.016, 0.004, long - 0.03)), this.keep(new MeshBasicMaterial({ color: "#ffdca0" })));
    tube.position.set(x + 0.004, y - 0.0165, z);
    const g = this.shades([[mat(WALL.x + 0.0217, WALL.y + SHEET.h / 2 - 0.05, z, [0, -Math.PI / 2, 0]), 1.15, 0.95]]);
    g.material = this.glow;
    h.scene.add(brass, tube, g);
  }

  private shades(all: [Matrix4, number, number][]) {
    const pos: number[] = [];
    const uv: number[] = [];
    const v = new Vector3();
    for (const [m, w, h] of all)
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        v.set(x * w, y * h, 0).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        uv.push(x, y);
      }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(Float32Array.from(pos), 3));
    g.setAttribute("uv", new BufferAttribute(Float32Array.from(uv), 2));
    const m = new Mesh(g, this.soft);
    m.renderOrder = 1;
    return m;
  }

  /* ── what is on it ── */

  /** the places as they are in the database: pins, strings, coloured countries, postcards */
  async fill(places: PlaceRow[], lang: Locale, title: string) {
    const { h } = this;
    this.places = places;
    const home = places.find((p) => p.home);
    this.print.colour({ been: places.filter((p) => p.status === "been").map((p) => p.iso), home: home?.iso ?? "" });
    this.pins.forEach((m) => (m.removeFromParent(), m.geometry.dispose()));
    const [ball, wall] = [new Pile(), new Pile()];
    const wallAt = (p: PlaceRow) => this.pinned(p.lat, p.lon);
    for (const p of places) {
      const color = PIN[p.home ? "home" : p.status];
      const n = onBall(p.lat, p.lon);
      pin(ball, upTo(n.clone().multiplyScalar(R), n), color, places.length > 20 ? 0.0065 : 0.0082, 0.022);
      // each a little askew, as pins are
      const lean = Math.sin(p.lat * 12.9 + p.lon * 78.2) * 0.16;
      pin(wall, upTo(wallAt(p), new Vector3(-1, 0.18, lean).normalize()), color, 0.0088, 0.026);
      if (!home || p.home || p.status !== "been") continue;
      const [a, b] = [onBall(home.lat, home.lon), n];
      const wide = a.angleTo(b);
      const tall = 0.012 + 0.09 * Math.min(1, wide / 1.4);
      const arc = Array.from({ length: 33 }, (_, i) => slerp(a, b, i / 32).multiplyScalar(R + 0.02 * Math.min(1, Math.min(i, 32 - i) / 4) + tall * R * 4 * (i / 32) * (1 - i / 32)));
      ball.add(new TubeGeometry(new CatmullRomCurve3(arc), Math.max(8, Math.ceil(wide * 40)), 0.0011, 5), { color: STRING, rough: 0.7 });
      const [f, t] = [wallAt(home).add(new Vector3(-0.022, 0.004, 0)), wallAt(p).add(new Vector3(-0.022, 0.004, 0))];
      const sag = Math.min(0.05, 0.004 + f.distanceTo(t) * 0.09);
      const line = Array.from({ length: 13 }, (_, i) => f.clone().lerp(t, i / 12).add(new Vector3(-0.004 * Math.sin((i / 12) * Math.PI), -sag * 4 * (i / 12) * (1 - i / 12), 0)));
      wall.add(new TubeGeometry(new CatmullRomCurve3(line), 20, 0.0013, 5), { color: STRING, rough: 0.8 });
    }
    const been = places.filter((p) => !p.home && p.status === "been").slice(0, CARDS);
    const spots = this.hang(been.length);
    const tacks = new Pile();
    spots.forEach((s) => pin(tacks, upTo(new Vector3(WALL.x - 0.001, s.y + s.h / 2 - 0.013, s.z), new Vector3(-1, 0.2, 0.05).normalize()), "#2f5d4c", 0.0062, 0.015));
    const make = (p: Pile, c: Cube, to: Group | typeof h.scene, by: number) => {
      const m = new Mesh(places.length ? c.even(p.geometry(), by) : p.geometry(), this.paint);
      m.receiveShadow = true;
      to.add(m);
      return m;
    };
    this.pins = places.length ? [make(ball, this.light.ball, this.ball, 1.1), make(wall, this.light.wall, h.scene, 1.8)] : [];
    this.place();
    if (this.waiting && this.chosen) this.choose(this.chosen, this.waiting);
    this.stir();
    await breathe();
    const words = await ink(title, h.small);
    await breathe();
    const faces = await postcards(been, lang, h.small);
    if (this.places !== places) return void (words.dispose(), faces.dispose());
    this.print.write(words);
    this.hangCards(been, spots, faces, tacks);
    this.stir();
  }

  /** where the postcards go: one row under the map, or two when there are many */
  private hang(n: number) {
    const w = n > 4 ? 0.2 : 0.22;
    const h = w * 0.7;
    const rows = n > 6 ? 2 : 1;
    const each = Math.ceil(n / rows);
    const gap = Math.min(0.1, (1.36 - each * w) / Math.max(1, each - 1));
    return Array.from({ length: n }, (_, i) => {
      const row = Math.floor(i / each);
      const [k, of] = [i % each, Math.min(each, n - row * each)];
      const wob = Math.sin(i * 4.7 + 1.3);
      return { z: WALL.z + 0.7 + (k - (of - 1) / 2) * (w + gap), y: 1.24 - 0.075 - h / 2 - row * (h + 0.05) + wob * 0.008, w, h, turn: wob * 0.045 };
    });
  }
  private hangCards(been: PlaceRow[], spots: ReturnType<World["hang"]>, t: Awaited<ReturnType<typeof postcards>>, tacks: Pile) {
    const { h } = this;
    this.takeCards();
    if (!been.length) return void t.dispose();
    const pos: number[] = [];
    const uv: number[] = [];
    spots.forEach((s, i) => {
      const [u, v, uw, vh] = cell(i);
      const m = mat(WALL.x - 0.0045, s.y, s.z, [s.turn, -Math.PI / 2, 0], 1);
      const p = new Vector3();
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        // the lower corners stand off the wall a little
        p.set((x * s.w) / 2, (y * s.h) / 2, y < 0 ? 0.006 : 0).applyMatrix4(m);
        pos.push(p.x, p.y, p.z);
        uv.push(u + ((x + 1) / 2) * uw, 1 - v - ((1 - y) / 2) * vh);
      }
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(Float32Array.from(pos), 3));
    g.setAttribute("uv", new BufferAttribute(Float32Array.from(uv), 2));
    g.computeVertexNormals();
    this.light.wall.even(g, 1.7);
    const m = new MeshStandardMaterial({ map: t, roughness: 0.7, emissive: "#ffd9a8", emissiveMap: t, emissiveIntensity: this.lamp * 0.26 });
    dress(m, h.shared, h.file.groups.length, { mapped: false, print: true });
    const mesh = new Mesh(g, m);
    mesh.receiveShadow = true;
    const shade = this.shades(spots.map((s) => [mat(WALL.x + 0.0215, s.y - 0.012, s.z + 0.008, [s.turn, -Math.PI / 2, 0]), s.w / 2 + 0.02, s.h / 2 + 0.02]));
    const pins = new Mesh(this.light.wall.even(tacks.geometry(), 1.8), this.paint);
    h.scene.add(shade, mesh, pins);
    this.cards = { mesh, shade, pins, ids: been.map((p) => p.id), at: spots.map((s) => new Vector3(WALL.x, s.y, s.z)) };
    this.showCards();
  }
  /** all of the row, or none of it: where there's little height it would only peep out from behind the label */
  private showCards() {
    if (!this.cards) return;
    const close = this.zoom.map > 1.15 && this.zoomTo.map > 1.15 && this.zoom.map === this.zoomTo.map;
    const on = this.view !== "map" || (this.zone.h >= 340 && !close);
    if (on === this.cards.mesh.visible) return;
    for (const k of ["mesh", "shade", "pins"] as const) this.cards[k].visible = on;
  }
  private takeCards() {
    if (!this.cards) return;
    const m = this.cards.mesh.material as MeshStandardMaterial;
    m.map?.dispose();
    m.dispose();
    for (const x of [this.cards.mesh, this.cards.shade, this.cards.pins]) {
      x.removeFromParent();
      x.geometry.dispose();
    }
    this.cards = null;
  }

  private pinned(lat: number, lon: number) {
    const [u, v] = onSheet(lat, lon);
    return new Vector3(WALL.x, WALL.y + v, WALL.z + u);
  }

  /** the pin of the place that's open */
  private place() {
    const p = this.places.find((x) => x.id === this.chosen);
    this.mark.visible = this.wallMark.visible = !!p;
    if (!p) return;
    const n = onBall(p.lat, p.lon);
    this.mark.matrix.copy(upTo(n.clone().multiplyScalar(R), n));
    this.mark.matrix.decompose(this.mark.position, this.mark.quaternion, this.mark.scale);
    this.wallMark.position.copy(this.pinned(p.lat, p.lon));
  }

  /* ── going places ── */

  /**
   * A place is chosen: a paper plane sets off for it from the last one and
   * the globe turns under it. `plane: false` only turns it.
   */
  choose(id: string, o: { plane?: boolean; now?: boolean } = {}) {
    const p = this.places.find((x) => x.id === id);
    this.waiting = p ? null : o;
    if (!p) return void (this.chosen = id);
    const was = this.places.find((x) => x.id === this.chosen);
    // a plane that's still in the air goes on from there
    const air = this.flight?.plane ? slerp(this.flight.a, this.flight.b, glide(this.flight.t)) : null;
    this.chosen = id;
    const to: [number, number] = [p.lon, Math.max(-62, Math.min(62, p.lat - 4))];
    const from = [this.lon, this.lat] as [number, number];
    this.drift.set(0, 0);
    this.endFlight();
    this.place();
    this.frameMap(p);
    if (this.h.calm || o.now) {
      [this.lon, this.lat] = to;
      Object.assign(this.pan, this.aim);
      this.pop = 1;
      this.stir();
      this.landed?.(id);
      return;
    }
    const a = air ?? (was && was !== p ? onBall(was.lat, was.lon) : onBall(from[1], from[0]));
    const b = onBall(p.lat, p.lon);
    const wide = a.angleTo(b);
    const plane = !!o.plane && !!was && was !== p && this.view === "globe";
    // (from close by one would only see a sea go past)
    if (plane) this.zoomTo.globe = Math.min(this.zoomTo.globe, 1.5);
    this.flight = { a, b, wide, t: 0, lasts: plane ? 1.05 + 0.6 * Math.min(1, wide / 2) : 0.75, plane, from: [this.lon, this.lat], to };
    this.pop = plane ? 0 : 1;
    if (!plane) {
      this.landed?.(id);
      return;
    }
    const tall = 0.02 + 0.1 * Math.min(1, wide / 1.4);
    const n = Math.max(12, Math.ceil(wide * 48));
    const path = Array.from({ length: n + 1 }, (_, i) => this.air(a, b, i / n, tall));
    const g = new TubeGeometry(new CatmullRomCurve3(path), n, 0.0012, 5);
    tint(g, { color: "#fff6e0", rough: 0.8 });
    this.light.ball.even(g, 1.5);
    this.trail = new Mesh(g, this.paint);
    g.setDrawRange(0, 0);
    this.ball.add(this.trail);
    this.plane.visible = true;
    this.fading = 0;
    this.stir();
  }
  private air(a: Vector3, b: Vector3, t: number, tall: number) {
    return slerp(a, b, t).multiplyScalar(R * (1.03 + tall * 4 * t * (1 - t)));
  }
  private endFlight() {
    this.flight = null;
    this.plane.visible = false;
    this.trail?.removeFromParent();
    this.trail?.geometry.dispose();
    this.trail = null;
    this.pop = 1;
  }
  private fly(dt: number) {
    const f = this.flight;
    if (!f) return false;
    f.t = Math.min(1, f.t + dt / f.lasts);
    const k = glide(f.t);
    if (f.plane) {
      // the eye goes with the plane, from wherever the globe was
      const at = slerp(f.a, f.b, k);
      const lat = Math.asin(at.y) / RAD;
      const lon = Math.atan2(at.x, at.z) / RAD;
      const join = smooth(c01(f.t * 2.6));
      const end = smooth(c01(f.t * 2.2 - 1.2));
      const [x, y] = [lon + wrap(f.to[0] - lon) * end, Math.max(-62, Math.min(62, lat)) * (1 - end) + f.to[1] * end];
      this.lon = f.from[0] + wrap(x - f.from[0]) * join;
      this.lat = f.from[1] + (y - f.from[1]) * join;
      const tall = 0.02 + 0.1 * Math.min(1, f.wide / 1.4);
      const p = this.air(f.a, f.b, Math.min(k, 0.998), tall);
      const ahead = this.air(f.a, f.b, Math.min(k, 0.998) + 0.002, tall).sub(p).normalize();
      const up = p.clone().normalize();
      const side = new Vector3().crossVectors(ahead, up).normalize();
      this.plane.position.copy(p);
      this.plane.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(side, new Vector3().crossVectors(side, ahead), ahead.clone().negate()));
      const size = Math.min(1, f.t * 9, (1 - f.t) * 9 + 0.25) * (this.zoom.globe > 1 ? 1 / Math.sqrt(this.zoom.globe) : 1);
      this.plane.scale.setScalar(Math.max(0.01, size));
      const g = this.trail?.geometry;
      const n = g?.index?.count ?? 0;
      // six corners to a side, five sides to a ring
      if (g) g.setDrawRange(0, Math.floor((n * k) / 30) * 30);
    } else {
      this.lon = f.from[0] + wrap(f.to[0] - f.from[0]) * k;
      this.lat = f.from[1] + (f.to[1] - f.from[1]) * k;
    }
    if (f.t < 1) return true;
    const { plane } = f;
    this.flight = null;
    this.lon = wrap(this.lon);
    if (plane) {
      this.plane.visible = false;
      this.fading = 1;
      this.pop = 0;
      this.landed?.(this.chosen!);
    }
    return true;
  }

  /* ── hands ── */

  /** px to a metre at the object, as the camera stands */
  private get scale() {
    return this.fit || this.fits;
  }
  private get fits() {
    const view = this.view ?? "globe";
    const { w, h } = this.zone;
    if (view === "globe") return this.eye === EYES.wide ? Math.min(w / 1.02, h / WIDE.tall) : Math.min(w / (w < 520 ? 0.71 : 0.86), h / 0.565);
    if (view === "map") {
      // the postcards too where there's room for them
      return Math.min(w / 1.5, h / this.tall);
    }
    return Math.min(w / 0.47, h / 0.36);
  }
  private get tall() {
    // (where there's little height the map is what one came for)
    if (!this.cards || this.zone.h < 340) return 0.98;
    return this.cards.ids.length > 6 ? 1.45 : 1.24;
  }
  grab() {
    this.held = true;
    this.drift.set(0, 0);
    this.twist = 0;
    this.angleTo = null;
    if (this.flight) {
      const { plane } = this.flight;
      this.endFlight();
      if (plane) this.landed?.(this.chosen!);
    }
    this.stir();
  }
  /** a finger moved this far, in px */
  drag(dx: number, dy: number) {
    const s = this.scale * this.zoom[this.view ?? "globe"];
    if (this.view === "map") {
      this.aim.x = this.pan.x -= dx / s;
      this.aim.y = this.pan.y += dy / s;
      this.fence(this.pan);
      Object.assign(this.aim, { x: this.pan.x, y: this.pan.y });
    } else if (this.view === "land") this.angle += (dx / s / 0.17) * 0.8;
    else {
      this.lon = wrap(this.lon - dx / s / R / RAD / Math.max(0.45, Math.cos(this.lat * RAD)));
      this.lat = Math.max(-78, Math.min(78, this.lat + dy / s / R / RAD));
    }
    this.stir();
  }
  /** and let go at this speed, in px a second */
  toss(vx: number, vy: number) {
    this.held = false;
    if (this.h.calm) return;
    const s = this.scale * this.zoom[this.view ?? "globe"];
    if (this.view === "land") this.twist = Math.max(-9, Math.min(9, (vx / s / 0.17) * 0.8));
    else if (this.view === "globe") this.drift.set(Math.max(-540, Math.min(540, -vx / s / R / RAD)), Math.max(-240, Math.min(240, vy / s / R / RAD)));
    this.stir();
  }
  /** closer or further, by a factor */
  nearer(by: number, held = false) {
    const v = this.view ?? "globe";
    this.zoomTo[v] = Math.max(1, Math.min(ZOOM[v], this.zoomTo[v] * by));
    if (v === "map") this.aim.zoom = this.zoomTo.map;
    if (held || this.h.calm) {
      this.zoom[v] = this.zoomTo[v];
      if (v === "map") this.fence(this.pan);
    }
    this.stir();
  }
  zoomed(v: View) {
    return this.zoomTo[v];
  }
  /** the whole map again; the globe from a step back */
  whole() {
    const v = this.view ?? "globe";
    this.zoomTo[v] = 1;
    if (v === "map") Object.assign(this.aim, { x: 0, y: 0, zoom: 1 });
    this.focusTo.set(0, 0, 0);
    if (this.h.calm) {
      this.zoom[v] = 1;
      Object.assign(this.pan, this.aim);
      this.focus.copy(this.focusTo);
    }
    this.stir();
  }
  private fence(p: { x: number; y: number }) {
    const z = this.zoom.map;
    const [x, y] = [0.72 * (1 - 1 / z), 0.46 * (1 - 1 / z)];
    p.x = Math.max(-x, Math.min(x, p.x));
    p.y = Math.max(-y, Math.min(y, p.y));
  }
  /** on the map: home and the place that's open, both in the picture */
  private frameMap(p: PlaceRow) {
    const home = this.places.find((x) => x.home) ?? p;
    const [a, b] = [onSheet(p.lat, p.lon), onSheet(home.lat, home.lon)];
    const small = this.zone.w < 520;
    const zoom = Math.max(1, Math.min(small ? 3.2 : 2, 1.02 / Math.max(0.12, Math.abs(a[0] - b[0]) + 0.16)));
    const was = this.zoom.map;
    this.zoom.map = zoom;
    const at = { x: (a[0] + b[0]) / 2 - SHEET.w / 2, y: (a[1] + b[1]) / 2 - SHEET.h / 2 };
    this.fence(at);
    this.zoom.map = was;
    Object.assign(this.aim, at, { zoom });
    this.zoomTo.map = zoom;
    if (this.h.calm) this.zoom.map = zoom;
  }

  /* ── the camera ── */

  /** runs this each time the plane has landed on a place; returns how to stop */
  whenLanded(run: (id: string) => void) {
    this.landed = run;
    return () => {
      if (this.landed === run) this.landed = null;
    };
  }
  /** Atlas is open, on this, with this much of the window free */
  open(view: View, zone: Zone) {
    if (this.view !== view) {
      this.fit = 0;
      this.held = false;
      this.drift.set(0, 0);
      if (this.flight?.plane) this.endFlight();
    }
    this.view = view;
    this.zone = zone;
    this.stand(zone.w >= 700 && zone.h >= 520 ? EYES.wide : EYES.narrow);
    if (!this.fit || this.h.calm) this.fit = this.fits;
    this.showCards();
    this.stir();
  }
  close() {
    this.view = null;
    this.endFlight();
    this.showCards();
    this.fit = 0;
    this.zoomTo.globe = this.zoomTo.map = this.zoomTo.land = 1;
    Object.assign(this.aim, { x: 0, y: 0, zoom: 1 });
    this.stir();
  }
  /** where to stand for it; the room asks on every frame */
  shot(W: number, H: number): Shot {
    this.W = W;
    this.H = H;
    const view = this.view ?? "globe";
    const s = this.scale * this.zoom[view];
    const lens = (far: number) => (Math.atan(H / (2 * far * s)) * 360) / Math.PI;
    if (view === "map") {
      const y = 1.68 + this.pan.y - (this.cards ? ((this.tall - 0.98) / 2) * c01(1 - (this.zoom.map - 1) * 1.6) : 0);
      const z = WALL.z + 0.7 + this.pan.x;
      const far = 1.9;
      return { eye: [WALL.x - far, y, z], look: [WALL.x, y, z], fov: lens(far), lean: 0.06, gain: 1.75 };
    }
    if (view === "land") {
      const look = BOARD.at.clone().add(this.focus);
      look.y += 0.018;
      return { eye: look.clone().addScaledVector(LAND_EYE, LAND_FAR).toArray(), look: look.toArray(), fov: lens(LAND_FAR), lean: 0.05, gain: 1.8 };
    }
    // as it comes closer the middle of the picture moves from the ball and its stand to what faces you
    const look = C.clone().add(this.eye === EYES.wide ? WIDE.at.clone().divideScalar(this.zoom.globe) : new Vector3(0, 0.03 / this.zoom.globe, 0));
    return { eye: C.clone().addScaledVector(this.eye, FAR).toArray(), look: look.toArray(), fov: lens(FAR), lean: 0.05, gain: 1.45 };
  }

  /* ── the piece of country ── */

  /** another country on the board, with the stops of the trip through it; null leaves it bare */
  put(d: ReliefData | null, stops: Stop[], colour = STRING) {
    const { h } = this;
    if (this.piece) {
      this.piece.mesh.removeFromParent();
      this.piece.mesh.geometry.dispose();
      this.piece = null;
    }
    if (this.trip) {
      for (const m of [this.trip.thread, this.trip.pins, this.trip.bead]) {
        m.removeFromParent();
        m.geometry.dispose();
      }
      this.trip = null;
    }
    if (this.summit) {
      this.summit.removeFromParent();
      this.summit.geometry.dispose();
      this.summit = null;
    }
    this.focus.set(0, 0, 0);
    this.focusTo.set(0, 0, 0);
    this.zoom.land = this.zoomTo.land = 1;
    this.angle = 0;
    this.stir();
    if (!d) return;
    const long = Math.max(d.W, d.H);
    // as large as the round board takes it
    const size = Math.min(0.36, (BOARD.r * 2 * 0.9 * long) / Math.hypot(d.W, d.H));
    const b = block(d, size, h.small);
    const lit = b.geometry.userData.lit as number[];
    this.light.chest.wash(b.geometry, (i) => lit[i] * 0.37);
    const mesh = new Mesh(b.geometry, this.paint);
    mesh.receiveShadow = false;
    this.board.add(mesh);
    this.piece = { mesh, block: b };
    this.rise = h.calm ? 1 : 0;
    if (stops.length < 2) {
      const flag = new Pile();
      pin(flag, new Matrix4(), "#e2412b", 0.0044, 0.022);
      this.summit = new Mesh(this.light.chest.even(flag.geometry(), 1.9), this.paint);
      this.summit.position.copy(b.summit);
      this.board.add(this.summit);
      return;
    }
    const at = stops.map(([, lon, lat]) => b.at(lat, lon));
    const pins = new Pile();
    at.forEach((p, i) => (i === at.length - 1 && p.distanceTo(at[0]) < 0.001) || pin(pins, mat(p.x, p.y, p.z), i ? "#f7efdc" : "#eab64a", 0.0034, 0.013));
    const points: Vector3[] = [];
    const share = [0];
    for (let i = 1; i < at.length; i++) {
      const [a, c] = [at[i - 1], at[i]];
      const side = new Vector3(c.z - a.z, 0, a.x - c.x).multiplyScalar(i % 2 ? 0.1 : -0.1);
      for (let k = i > 1 ? 1 : 0; k <= 8; k++) {
        const t = k / 8;
        points.push(a.clone().lerp(c, t).addScaledVector(side, 4 * t * (1 - t)).add(new Vector3(0, 0.0095 + 0.012 * 4 * t * (1 - t), 0)));
      }
      share.push(points.length - 1);
    }
    const way = new CatmullRomCurve3(points);
    const g = new TubeGeometry(way, (points.length - 1) * 3, 0.0013, 5);
    tint(g, { color: colour, rough: 0.7 });
    this.light.chest.even(g, 1.9);
    const thread = new Mesh(g, this.paint);
    const heads = new Mesh(this.light.chest.even(pins.geometry(), 1.9), this.paint);
    // whoever makes the trip: a red bead on the thread
    const one = new Pile().add(new SphereGeometry(0.005, 16, 12), { color: "#e2412b", rough: 0.3 });
    const bead = new Mesh(this.light.chest.even(one.geometry(), 1.9), this.paint);
    bead.visible = false;
    this.board.add(thread, heads, bead);
    this.trip = { thread, count: g.index!.count, pins: heads, bead, way, at, share: share.map((v) => v / (points.length - 1)) };
    this.spun = 1;
  }
  /** pull the thread through the stops from the start */
  follow() {
    if (!this.trip) return;
    this.whole();
    this.spun = this.h.calm ? 1 : 0;
    this.spinning = !this.h.calm;
    this.told = 0;
    if (this.h.calm) this.passed?.(null);
    this.stir();
  }
  /** while the trip is followed: each stop as the thread gets to it, then null */
  whenPassed(run: (i: number | null) => void) {
    this.passed = run;
    return () => {
      if (this.passed === run) this.passed = null;
    };
  }
  /** how many stops the thread has reached */
  get reached() {
    return this.trip ? this.trip.share.filter((s) => s <= this.spun + 0.001).length : 0;
  }
  /** close to one stop, or all of them again */
  stop(i: number | null) {
    this.spinning = false;
    this.spun = 1;
    if (i == null || !this.trip) return this.whole();
    this.zoomTo.land = 1.9;
    this.focusTo.copy(this.trip.at[i]).applyQuaternion(this.board.quaternion).multiplyScalar(0.86).setY(0.02);
    if (this.h.calm) {
      this.zoom.land = this.zoomTo.land;
      this.focus.copy(this.focusTo);
    }
    this.stir();
  }
  private turnBoard(a: number) {
    // north away from whoever stands in front of the chest
    this.board.rotation.set(0, -Math.PI / 2 + a, 0);
    this.board.updateMatrix();
  }

  /* ── every frame ── */

  private stir() {
    this.stirred = true;
    this.h.redraw();
  }
  private readonly m = new Matrix4();
  private pose() {
    const tip = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), this.lat * RAD);
    this.ring.quaternion.copy(this.base).multiply(tip);
    this.ball.quaternion.copy(this.ring.quaternion).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -this.lon * RAD));
    this.print.turn.value.copy(new Matrix3().setFromMatrix4(this.m.makeRotationFromQuaternion(this.ball.quaternion))).transpose();
  }

  frame(_now: number, dt: number) {
    let moved = this.stirred;
    this.stirred = false;
    const calm = this.h.calm;
    // nobody at it: it turns slowly, in the pictures the room draws anyway
    if (!this.view && !this.flight) {
      if (!calm) this.lon = wrap(this.lon - dt * 2.4);
      this.lat += (18 - this.lat) * (1 - Math.exp(-1.5 * dt));
    }
    const on = this.view ? 1 : 0;
    if (this.lamp !== on) {
      const by = dt / 0.5;
      this.lamp = calm ? on : on ? Math.min(1, this.lamp + by) : Math.max(0, this.lamp - by);
      this.print.lamp.value = smooth(this.lamp);
      if (this.cards) (this.cards.mesh.material as MeshStandardMaterial).emissiveIntensity = this.print.lamp.value * 0.26;
      moved = true;
    }
    if (this.fly(dt)) moved = true;
    if (!this.held && this.drift.lengthSq() > 0) {
      this.lon = wrap(this.lon + this.drift.x * dt);
      const lat = this.lat + this.drift.y * dt;
      this.lat = Math.max(-78, Math.min(78, lat));
      if (lat !== this.lat) this.drift.y = 0;
      this.drift.multiplyScalar(Math.exp(-2.1 * dt));
      if (this.drift.length() < 1.2) this.drift.set(0, 0);
      moved = true;
    }
    if (this.fading > 0) {
      this.fading = Math.max(0, this.fading - dt * 1.9);
      const g = this.trail?.geometry;
      const n = g?.index?.count ?? 0;
      const from = Math.floor((n * (1 - this.fading)) / 30) * 30;
      g?.setDrawRange(from, n - from);
      if (!this.fading) {
        this.trail?.removeFromParent();
        this.trail?.geometry.dispose();
        this.trail = null;
      }
      moved = true;
    }
    if (!this.flight?.plane && this.pop < 1) {
      this.pop = Math.min(1, this.pop + dt * 2.8);
      moved = true;
    }
    const ease = (v: number, to: number, near: number, rate = 7) => {
      if (v === to) return v;
      moved = true;
      return calm || Math.abs(to - v) < near ? to : v + (to - v) * (1 - Math.exp(-rate * dt));
    };
    if (this.fit && this.view) this.fit = ease(this.fit, this.fits, 0.5, 9);
    const size = this.pop <= 0 ? 0.001 : 1 - (1 - this.pop) ** 3 * Math.cos(this.pop * 9);
    this.mark.scale.setScalar(size / Math.sqrt(this.zoom.globe));
    for (const v of ["globe", "map", "land"] as const) this.zoom[v] = ease(this.zoom[v], this.zoomTo[v], 0.002);
    this.showCards();
    if (!this.held) {
      this.pan.x = ease(this.pan.x, this.aim.x, 0.0004);
      this.pan.y = ease(this.pan.y, this.aim.y, 0.0004);
    }
    this.wallMark.scale.setScalar(1 / Math.sqrt(this.zoom.map));
    for (const k of ["x", "y", "z"] as const) this.focus[k] = ease(this.focus[k], this.focusTo[k], 0.0003);

    if (this.twist && !this.held) {
      this.angle += this.twist * dt;
      this.twist *= Math.exp(-2.3 * dt);
      if (Math.abs(this.twist) < 0.02) this.twist = 0;
      moved = true;
    }
    if (this.rise < 1 && this.view === "land") {
      this.rise = Math.min(1, this.rise + dt / 0.7);
      moved = true;
    }
    if (this.piece) {
      const k = this.rise >= 1 ? 1 : 1 - (1 - this.rise) ** 3 * Math.cos(this.rise * 6);
      this.piece.mesh.scale.set(1, Math.max(0.02, k), 1);
    }
    if (this.trip) {
      if (this.spinning && this.rise >= 1) {
        this.spun = Math.min(1, this.spun + dt / Math.min(3.6, 0.7 * this.trip.at.length));
        if (this.spun >= 1) this.spinning = false;
        const n = this.reached;
        if (n !== this.told) this.passed?.((this.told = n) - 1);
        if (!this.spinning) this.passed?.(null);
        moved = true;
      }
      this.trip.bead.visible = this.spinning && this.rise >= 1;
      if (this.trip.bead.visible) this.trip.way.getPoint(this.spun, this.trip.bead.position);
      this.trip.thread.visible = this.trip.pins.visible = this.rise > 0.75;
      this.trip.thread.geometry.setDrawRange(0, Math.floor((this.trip.count * this.spun) / 30) * 30);
    }
    this.turnBoard(this.angle);
    this.pose();
    return moved;
  }

  /* ── where things are in the window ── */

  private readonly v = new Vector3();
  private seen(p: Vector3): [number, number] {
    const v = this.v.copy(p).project(this.h.camera);
    return [((v.x + 1) / 2) * this.W, ((1 - v.y) / 2) * this.H];
  }
  /** the heads of the pins that can be seen, on what's open now */
  spots(): Spot[] {
    if (this.view === "map")
      return this.places.map((p) => {
        const [x, y] = this.seen(this.pinned(p.lat, p.lon).add(new Vector3(-0.024, 0.005, 0)));
        return { id: p.id, x, y, on: true };
      });
    if (this.view === "land") {
      const up = this.rise > 0.9;
      if (this.summit) {
        const [x, y] = this.seen(this.summit.position.clone().add(new Vector3(0, 0.022, 0)).applyQuaternion(this.board.quaternion).add(BOARD.at));
        return [{ id: "top", x, y, on: up }];
      }
      return (this.trip?.at ?? []).map((p, i) => {
        const [x, y] = this.seen(p.clone().add(new Vector3(0, 0.0135, 0)).applyQuaternion(this.board.quaternion).add(BOARD.at));
        return { id: String(i), x, y, on: up && i < this.reached };
      });
    }
    const eye = this.h.camera.position.clone().sub(C).normalize();
    return this.places.map((p) => {
      const n = onBall(p.lat, p.lon).applyQuaternion(this.ball.quaternion);
      const [x, y] = this.seen(n.clone().multiplyScalar(R + 0.022).add(C));
      // over the edge of the ball, or down behind the wooden ring
      return { id: p.id, x, y, on: n.dot(eye) > 0.24 && (n.y > -0.04 || n.y < -0.5) };
    });
  }
  /** the postcard under a finger */
  card(x: number, y: number): string | null {
    if (this.view !== "map" || !this.cards) return null;
    const s = this.scale * this.zoom.map;
    const i = this.cards.at.findIndex((p) => {
      const [a, b] = this.seen(p);
      return Math.abs(a - x) < Math.max(24, 0.115 * s) && Math.abs(b - y) < Math.max(24, 0.085 * s);
    });
    return i < 0 ? null : this.cards.ids[i];
  }

  /** what else of the corner is under a finger: the map or the board, seen past the globe */
  behind(x: number, y: number): View | null {
    if (this.view !== "globe") return null;
    const eye = this.h.camera.position;
    const d = new Vector3((x / this.W) * 2 - 1, 1 - (y / this.H) * 2, 0.5).unproject(this.h.camera).sub(eye).normalize();
    const to = C.clone().sub(eye);
    const near = to.dot(d);
    // (the wooden ring counts as the globe)
    if (to.addScaledVector(d, -near).length() < R + 0.05) return null;
    const p = d.clone().multiplyScalar((WALL.x - eye.x) / d.x).add(eye);
    const [u, v] = [p.z - WALL.z, p.y - WALL.y];
    if (d.x > 0 && u > 0 && u < SHEET.w && v > 0 && v < SHEET.h) return "map";
    if (d.y >= 0) return null;
    p.copy(d).multiplyScalar((BOARD.at.y - eye.y) / d.y).add(eye);
    return Math.hypot(p.x - BOARD.at.x, p.z - BOARD.at.z) < BOARD.r * 1.25 ? "land" : null;
  }

  dispose() {
    this.endFlight();
    this.put(null, []);
    this.takeCards();
    this.pins.forEach((m) => m.geometry.dispose());
    this.made.forEach((x) => x.dispose());
    this.soft.dispose();
    this.glow.dispose();
    this.print.dispose();
  }
}

/** a sheet of paper folded into a dart, its nose along -z */
function dart() {
  const g = new BufferGeometry();
  const [n, w, l, d] = [-0.03, 0.021, 0.022, -0.009];
  const nose = [0, 0, n];
  const tris = [
    [nose, [-w, 0.004, l], [-0.0025, 0, l]],
    [nose, [0.0025, 0, l], [w, 0.004, l]],
    [nose, [-0.0025, 0, l], [0, d, l]],
    [nose, [0, d, l], [0.0025, 0, l]],
  ];
  const both = tris.flatMap((t) => [...t, t[0], t[2], t[1]]).flat();
  g.setAttribute("position", new BufferAttribute(Float32Array.from(both), 3));
  g.computeVertexNormals();
  return g;
}
/** the shortest way over the ball, between two directions */
function slerp(a: Vector3, b: Vector3, t: number) {
  const w = a.angleTo(b);
  if (w < 1e-5) return b.clone();
  return a.clone().multiplyScalar(Math.sin((1 - t) * w) / Math.sin(w)).addScaledVector(b, Math.sin(t * w) / Math.sin(w));
}
/** seen from inside */
function flip(g: BufferGeometry) {
  for (const name of ["position", "normal"]) {
    const a = g.getAttribute(name);
    const v = [new Vector3(), new Vector3(), new Vector3()];
    for (let i = 0; i < a.count; i += 3) {
      v.forEach((x, k) => x.fromBufferAttribute(a, i + k));
      [0, 2, 1].forEach((k, j) => a.setXYZ(i + j, v[k].x, v[k].y, v[k].z));
    }
    if (name === "normal") for (let i = 0; i < a.count; i++) a.setXYZ(i, -a.getX(i), -a.getY(i), -a.getZ(i));
  }
}
/** wood along the long side of each face, at the scale of the desk's */
function grain(g: BufferGeometry) {
  const [p, n, uv] = ["position", "normal", "uv"].map((k) => g.getAttribute(k));
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const [ax, ay] = [Math.abs(n.getX(i)), Math.abs(n.getY(i))];
    // seen from above: along z; from the front: along z; from the side: up
    if (ay > 0.5) uv.setXY(i, x * 0.75, z * 0.75);
    else if (ax > 0.5) uv.setXY(i, y * 0.75, z * 0.75);
    else uv.setXY(i, x * 0.75, y * 0.75);
  }
}

/** the one there is, or will be */
let coming: Promise<World> | null = null;
let of: Host | null = null;
export function worldOf(fix: <F extends Fixture>(name: string, make: (h: Host) => F) => F): Promise<World> {
  // the room keeps what `fix` gives it; this holds the place until the pictures are in
  const slot = fix("atlas", (h) => {
    const s: Fixture & { host: Host; it: World | null } = {
      host: h,
      it: null,
      frame: (now, dt) => s.it?.frame(now, dt) ?? false,
      dispose: () => {
        s.it?.dispose();
        coming = null;
      },
    };
    return s;
  });
  if (!coming || of !== slot.host) {
    of = slot.host;
    coming = World.make(slot.host).then((w) => (slot.it = w));
  }
  return coming;
}
