import * as THREE from "three";
import type { RepoInfo } from "@/lib/github";
import type { AppId } from "../os/apps";
import { skyLight } from "../os/wallpaper/light";
import { ISLAND, ISLAND_SHOT, island, type Island } from "./island";
import { balcony, BALCONY_SHOT, stall, STALL_SHOT, TABLE_SHOT, terrace, type Volume } from "./sets";
import { nameSign } from "./sign";
import { EAST, WEST } from "./toulouse";
import { balloon, BALLOON, barge, gulls, traffic, type Cargo } from "./traffic";
import { World, type Actor, type Shot } from "./world";

/**
 * The city as the site uses it: one place per app, the sets that stand in
 * them, and what each app may tell its own.
 */

export type { Cargo, Volume };
export type Hit = { kind: string; name: string };
type Set3D = Exclude<AppId, "admin">;

const HOME: Shot = { eye: [-4, 13, 92], look: [16, 23, -150], fov: 44, tall: { eye: [-4, 15, 92], look: [14, 21, -150], fov: 62 } };
/** up through the clouds */
const HIGH: Shot = { eye: [0, 330, 40], look: [10, 250, -240], fov: 48 };
const SHOTS: Record<Set3D, Shot> = { home: HOME, work: ISLAND_SHOT, writing: STALL_SHOT, now: BALCONY_SHOT, contact: TABLE_SHOT, atlas: HIGH };
const SHADE: Record<Set3D, [number, number, number]> = {
  home: [0, -40, 200],
  work: [ISLAND.x, ISLAND.z - 10, 78],
  writing: [EAST, 40, 62],
  now: [EAST + 10, 56, 62],
  contact: [WEST, 20, 62],
  atlas: [0, -40, 200],
};
/** which way each place lies from the bridge, for a glance on the Dock's hover */
const TOWARD: Record<Set3D, [number, number]> = { home: [0, 0], work: [0.2, 1.6], writing: [-1.7, 0.2], now: [-1.5, 1.1], contact: [1.7, 0.2], atlas: [0.6, 2.4] };

export class City {
  private world: World;
  private place: Set3D = "home";
  private island: Island | null = null;
  private stall: ReturnType<typeof stall> | null = null;
  private balcony: ReturnType<typeof balcony>;
  private terrace: ReturnType<typeof terrace>;
  private barge: ReturnType<typeof barge>;
  private balloon: Actor;
  private drop: { island?: () => void; stall?: () => void } = {};
  private cargo: Cargo[] = [];
  private turn = 0;
  private tracked = new Map<HTMLElement, string>();
  private cell = 3;
  private rising = 0;
  private leanBase: [number, number] = [0, 0];
  private pointer: [number, number] = [0, 0];
  /** something changed that a still picture needs to show */
  stale = true;
  private heard: ((c: Cargo | null) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, first: AppId, still: boolean, tall: boolean) {
    this.place = first === "admin" ? "home" : first;
    this.world = new World(canvas, SHOTS[this.place]);
    this.world.still = still;
    this.world.veil = this.place === "atlas" ? 1 : 0;
    this.rising = this.world.veil;
    nameSign(this.world, "Elliot Moreau", tall).then((a) => {
      this.world.add(a);
      this.stale = true;
    });
    this.world.add(traffic(this.world));
    this.world.add(gulls(this.world));
    this.world.add((this.balloon = balloon(this.world)));
    this.barge = barge(
      this.world,
      () => this.cargo[this.turn % Math.max(1, this.cargo.length)] ?? null,
      () => {
        this.turn++;
        this.heard?.(this.aboard);
      }
    );
    this.world.add(this.barge.actor);
    this.balcony = balcony(this.world);
    this.world.add(this.balcony.actor);
    this.terrace = terrace(this.world);
    this.world.add(this.terrace.actor);
    this.dress(this.place);
    this.world.shade(...SHADE[this.place]);
  }

  /** only the set the camera is at (or heading for) stands; the rest would block its view */
  private dress(place: Set3D) {
    if (this.island) this.island.actor.group.visible = place === "work";
    if (this.stall) this.stall.actor.group.visible = place === "writing";
    this.balcony.actor.group.visible = place === "now";
    this.terrace.actor.group.visible = place === "contact";
    this.barge.actor.group.visible = place !== "atlas";
  }

  size(W: number, H: number, cell: number) {
    this.cell = cell;
    this.world.size(W, H);
    this.stale = true;
  }

  light(ms: number) {
    this.world.light(skyLight(ms));
    this.stale = true;
  }

  weather(cover: number, rain: number, fog: number, wind: number) {
    this.world.weather(cover, rain, fog, wind);
    this.stale = true;
  }

  async go(app: AppId, cut = false) {
    const place = app === "admin" ? this.place : app;
    const was = this.place;
    this.place = place;
    this.glance(null);
    this.stale = true;
    if (was === place && !cut) return;
    this.dress(place);
    this.world.shade(...SHADE[place]);
    await this.world.go(SHOTS[place], place === "atlas" || was === "atlas" ? 1.5 : 1.35, cut);
  }

  get at() {
    return this.place;
  }

  /** the Dock points somewhere: the camera leans that way */
  glance(app: AppId | null) {
    this.leanBase = app && app !== "admin" && this.place === "home" ? TOWARD[app] : [0, 0];
    this.lean();
  }
  /** the pointer, −1…1 */
  point(x: number, y: number) {
    this.pointer = [x, y];
    this.lean();
  }
  private lean() {
    this.world.leanTo(this.leanBase[0] + this.pointer[0], this.leanBase[1] + this.pointer[1]);
  }

  /* ── what the apps say to their places ── */

  repos(list: RepoInfo[]) {
    this.drop.island?.();
    this.island = island(this.world, list);
    this.drop.island = this.world.add(this.island.actor);
    this.dress(this.place);
    this.world.shadows();
    this.stale = true;
  }
  repo(name: string) {
    this.island?.choose(name);
    if (this.place === "work") this.world.go((name && this.island?.shot(name)) || ISLAND_SHOT, 1.1);
    this.stale = true;
  }
  /** raises one without going to it */
  hint(name: string) {
    this.island?.choose(name);
    this.stale = true;
  }
  sift(names: Set<string> | null) {
    this.island?.filter(names);
    this.stale = true;
  }
  books(list: Volume[]) {
    this.drop.stall?.();
    this.stall = stall(this.world, list);
    this.drop.stall = this.world.add(this.stall.actor);
    this.dress(this.place);
    this.world.shadows();
    this.stale = true;
  }
  book(slug: string) {
    this.stall?.choose(slug);
    this.stale = true;
  }
  record(playing: boolean, cover: string | null) {
    this.balcony.play(playing);
    this.balcony.sleeve(cover);
    this.stale = true;
  }
  type(lines: string[]) {
    this.terrace.type(lines);
    this.stale = true;
  }
  post() {
    this.terrace.post();
  }
  load(list: Cargo[]) {
    this.cargo = list;
    this.heard?.(this.aboard);
    this.stale = true;
  }
  get aboard() {
    return this.cargo[this.turn % Math.max(1, this.cargo.length)] ?? null;
  }
  /** told each time another cargo sets out */
  onCargo(tell: (c: Cargo | null) => void) {
    this.heard = tell;
    return () => void (this.heard = null);
  }
  hold(on: boolean) {
    this.barge.hold(on);
  }

  /* ── pointing ── */

  /** what is under a point of the page */
  pick(x: number, y: number): Hit | null {
    const hit = this.world.pick((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2);
    for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) if (o.userData.kind) return { kind: o.userData.kind, name: o.userData.name ?? "" };
    return null;
  }

  /** keep an element over something in the city: "barge", "balloon", "repo:name" */
  track(el: HTMLElement, what: string) {
    this.tracked.set(el, what);
    this.follow();
    return () => void this.tracked.delete(el);
  }
  private box(what: string): [THREE.Vector3, THREE.Vector3] | null {
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    if (what === "barge") {
      const p = this.barge.actor.group.position;
      return [v(p.x - 28, 10, p.z), v(p.x + 30, -2, p.z)];
    }
    if (what === "balloon") {
      const p = this.balloon.group.position;
      return [v(p.x - 12, p.y + 14, BALLOON.z), v(p.x + 12, p.y - 22, BALLOON.z)];
    }
    if (what.startsWith("repo:")) {
      const p = this.island?.top(what.slice(5));
      return p ? [p, p] : null;
    }
    return null;
  }
  private follow() {
    for (const [el, what] of this.tracked) {
      const b = this.box(what);
      const p = b && this.world.place(b[0]), q = b && this.world.place(b[1]);
      const show = !!p && !!q && this.rising < 0.2;
      el.style.visibility = show ? "" : "hidden";
      if (!show) continue;
      const snap = (n: number) => Math.round(n / this.cell) * this.cell;
      el.style.transform = `translate(${snap(p.x * window.innerWidth)}px, ${snap(p.y * window.innerHeight)}px)`;
      if (q.x > p.x) {
        el.style.width = `${snap((q.x - p.x) * window.innerWidth)}px`;
        el.style.height = `${snap((q.y - p.y) * window.innerHeight)}px`;
      }
    }
  }

  sun(elevation: number, azimuth: number) {
    return this.world.onSky(elevation, azimuth);
  }
  get sunSize() {
    return this.world.sunSize;
  }

  /** needs every frame the screen has */
  get busy() {
    return this.world.moving || (this.place === "atlas" ? this.rising < 1 : this.rising > 0);
  }
  /** nothing of it can be seen */
  get hidden() {
    return this.place === "atlas" && this.rising >= 1 && !this.stale;
  }

  frame(ms: number, dt: number) {
    const want = this.place === "atlas" ? 1 : 0;
    const step = this.world.still ? 1 : dt / (want ? 1.3 : 0.9);
    this.rising = want > this.rising ? Math.min(1, this.rising + step) : Math.max(0, this.rising - step);
    this.world.veil = this.rising;
    if (!this.world.frame(ms, dt)) return false;
    this.follow();
    this.stale = false;
    return true;
  }

  dispose() {
    this.world.dispose();
  }
}
