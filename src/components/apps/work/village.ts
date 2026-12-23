import { Color, Group, Mesh, Raycaster, Vector2, Vector3 } from "three";
import { blank, Columns, type Field } from "@/components/room/columns";
import { CUBE, cubeMaterial, Cubes } from "@/components/room/cubes";
import { smooth } from "@/components/room/ease";
import type { Fixture, Host } from "@/components/room/fixture";
import type { Perch } from "@/components/room/room";
import { HOME, PX, RUG, TOP, wool } from "@/components/room/rug";
import { LANDMARKS, type Landmark, type Moving } from "./landmarks";

/**
 * The rug rises in three steps, like a stand, and every project has its own
 * building on it. The chosen one grows and is lit while the others step back,
 * and Poupie goes and stands next to it.
 */

/** next to the size they were drawn at: in the row, and when chosen */
const SMALL = 0.62;
const TALL = 1.06;
/** a step of the stand (m), and the plot a building stands on, in pixels of the rug */
const STEP = 0.15;
const PLOT = 13;
/** the middles of the plots, in pixels of the rug: the stool with the coffee stands where the last row would begin */
const ROWS = [
  { j: 58, at: [11, 31.5, 52, 72.5, 93], step: 0 },
  { j: 36, at: [11, 31.5, 52, 72.5, 93], step: 1 },
  { j: 13, at: [33, 53, 73, 93], step: 2 },
] as const;
const LEAP = 0.42;
/** next to her usual size: nobody looks at a building behind a giant */
const PAWS = 0.56;

export type Lot = { name: string };
type Plot = {
  name: string;
  x: number;
  y: number;
  z: number;
  /** 0 to 1: chosen, and pointed at */
  picked: number;
  near: number;
  size: number;
  group: Group;
  parts: { moving: Moving; o: Mesh }[];
  m: ReturnType<typeof cubeMaterial>;
  hit: number;
};

const PALE = new Color("#f0e2c6");

export class Village implements Fixture {
  private readonly ground: Columns;
  private plots: Plot[] = [];
  private field: Field;
  private up = false;
  private t = 0;
  private live = false;
  private clock = 0;
  private chosen = -1;
  private near = -1;
  private readonly from = new Vector3(HOME.x, HOME.y, HOME.z);
  private readonly to = this.from.clone();
  private readonly paws = this.from.clone();
  private sizes: [number, number] = [1, 1];
  private size = 1;
  private leap = 1;
  private lasts = LEAP;
  private turn = -0.3;
  private turned = -0.3;
  private landed = 9;
  private landing = false;
  private readonly ray = new Raycaster();
  /** the place it gave Poupie last: another scene may have taken over since */
  private mine: Perch | null = null;

  constructor(
    private readonly host: Host,
    private readonly dog: { perch: Perch | null; readonly evening: number }
  ) {
    this.ground = new Columns(host, { key: "village" });
    this.field = this.ground.rug;
  }

  /** the projects, the most important first: they fill the stand from the front */
  fill(lots: Lot[]) {
    this.clear();
    const f = blank();
    f.paint.set(this.ground.rug.paint);
    for (let j = 0; j < RUG.py; j++) {
      const step = j < 24 ? 2 : j < 47 ? 1 : 0;
      for (let i = 0; i < RUG.px; i++) f.high[j * RUG.px + i] = step * STEP;
    }
    const spots = ROWS.flatMap((r) => {
      // from the middle outwards
      return [...r.at].sort((a, b) => Math.abs(a - 52) - Math.abs(b - 52)).map((i) => ({ i, j: r.j, step: r.step }));
    });
    const rug = wool(this.host);
    lots = [...lots].sort((a, b) => +!LANDMARKS[a.name.toLowerCase()] - +!LANDMARKS[b.name.toLowerCase()]);
    this.plots = lots.slice(0, spots.length).map(({ name }, n) => {
      const s = spots[n];
      const [i0, j0] = [Math.round(s.i - PLOT / 2), Math.round(s.j - PLOT / 2)];
      for (let j = 0; j < PLOT; j++)
        for (let i = 0; i < PLOT; i++) {
          const at = (j0 + j) * RUG.px + i0 + i;
          if (i0 + i < 0 || i0 + i >= RUG.px) continue;
          f.high[at] += PX * 0.5;
          PALE.toArray(f.paint, at * 3);
        }
      const [x, z] = [RUG.x + (i0 + PLOT / 2 - RUG.px / 2) * PX, RUG.z + (j0 + PLOT / 2 - RUG.py / 2) * PX];
      const m = cubeMaterial(this.host, rug);
      const group = new Group();
      group.position.set(x, TOP + s.step * STEP + PX * 0.5, z);
      group.visible = false;
      this.host.scene.add(group);
      return { name, x, y: group.position.y, z, picked: 0, near: 0, size: 0, group, parts: [], m, hit: 0 };
    });
    this.field = f;
    this.building = this.plots.map((_, n) => n);
    this.live = true;
    this.host.redraw();
  }
  /** the ones still to be put together: one a frame, so nothing stutters */
  private building: number[] = [];
  private build(n: number) {
    const p = this.plots[n];
    const make = LANDMARKS[p.name.toLowerCase()];
    if (!make) return;
    const l: Landmark = make();
    const cast = (c: Cubes) => Object.assign(new Mesh(c.geometry(), p.m), { castShadow: true, receiveShadow: true });
    p.group.add(cast(l.still));
    p.parts = l.moving.map((moving) => {
      const o = cast(moving.cubes);
      p.group.add(o);
      return { moving, o };
    });
  }

  show(on: boolean) {
    if (on === this.up) return;
    this.up = on;
    this.t = this.host.calm ? 9 : 0;
    this.live = true;
    if (on) {
      this.chosen = -1;
      this.ground.become(this.field, HOME);
      this.hop(HOME.x, TOP + STEP, HOME.z, PAWS, 0.6);
    } else {
      this.ground.become(this.ground.rug, this.paws);
      this.hop(HOME.x, HOME.y, HOME.z, 1, 0.6);
    }
    this.host.redraw();
  }

  /** Poupie goes and stands next to this one */
  choose(name: string) {
    const i = this.plots.findIndex((l) => l.name === name);
    if (i === this.chosen) return;
    this.chosen = i;
    this.live = true;
    const p = this.plots[i];
    if (p) {
      // on the side where there is room, looking at it and at you
      const side = p.x > RUG.x ? -1 : 1;
      this.hop(p.x + side * 0.3, p.y - PX * 0.5, p.z + 0.08, PAWS);
      this.after = side * -0.45;
    }
    this.host.redraw();
  }
  private after = 0;
  hover(name: string) {
    const i = this.plots.findIndex((l) => l.name === name);
    if (i === this.near) return;
    this.near = i;
    this.live = true;
    this.host.redraw();
  }
  private hop(x: number, y: number, z: number, size: number, lasts = 0) {
    this.from.copy(this.paws);
    this.to.set(x, y, z);
    this.sizes = [this.size, size];
    const far = this.from.distanceTo(this.to);
    this.lasts = lasts || LEAP + far * 0.16;
    this.leap = this.host.calm ? 1 : 0;
    this.landing = true;
    if (far > 0.05) this.turn = Math.max(-0.8, Math.min(0.8, Math.atan2(x - this.from.x, 0.6)));
    if (!this.host.calm) return;
    this.paws.copy(this.to);
    this.size = size;
  }

  /** which project is under this point of the window (−1 to 1) */
  at(x: number, y: number): string {
    this.ray.setFromCamera(new Vector2(x, y), this.host.camera);
    const hit = this.ray.intersectObjects(this.plots.map((p) => p.group), true)[0];
    if (!hit) return "";
    let o = hit.object;
    while (o.parent && !this.plots.some((p) => p.group === o)) o = o.parent as typeof o;
    return this.plots.find((p) => p.group === o)?.name ?? "";
  }
  /** the box round a project's building, for `room.rect` */
  box(name: string): readonly number[] | null {
    const p = this.plots.find((l) => l.name === name);
    if (!p) return null;
    const s = Math.max(SMALL, p.size) * CUBE;
    return [p.x - 13 * s, p.y, p.z - 9 * s, p.x + 13 * s, p.y + 36 * s, p.z + 9 * s];
  }

  frame(_now: number, dt: number) {
    if (!this.ground.mesh.visible) return false;
    const calm = this.host.calm;
    this.t += dt;
    this.ground.frame(dt);
    const next = this.building.shift();
    if (next != null) {
      this.build(next);
      if (calm) this.building.splice(0).forEach((n) => this.build(n));
      this.live = true;
    }
    if (this.leap < 1) {
      this.leap = Math.min(1, this.leap + dt / this.lasts);
      const k = this.leap;
      this.paws.lerpVectors(this.from, this.to, smooth(k));
      this.paws.y = this.from.y + (this.to.y - this.from.y) * smooth(k) + (0.16 + this.from.distanceTo(this.to) * 0.26) * 4 * k * (1 - k);
      this.size = this.sizes[0] + (this.sizes[1] - this.sizes[0]) * smooth(k);
    }
    if (this.leap >= 1 && this.landing) {
      this.landing = false;
      this.landed = 0;
    }
    this.landed += dt;
    if (this.leap >= 1 && this.landed > 0.25) this.turn = this.chosen >= 0 ? this.after : -0.2;
    this.turned += (this.turn - this.turned) * (calm ? 1 : 1 - Math.exp(-7 * dt));
    const squash = this.leap < 1 ? 1 + 0.1 * Math.sin(this.leap * Math.PI) : 1 - 0.16 * Math.exp(-this.landed * 13) * Math.cos(this.landed * 22);
    if (this.up || this.dog.perch === this.mine) this.dog.perch = this.mine = { x: this.paws.x, y: this.paws.y, z: this.paws.z, turn: this.turned, squash, size: this.size };

    if (!calm) this.clock += dt;
    const ease = (v: number, to: number, rate: number) => (calm || Math.abs(to - v) < 0.002 ? to : v + (to - v) * (1 - Math.exp(-rate * dt)));
    const night = this.dog.evening;
    this.plots.forEach((p, n) => {
      p.picked = ease(p.picked, +(n === this.chosen), 9);
      p.near = ease(p.near, +(n === this.near && n !== this.chosen), 14);
      // they pop up once the ground under them has settled, from the middle outwards
      let rise = 1;
      if (!calm) {
        const e = this.up ? (this.t - 0.72 - Math.hypot(p.x - HOME.x, p.z - HOME.z) * 0.42) / 0.5 : 1 - this.t / 0.22;
        rise = e <= 0 ? 0 : this.up ? 1 - Math.exp(-5.2 * e) * Math.cos(7.5 * e) : Math.min(1, e);
      } else rise = +this.up;
      p.size = (SMALL + (TALL - SMALL) * p.picked + 0.07 * p.near) * rise;
      p.group.visible = p.size > 0.01 && p.parts != null;
      p.group.scale.setScalar(Math.max(0.001, p.size));
      p.group.position.y = p.y + p.near * 0.02;
      // the others step back into the shade
      const away = this.chosen >= 0 ? 1 - Math.max(p.picked, p.near) : 0;
      p.m.color.setScalar(1.22 + 0.2 * p.picked - 0.42 * away);
      p.m.lamp.value = (0.55 + 0.75 * night) * (1 - 0.55 * away) * (1 + 0.5 * p.picked);
      for (const { moving, o } of p.parts) {
        o.position.set(moving.at[0] * CUBE, moving.at[1] * CUBE, moving.at[2] * CUBE);
        moving.move(o, this.clock);
      }
    });
    this.host.gl.shadowMap.needsUpdate = true;
    if (!this.up && this.ground.settled && this.leap >= 1) {
      this.ground.mesh.visible = false;
      for (const p of this.plots) p.group.visible = false;
      if (this.dog.perch === this.mine) this.dog.perch = null;
      this.live = true;
    }
    const moves = !calm || this.live;
    this.live = false;
    return moves;
  }

  private clear() {
    for (const p of this.plots) {
      p.group.removeFromParent();
      p.group.traverse((o) => (o as Mesh).geometry?.dispose());
      p.m.dispose();
    }
    this.plots = [];
    this.building = [];
  }
  dispose() {
    this.clear();
    this.ground.dispose();
  }
}
