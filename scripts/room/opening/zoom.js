/**
 * The opening, second idea: a long pull back out of the old computer's screen, into a room that is
 * itself on a screen, at another hour. It goes on for as long as the room takes to arrive, and stops
 * in the room of this hour. Runs in a worker. DATA (where the monitor is) is put in by build.mjs.
 */
/* global DATA */
const c01 = (v) => Math.min(1, Math.max(0, v));
const seg = (v, a, b) => c01((v - a) / (b - a));
const INK = ["#a5d8c0", "#f2d794", "#f0a99a", "#6fb8a4", "#e9f0e4"];

export class Zoom {
  constructor(canvas, o) {
    this.make = (w, h) => (typeof OffscreenCanvas === "function" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h }));
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.hour = o.sky === "dawn" ? "dusk" : o.sky;
    this.quick = !!o.quick;
    this.load = 0;
    this.ready = false;
    this.photos = {}; // hour -> its three pictures, each closer to the monitor
    this.t = 0;
    this.v = 0;
    this.s = 1; // 1: filling the screen of this room's monitor; 0: standing in the room
    this.levels = []; // hours, the outermost last; before the first there is only the emOS screen
    this.end = -1;
    this.program();
    this.size(o.w, o.h, o.ratio);
  }
  /** nothing left to download */
  get near() {
    return this.ready || this.load >= 0.999;
  }
  /** what the computer is writing */
  program() {
    let n = 7;
    const r = () => (n = (n * 16807) % 2147483647) / 2147483647;
    this.lines = Array.from({ length: 60 }, (_, i) => {
      let x = 6 + (i % 7 ? Math.floor(r() * 4) * 7 : 0);
      return Array.from({ length: 1 + Math.floor(r() * 3.4) }, () => {
        const w = 8 + r() * 26;
        const b = { x, w, c: INK[Math.floor(r() * INK.length)] };
        x += w + 3;
        return b;
      }).filter((b) => b.x + b.w < 96);
    });
  }

  size(w, h, ratio) {
    const D = w / h < 1.15 ? DATA.tall : DATA.wide;
    this.D = D;
    [this.W, this.H] = [w, h];
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    const k = D === DATA.tall && w / h < 0.514 ? w / D.w : Math.max(w / D.w, h / D.h);
    this.k = k * ratio;
    this.o = [((w - D.w * k) / 2) * ratio, ((h - D.h * k) / 2) * ratio];
    // the next room in, laid on the glass: a small affine map and its fixed point
    const [a, b, c, d] = D.quad;
    const R = D.rects[0];
    const u = [(b[0] - a[0] + c[0] - d[0]) / 2, (b[1] - a[1] + c[1] - d[1]) / 2];
    const v = [(d[0] - a[0] + c[0] - b[0]) / 2, (d[1] - a[1] + c[1] - b[1]) / 2];
    const s = Math.max(u[0] / R[2], v[1] / R[3]) * 1.02;
    const L = [s, (u[1] / u[0]) * s, (v[0] / v[1]) * s, s];
    const m = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4];
    const p = [R[0] + R[2] / 2, R[1] + R[3] / 2];
    const T = [m[0] - L[0] * p[0] - L[2] * p[1], m[1] - L[1] * p[0] - L[3] * p[1]];
    // (I - L) F = T
    const det = (1 - L[0]) * (1 - L[3]) - L[2] * L[1];
    this.F = [((1 - L[3]) * T[0] + L[2] * T[1]) / det, ((1 - L[0]) * T[1] + L[1] * T[0]) / det];
    this.scale = s;
    this.shear = [L[1] / s, L[2] / s];
    this.depth = -Math.log(s);
  }
  /** the map x -> F + L^e (x - F), as a canvas matrix */
  power(e) {
    const s = this.scale ** e;
    const [p, q] = [this.shear[0] * e, this.shear[1] * e];
    const [x, y] = this.F;
    const m = [s, s * p, s * q, s];
    return new DOMMatrix([...m, x - m[0] * x - m[2] * y, y - m[1] * x - m[3] * y]);
  }

  /** the emOS screen, over the glass */
  screen(g) {
    const [a, b, , d] = this.D.quad;
    g.save();
    g.transform((b[0] - a[0]) / 100, (b[1] - a[1]) / 100, (d[0] - a[0]) / 73, (d[1] - a[1]) / 73, a[0], a[1]);
    g.fillStyle = "#0d4a46";
    g.fillRect(-1, -1, 102, 75);
    const typed = this.t * 2.6 + this.load * 14;
    const row = Math.floor(typed);
    const roll = Math.max(0, typed - 13);
    g.beginPath();
    g.rect(0, 0, 100, 73);
    g.clip();
    for (let i = Math.max(0, Math.floor(roll) - 1); i <= row; i++) {
      const y = 11 + (i - roll) * 4.3;
      const left = i < row ? 1e3 : (typed - row) * 95;
      for (const s of this.lines[i % this.lines.length]) {
        const n = Math.min(s.w, left - s.x);
        if (n > 0) (g.fillStyle = s.c), g.fillRect(s.x, y, n, 2.1);
      }
      if (i === row && this.t % 0.9 < 0.6) (g.fillStyle = "#f7e7b4"), g.fillRect(Math.min(90, 6 + left), y - 0.5, 2, 3);
    }
    g.fillStyle = "rgba(2,30,30,.16)";
    for (let y = 0; y < 73; y += 1) g.fillRect(-1, y, 102, 0.42);
    g.restore();
  }
  glass(g) {
    const q = this.D.quad;
    g.beginPath();
    for (const [x, y] of q) g.lineTo(x, y);
    g.closePath();
  }

  /** which hour is the next room out? this one comes round every other time */
  next() {
    const have = ["day", "dusk", "night"].filter((h) => this.photos[h]?.[0] && this.photos[h][1] && this.photos[h][2]);
    if (!have.includes(this.hour)) return null;
    const last = this.levels[this.levels.length - 1];
    const others = have.filter((h) => h !== this.hour);
    if (this.near || last !== this.hour || !others.length) return this.hour;
    const before = this.levels[this.levels.length - 2];
    return others.find((h) => h !== before) ?? others[0];
  }
  move(dt) {
    const here = this.levels[this.levels.length - 1];
    const left = here ? this.s * this.depth : 0;
    // all is downloaded: head home while the room gets ready, and wait there for it if need be
    const home = this.near && here === this.hour;
    let want = 0.36 + 0.12 * Math.sin(this.t * 0.5);
    if (this.near) want = home ? Math.min(3.6, left * 2.1 + 0.05) : 3.6;
    if (!here) want = this.near ? 1 : 0.2;
    this.v += (want - this.v) * (1 - Math.exp(-dt * (want > this.v ? 2.2 : 7)));
    if (!here) {
      // a beat on the screen first, so that it can be read as one
      if (this.t > (this.quick || this.near ? 0.25 : 1.1)) {
        const n = this.next();
        if (n) this.levels.push(n), (this.s = 1);
      }
      return;
    }
    this.s -= (this.v * dt) / this.depth;
    if (this.s <= 0.0015 && home) {
      this.s = 0;
      if (this.ready && this.end < 0) this.end = this.t;
    } else if (this.s <= 0) {
      const n = this.next();
      this.levels.push(n ?? this.hour);
      if (this.levels.length > 3) this.levels.shift();
      this.s += 1;
    }
  }

  room(g, i, depth) {
    const { D } = this;
    const set = this.photos[this.levels[i]];
    const inner = this.levels[i - 1];
    // how large the glass is on the window right now
    const m = g.getTransform();
    const across = Math.hypot(m.a, m.b) * (D.quad[1][0] - D.quad[0][0]);
    const big = across / this.canvas.width;
    // the part of this room the window sees: what a closer picture covers whole isn't drawn
    const undo = m.inverse();
    const see = [[0, 0], [this.canvas.width, this.canvas.height]].map(([x, y]) => undo.transformPoint({ x, y }));
    const covers = (r) => r[0] <= see[0].x && r[1] <= see[0].y && r[0] + r[2] >= see[1].x && r[1] + r[3] >= see[1].y;
    for (let j = 0; j < 3; j++) {
      const r = D.rects[j];
      if (j < 2 && covers(D.rects[j + 1])) continue;
      if (set?.[j]) g.drawImage(set[j], r[0], r[1], r[2], r[3]);
    }
    g.save();
    this.glass(g);
    g.clip();
    if (inner && depth < 2 && across > 6) {
      g.save();
      g.transform(...((n) => [n.a, n.b, n.c, n.d, n.e, n.f])(this.power(1)));
      this.room(g, i - 1, depth + 1);
      g.restore();
      // behind glass, more so as it gets smaller
      const far = 1 - seg(big, 0.35, 1.05);
      g.fillStyle = `rgba(6,40,44,${0.2 * far})`;
      const [a, , c] = D.quad;
      g.fillRect(a[0] - 2, a[1] - 2, c[0] - a[0] + 4, c[1] - a[1] + 4);
    } else if (!inner || depth >= 2) this.screen(g);
    // home at last: the computer goes back to its work
    const back = depth === 0 && this.near && this.levels[i] === this.hour ? 1 - seg(this.s, 0.02, 0.3) : 0;
    if (back > 0 && inner) (g.globalAlpha = back), this.screen(g), (g.globalAlpha = 1);
    g.restore();
  }

  frame(dt) {
    this.t += dt;
    this.move(dt);
    const { g } = this;
    const e = this.end < 0 ? 0 : this.t - this.end;
    const fade = seg(e, 0, 0.45);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (fade >= 1) return false;
    g.setTransform(this.k, 0, 0, this.k, ...this.o);
    const m = this.power(-this.s);
    g.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    g.imageSmoothingQuality = "high";
    if (this.levels.length) this.room(g, this.levels.length - 1, 0);
    else this.screen(g);
    // the lens is darker towards the corners (room.ts, finish)
    g.setTransform(this.canvas.width / 2, 0, 0, this.canvas.height / 2, this.canvas.width / 2, this.canvas.height / 2);
    const dark = g.createRadialGradient(0, 0, 0.35, 0, 0, 1.45);
    dark.addColorStop(0, "rgba(10,6,16,0)");
    dark.addColorStop(1, "rgba(10,6,16,.3)");
    g.fillStyle = dark;
    g.fillRect(-1, -1, 2, 2);
    if (fade > 0) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "destination-out";
      g.fillStyle = `rgba(0,0,0,${fade * fade * (3 - 2 * fade)})`;
      g.fillRect(0, 0, this.canvas.width, this.canvas.height);
      g.globalCompositeOperation = "source-over";
    }
    return true;
  }
}
