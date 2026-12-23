/**
 * The opening, first idea: a neon line draws the room, colours it in, and ends up as the sign.
 * Runs in a worker, so it never stops while the page unpacks the room. `load` is what has really
 * arrived, 0 to 1; everything on screen follows from it. DATA is put in by build.mjs.
 */
/* global DATA */
const c01 = (v) => Math.min(1, Math.max(0, v));
const seg = (v, a, b) => c01((v - a) / (b - a));
const ease = (t) => t * t * (3 - 2 * t);
/** the painted floor at each hour, and the light that stands out on it */
const HOURS = {
  day: { paint: "#3f78b3", rise: "#5b9bd6", glow: "255,58,82", core: "#ffe1da" },
  dusk: { paint: "#a5443d", rise: "#cf6456", glow: "255,150,60", core: "#fff0d8" },
  night: { paint: "#262f70", rise: "#3a4797", glow: "255,58,82", core: "#ffd9d2" },
};
HOURS.dawn = HOURS.dusk;

export class Neon {
  constructor(canvas, o) {
    this.make = (w, h) => (typeof OffscreenCanvas === "function" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h }));
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.hour = HOURS[o.sky] ?? HOURS.day;
    this.sky = o.sky === "dawn" ? "dusk" : HOURS[o.sky] ? o.sky : "day";
    this.quick = !!o.quick;
    this.load = 0;
    this.photo = false;
    this.ready = false;
    this.sign0 = -1; // when the name began
    this.q = 0;
    this.pace = 0;
    this.end = -1;
    this.t = 0;
    this.sparks = [];
    this.nextSpark = 1.2;
    this.size(o.w, o.h, o.ratio);
  }

  /** the drawing sits on the photo of the room, which sits on the room */
  size(w, h, ratio) {
    const D = w / h < 1.15 ? DATA.tall : DATA.wide;
    this.W = w;
    this.H = h;
    this.ratio = ratio;
    const k = D === DATA.tall && w / h < 0.514 ? w / D.w : Math.max(w / D.w, h / D.h);
    const [ox, oy] = [(w - D.w * k) / 2, (h - D.h * k) / 2];
    this.k = Math.max(0.55, Math.min(1.3, D === DATA.tall ? k * 1.75 : k));
    const open = (p) => {
      let [x, y] = p;
      const pts = [x * k + ox, y * k + oy];
      for (let i = 2; i < p.length; i += 2) pts.push((x += p[i]) * k + ox, (y += p[i + 1]) * k + oy);
      const at = [0];
      for (let i = 2; i < pts.length; i += 2) at.push(at[at.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
      return { pts, at, len: at[at.length - 1] };
    };
    const group = (L) => {
      let s = 0;
      const lines = L.map(open).filter((l) => {
        // nobody waits for what is outside the window
        const inside = l.pts.some((v, i) => (i % 2 ? v > -20 && v < h + 20 : v > -20 && v < w + 20));
        if (inside) (l.from = s), (s += l.len);
        return inside;
      });
      return { lines, len: s, drawn: 0, gone: 0 };
    };
    this.sign = group(D.s);
    // the dog lies on the rug, and comes up with it
    this.groups = D.g.map(([L, hull], i) => Object.assign(group(L), { hull: (i === D.r ? hull.concat(D.dog[this.sky]) : hull).map(open) })).filter((g) => g.len > 0);
    // each thing starts a little before the one before it is done
    let at = 0;
    for (const g of this.groups) {
      const d = g.len ** 0.72;
      g.a = at;
      g.b = at + d;
      at += d * 0.8;
    }
    const last = this.groups[this.groups.length - 1].b;
    for (const g of this.groups) (g.a /= last), (g.b /= last);
    for (const n of ["canvas", "cover", "ink"]) {
      const c = n === "canvas" ? this.canvas : (this[n] = this.make(1, 1));
      c.width = Math.round(w * ratio);
      c.height = Math.round(h * ratio);
    }
    this.cg = this.cover.getContext("2d");
    this.ig = this.ink.getContext("2d");
    for (const c of [this.g, this.cg, this.ig]) {
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.lineCap = c.lineJoin = "round";
    }
    this.paint(this.cg);
  }
  paint(g) {
    const { W, H, hour } = this;
    g.globalCompositeOperation = "source-over";
    g.fillStyle = hour.paint;
    g.fillRect(0, 0, W, H);
    const r = g.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, Math.max(W, H) * 0.7);
    r.addColorStop(0, hour.rise + "66");
    r.addColorStop(1, hour.rise + "00");
    g.fillStyle = r;
    g.fillRect(0, 0, W, H);
  }

  /** the stretch of a group's line between two lengths */
  stretch(g, a, b) {
    const p = new Path2D();
    let head = null;
    for (const l of g.lines) {
      if (l.from > b || l.from + l.len < a) continue;
      let pen = false;
      for (let i = 1; i < l.at.length; i++) {
        const [s, e] = [l.from + l.at[i - 1], l.from + l.at[i]];
        if (e <= a || s >= b || e === s) continue;
        const [u, v] = [c01((a - s) / (e - s)), c01((b - s) / (e - s))];
        const j = i * 2;
        const [x0, y0, x1, y1] = [l.pts[j - 2], l.pts[j - 1], l.pts[j], l.pts[j + 1]];
        if (!pen) p.moveTo(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u);
        pen = true;
        head = [x0 + (x1 - x0) * v, y0 + (y1 - y0) * v];
        p.lineTo(...head);
      }
    }
    return { p, head };
  }
  tube(g, p, w, light = 1) {
    const { glow, core } = this.hour;
    for (const [k, a] of [[7.5, 0.1], [3.4, 0.24]]) {
      g.strokeStyle = `rgba(${glow},${a * light})`;
      g.lineWidth = w * k;
      g.stroke(p);
    }
    g.globalAlpha = light;
    g.strokeStyle = core;
    g.lineWidth = w;
    g.stroke(p);
    g.globalAlpha = 1;
  }
  pen(at, r) {
    if (!at) return;
    const { g } = this;
    const q = g.createRadialGradient(...at, 0, ...at, r);
    q.addColorStop(0, "rgba(255,250,244,1)");
    q.addColorStop(0.13, "rgba(255,226,214,.95)");
    q.addColorStop(0.3, `rgba(${this.hour.glow},.42)`);
    q.addColorStop(1, `rgba(${this.hour.glow},0)`);
    g.fillStyle = q;
    g.beginPath();
    g.arc(...at, r, 0, 7);
    g.fill();
  }

  /** nothing left to download */
  get near() {
    return this.ready || this.load >= 0.999;
  }
  /** where the picture stands, 0 to 1: it follows the load, softly, never backwards and never ahead of itself */
  follow(dt) {
    let to = this.ready ? 1 : Math.min(0.985, this.load);
    // colour comes from the photo: no photo yet, no colour
    if (!this.photo && !this.ready) to = Math.min(to, 0.5);
    const gap = to - this.q;
    const full = this.quick ? 1.9 : 1.05;
    const want = Math.min(full, Math.max(0, gap) * (this.near ? 5 : 1.1) + (this.near ? 0.12 : 0));
    this.pace += (want - this.pace) * (1 - Math.exp(-dt * (want > this.pace ? 7 : 3)));
    // while nothing arrives the pen still creeps on, ever more slowly
    const creep = this.ready ? 0 : 0.012 * Math.max(0, 1 - Math.max(0, this.q - to) / 0.05);
    const cap = this.photo || this.ready ? 0.985 : 0.5;
    this.q = Math.max(this.q, Math.min(this.ready ? 1 : cap, this.q + Math.max(this.pace, creep) * dt));
  }

  /** one picture; false once there is nothing left to draw */
  frame(dt) {
    this.t += dt;
    this.follow(dt);
    const { g, cg, ig, W, H, q, t, k } = this;
    const w = 1.7 * k;
    const draw = seg(q, 0, 0.5);
    const fill = seg(q, 0.5, 0.985);
    const pens = [];
    for (const o of this.groups) {
      const b = ease(seg(draw, o.a, o.b)) * o.len;
      if (b > o.drawn) {
        const s = this.stretch(o, o.drawn, b);
        this.tube(ig, s.p, w);
        if (b < o.len) pens.push([s.head, 26 * k]);
        o.drawn = b;
      }
      const part = ease(seg(fill, o.a, o.b));
      const a = part * o.len;
      if (a > o.gone) {
        const s = this.stretch(o, o.gone, a);
        cg.globalCompositeOperation = "destination-out";
        for (const [r, alpha] of [[26, 0.3], [12, 0.7]]) {
          cg.strokeStyle = `rgba(0,0,0,${alpha})`;
          cg.lineWidth = r * k;
          cg.stroke(s.p);
        }
        // what lies between the lines comes up with them
        const step = (part - (o.seen ?? 0)) / Math.max(1e-6, 1 - (o.seen ?? 0));
        cg.fillStyle = `rgba(0,0,0,${part >= 1 ? 1 : c01(step * 1.6)})`;
        for (const h of o.hull) {
          cg.beginPath();
          for (let i = 0; i < h.pts.length; i += 2) cg.lineTo(h.pts[i], h.pts[i + 1]);
          cg.fill();
        }
        o.seen = part;
        ig.globalCompositeOperation = "destination-out";
        ig.strokeStyle = "#000";
        ig.lineWidth = 12 * k;
        ig.stroke(s.p);
        ig.globalCompositeOperation = "source-over";
        if (a < o.len) pens.push([s.head, 34 * k]);
        o.gone = a;
      }
    }

    // everything has arrived: the last of the line writes the name while the room gets ready behind
    const D = this.quick ? 0.45 : 0.75;
    if (this.near && q >= 0.985 && this.sign0 < 0) this.sign0 = t;
    const written = this.sign0 < 0 ? 0 : ease(seg(t - this.sign0, 0, D));
    // the room is there: the paint lets go
    if (this.ready && this.end < 0 && this.sign0 >= 0 && t - this.sign0 > D * 0.55) this.end = t;
    const e = this.end < 0 ? 0 : t - this.end;
    const lift = ease(seg(e, 0, 0.7));

    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, W, H);
    g.globalAlpha = 1 - lift;
    if (lift < 1) g.drawImage(this.cover, 0, 0, W, H);
    // the gas is never quite still
    g.globalAlpha = (1 - lift) * (0.93 + 0.05 * Math.sin(t * 2.1) + 0.02 * Math.sin(t * 31));
    if (lift < 1) g.drawImage(this.ink, 0, 0, W, H);
    g.globalAlpha = 1;

    // now and then a charge runs along a tube that is already there
    if (t > this.nextSpark && this.end < 0) {
      const lit = this.groups.filter((o) => o.drawn - o.gone > 160);
      if (lit.length) {
        const o = lit[Math.floor(Math.random() * lit.length)];
        this.sparks.push({ o, at: o.gone + Math.random() * (o.drawn - o.gone) * 0.6, v: 170 + Math.random() * 220, life: 0, lasts: 1.1 + Math.random() * 1.4 });
      }
      this.nextSpark = t + 0.35 + Math.random() * 0.9;
    }
    this.sparks = this.sparks.filter((s) => {
      s.life += dt;
      s.at += s.v * k * dt;
      if (s.life > s.lasts || s.at > s.o.drawn || s.at < s.o.gone) return false;
      const glow = Math.sin((s.life / s.lasts) * Math.PI);
      const run = this.stretch(s.o, Math.max(s.o.gone, s.at - 46 * k), s.at);
      this.tube(g, run.p, w * 1.5, glow * 0.9);
      return true;
    });

    // near the end the sign tries to light, the way old tubes do
    const warm = seg(q, 0.86, 0.985);
    if (warm > 0 && written < 1) {
      const buzz = Math.sin(t * 3.1) * Math.sin(t * 1.27 + 1) > 0.62 - warm * 0.25 && Math.sin(t * 57) > -0.2 ? 0.34 : 0.1;
      this.tube(g, this.stretch(this.sign, 0, this.sign.len).p, 2 * k, buzz * warm * (1 - written));
    }
    if (written > 0) {
      const s = this.stretch(this.sign, 0, written * this.sign.len);
      this.tube(g, s.p, 2.5 * k, 1 - seg(e, 0.4, 0.78));
      if (written < 1) pens.push([s.head, 40 * k]);
    }
    for (const [at, r] of pens) this.pen(at, r);
    return !(this.end >= 0 && e > 0.8);
  }
}
