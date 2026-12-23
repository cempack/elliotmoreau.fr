import type { PlaceRow } from "@/lib/content";
import type { ReliefData } from "../relief/load";
import { overview, terrain, type Stop } from "../terrain";
import { onSheet, SHEET, type Spot, type Stage, type View, type Zone } from "./sheet";

/**
 * Atlas without the room (no WebGL, or `?room=off`): the wall map as a
 * picture that can be brought closer, and the relief as a drawing. It
 * answers to the same hand as the real things.
 */
export class Flat implements Stage {
  private view: View = "map";
  private zone: Zone = { x: 0, y: 0, w: 1, h: 1 };
  private readonly at = { x: 0, y: 0, zoom: 1 };
  private places: PlaceRow[] = [];
  private data: ReliefData | null = null;
  private stops: Stop[] = [];
  private near: number | null = null;
  private angle = 0.32;
  private pending = 0;
  private points: { x: number; y: number }[] = [];
  private moved: (() => void) | null = null;

  constructor(
    private readonly box: HTMLElement,
    private readonly chart: HTMLElement,
    private readonly canvas: HTMLCanvasElement
  ) {}

  /** somebody lays names over this: tells them when it moves */
  onMove(run: () => void) {
    this.moved = run;
    run();
    return () => {
      if (this.moved === run) this.moved = null;
    };
  }
  fill(places: PlaceRow[]) {
    this.places = places;
    this.lay();
  }
  open(view: View, zone: Zone) {
    this.view = view === "land" ? "land" : "map";
    this.zone = zone;
    this.lay();
  }
  close() {}
  private get width() {
    return Math.min(this.zone.w, (this.zone.h * SHEET.w) / SHEET.h);
  }
  private fence() {
    const k = 1 - 1 / this.at.zoom;
    this.at.x = Math.max(-0.5 * SHEET.w * k, Math.min(0.5 * SHEET.w * k, this.at.x));
    this.at.y = Math.max(-0.5 * SHEET.h * k, Math.min(0.5 * SHEET.h * k, this.at.y));
  }
  private lay() {
    if (this.view === "map") {
      const w = this.width;
      this.box.style.width = `${w}px`;
      this.box.style.height = `${(w * SHEET.h) / SHEET.w}px`;
      this.fence();
      const k = w / SHEET.w;
      // (pins and strings are as thick from close by as from afar)
      this.chart.style.setProperty("--near", String(this.at.zoom));
      this.chart.style.transform = `scale(${this.at.zoom}) translate(${-this.at.x * k}px, ${this.at.y * k}px)`;
    } else {
      cancelAnimationFrame(this.pending);
      this.pending = requestAnimationFrame(() => this.draw());
    }
    this.moved?.();
  }
  private draw() {
    if (this.view !== "land") return;
    const { w, h } = this.zone;
    const ratio = Math.min(1, Math.sqrt(420000 / (w * h)));
    const [W, H] = [Math.round(w * ratio), Math.round(h * ratio)];
    this.canvas.width = W;
    this.canvas.height = H;
    if (!this.data) return;
    const camera = this.near == null ? overview : { stop: this.near, focus: 1, zoom: 1.9 };
    // (the drawing leaves its left side for a title on wide pictures; here it has the whole of it)
    const m = terrain(this.data, this.stops, W, H, this.angle, camera, ratio, undefined, true);
    m.draw(this.canvas.getContext("2d")!);
    this.points = m.points.map((p) => ({ x: p.x / ratio, y: p.y / ratio }));
    this.moved?.();
  }
  choose(id: string) {
    const p = this.places.find((x) => x.id === id);
    if (!p) return;
    const home = this.places.find((x) => x.home) ?? p;
    const [a, b] = [onSheet(p.lat, p.lon), onSheet(home.lat, home.lon)];
    this.at.zoom = Math.max(1, Math.min(this.zone.w < 520 ? 3.2 : 2, 1.02 / Math.max(0.12, Math.abs(a[0] - b[0]) + 0.16)));
    this.at.x = (a[0] + b[0]) / 2 - SHEET.w / 2;
    this.at.y = (a[1] + b[1]) / 2 - SHEET.h / 2;
    this.lay();
  }
  put(d: ReliefData | null, stops: Stop[]) {
    clearInterval(this.walk);
    this.data = d;
    this.stops = stops;
    this.near = null;
    this.angle = 0.32;
    this.points = [];
    this.lay();
  }
  grab() {
    this.chart.dataset.held = "";
  }
  drag(dx: number, dy: number) {
    if (this.view === "land") this.angle += dx * 0.006;
    else {
      const k = (this.width / SHEET.w) * this.at.zoom;
      this.at.x -= dx / k;
      this.at.y += dy / k;
    }
    this.lay();
  }
  toss() {
    delete this.chart.dataset.held;
  }
  nearer(by: number) {
    if (this.view === "land") return;
    this.at.zoom = Math.max(1, Math.min(4, this.at.zoom * by));
    this.lay();
  }
  whole() {
    if (this.view === "land") this.near = null;
    else Object.assign(this.at, { x: 0, y: 0, zoom: 1 });
    this.lay();
  }
  zoomed(v: View) {
    return v === "land" ? (this.near == null ? 1 : 1.9) : this.at.zoom;
  }
  spots(): Spot[] {
    const { x, y, w, h } = this.zone;
    if (this.view === "land") return this.points.map((p, i) => ({ id: String(i), x: x + p.x, y: y + p.y, on: true }));
    const k = (this.width / SHEET.w) * this.at.zoom;
    const half = [this.width / 2, ((this.width / SHEET.w) * SHEET.h) / 2];
    return this.places.map((p) => {
      const [u, v] = onSheet(p.lat, p.lon);
      const [dx, dy] = [(u - SHEET.w / 2 - this.at.x) * k, -(v - SHEET.h / 2 - this.at.y) * k];
      return { id: p.id, x: x + w / 2 + dx, y: y + h / 2 + dy, on: Math.abs(dx) < half[0] - 4 && Math.abs(dy) < half[1] - 4 };
    });
  }
  card() {
    return null;
  }
  behind() {
    return null;
  }
  stop(i: number | null) {
    clearInterval(this.walk);
    this.near = i;
    this.lay();
  }
  private passed: ((i: number | null) => void) | null = null;
  private walk = 0;
  whenPassed(run: (i: number | null) => void) {
    this.passed = run;
    return () => {
      clearInterval(this.walk);
      if (this.passed === run) this.passed = null;
    };
  }
  /** from stop to stop, a moment at each */
  follow() {
    clearInterval(this.walk);
    let i = 0;
    const next = () => {
      const at = i < this.stops.length ? i++ : null;
      if (at == null) clearInterval(this.walk);
      this.near = at;
      this.lay();
      this.passed?.(at);
    };
    next();
    this.walk = window.setInterval(next, 1100);
  }
  get reached() {
    return this.stops.length;
  }
}
