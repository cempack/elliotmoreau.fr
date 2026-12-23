/** the picture of the city, in its own pixels; the island goes from one `edge` to the other, down to `foot` */
export const VIEW = { w: 1280, h: 760, edge: 42, foot: 754 };

type Ends = [number, number];

/**
 * A picture bigger than its frame: drag it, pinch it, or let it slide to
 * what was chosen (`show`). It never leaves the frame empty, gives a little
 * past its end and springs back.
 */
export class View {
  private x = 0;
  private y = 0;
  private s = 0;
  private w = 0;
  private h = 0;
  /** all of it in the frame, and how close it starts */
  private fit = 1;
  private rest = 1;
  /** the words over its top left corner, on a phone as wide as the picture */
  private words = 0;
  private goal: [number, number] | null = null;
  private readonly hands = new Map<number, { x: number; y: number }>();
  private dragging = false;
  private dragged = false;
  private vx = 0;
  private vy = 0;
  private last = 0;
  private readonly stop = new AbortController();
  private readonly watch: ResizeObserver;

  constructor(
    private readonly frame: HTMLElement,
    private readonly plane: HTMLElement,
    /** where the picture starts, from the top */
    private readonly roof: number,
    /** no sliding: straight there */
    private readonly still: boolean
  ) {
    const on = { signal: this.stop.signal };
    this.watch = new ResizeObserver(() => this.measure());
    this.watch.observe(frame);
    frame.addEventListener("pointerdown", (e) => this.down(e), on);
    frame.addEventListener("pointermove", (e) => this.move(e), on);
    frame.addEventListener("pointerup", (e) => this.up(e), on);
    frame.addEventListener("pointercancel", (e) => this.up(e), on);
    // letting go after a drag chooses nothing
    frame.addEventListener(
      "click",
      (e) => {
        if (!this.dragged) return;
        this.dragged = false;
        e.preventDefault();
        e.stopPropagation();
      },
      { ...on, capture: true }
    );
    // a trackpad's pinch arrives as a wheel with Ctrl
    frame.addEventListener(
      "wheel",
      (e) => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        const box = frame.getBoundingClientRect();
        this.zoom(e.clientX - box.x, e.clientY - box.y, Math.exp(-e.deltaY * 0.01));
        this.keep();
        this.put(0);
      },
      { ...on, passive: false }
    );
    this.measure();
  }
  dispose() {
    this.stop.abort();
    this.watch.disconnect();
  }

  /** bring this point of the picture to the middle */
  show(x: number, y: number, ms = 340) {
    this.goal = [x, y];
    if (!this.w) return;
    this.x = this.w / 2 - x * this.s;
    this.y = this.h * 0.46 - (y + 70) * this.s;
    this.keep();
    this.put(ms);
  }

  private measure() {
    const [w, h] = [this.frame.clientWidth, this.frame.clientHeight];
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    this.words = w < 560 ? 30 : 0;
    this.fit = Math.min(w / (VIEW.w - 2 * VIEW.edge), h / (VIEW.foot - this.roof));
    // on a phone it starts closer than all of it at once: a building is something to point at
    this.s = this.rest = w < 560 ? Math.max(this.fit, Math.min(w * 2.1, h * 2.05) / VIEW.w) : this.fit;
    if (this.goal) return this.show(...this.goal, 0);
    this.keep();
    this.put(0);
  }
  /** the ends of the way, for a picture this big */
  private ends(): { x: Ends; y: Ends } {
    const line = (room: number, a: number, b: number, from = 0): Ends => {
      const mid = (room + from - (a + b) * this.s) / 2;
      return (b - a) * this.s <= room - from ? [mid, mid] : [room - b * this.s, from - a * this.s];
    };
    return { x: line(this.w, VIEW.edge - 24, VIEW.w - VIEW.edge + 24), y: line(this.h, this.roof - 14, VIEW.foot, this.words) };
  }
  private keep() {
    const { x, y } = this.ends();
    this.x = Math.min(x[1], Math.max(x[0], this.x));
    this.y = Math.min(y[1], Math.max(y[0], this.y));
  }
  private put(ms: number) {
    const { style } = this.plane;
    style.transition = ms && !this.still ? `transform ${ms}ms cubic-bezier(0.2, 0.9, 0.25, 1)` : "none";
    style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.s})`;
    style.setProperty("--s", String(this.s));
    // smaller than it was drawn, whole pixels would drop out
    this.plane.toggleAttribute("data-small", this.s * window.devicePixelRatio < 0.98);
  }
  /** bigger or smaller round a point of the frame */
  private zoom(x: number, y: number, by: number) {
    const s = Math.min(Math.max(2, this.rest * 2), Math.max(this.fit, this.s * by));
    this.x = x - ((x - this.x) * s) / this.s;
    this.y = y - ((y - this.y) * s) / this.s;
    this.s = s;
  }

  private down(e: PointerEvent) {
    if (e.button) return;
    if (!this.hands.size) {
      this.dragging = this.dragged = false;
      this.vx = this.vy = 0;
    }
    this.hands.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  private move(e: PointerEvent) {
    const was = this.hands.get(e.pointerId);
    if (!was) return;
    const [dx, dy] = [e.clientX - was.x, e.clientY - was.y];
    if (!this.dragging) {
      if (this.hands.size < 2 && Math.hypot(dx, dy) < 7) return;
      this.dragging = this.dragged = true;
      this.last = e.timeStamp;
      this.frame.setPointerCapture(e.pointerId);
    } else {
      const other = [...this.hands].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const box = this.frame.getBoundingClientRect();
        const far = Math.hypot(was.x - other.x, was.y - other.y) || 1;
        this.zoom((e.clientX + other.x) / 2 - box.x, (e.clientY + other.y) / 2 - box.y, Math.hypot(e.clientX - other.x, e.clientY - other.y) / far);
        this.x += dx / 2;
        this.y += dy / 2;
      } else {
        // past the end it gives way slowly
        const end = this.ends();
        const give = (v: number, [lo, hi]: Ends, by: number) => ((v <= lo && by < 0) || (v >= hi && by > 0) ? by * 0.28 : by);
        this.x += give(this.x, end.x, dx);
        this.y += give(this.y, end.y, dy);
        const dt = Math.max(1, e.timeStamp - this.last);
        this.vx = this.vx * 0.4 + (dx / dt) * 0.6;
        this.vy = this.vy * 0.4 + (dy / dt) * 0.6;
      }
      this.last = e.timeStamp;
      this.put(0);
    }
    was.x = e.clientX;
    was.y = e.clientY;
  }
  private up(e: PointerEvent) {
    if (!this.hands.delete(e.pointerId) || this.hands.size || !this.dragging) return;
    this.dragging = false;
    // it runs on a little
    if (!this.still && e.timeStamp - this.last < 60) {
      this.x += this.vx * 170;
      this.y += this.vy * 170;
    }
    this.keep();
    this.put(420);
  }
}
