/**
 * Where everything in Now stands, and where the camera has to be to see it:
 * sums only, so that the page can lay its keys over the receiver, its words
 * over the display and YouTube's player in the television's hole without
 * asking the 3D room, and over the photo that stands in for it.
 *
 * Three ways to stand in front of the hi-fi:
 * - row: a wide window. The records lean beside the turntable, the
 *   television is on the speaker behind them.
 * - near: a phone on its side. Closer; the television stands on the cabinet.
 * - stack: held upright. The records stand on a ledge over the turntable, so
 *   that the picture is as tall as the screen.
 *
 * Metres, in the room's own axes: the wall is at x = -3 and the visitor looks
 * towards it, so z runs from right to left on the screen.
 */
export type V3 = [number, number, number];
export type Box = { x: number; y: number; w: number; h: number };
/** what the page leaves free: under the menu bar, above the Dock, clear of a notch */
export type Free = { top: number; bottom: number; side: number };

/** the television, in units of the height of its picture; YouTube asks for 200 px each way at least */
export const TV = { w: 1.18, left: 0.075, right: 0.245, top: 0.075, bottom: 0.1, deep: 0.62 } as const;
export const TV_W = TV.left + TV.w + TV.right;
export const TV_H = TV.top + 1 + TV.bottom;
/** how high its knob is */
export const TV_KNOB = 0.94;
const PICTURE = 208;

/** the receiver's front plate, and how the model splits it: display on the left, keys on the right */
const AMP = { x: -2.523, z0: 1.443, z1: 2.077, foot: 0.642, y0: 0.022, y1: 0.14, high: 0.15 };
const TOP = 0.642;
/** a record sleeve */
export const SLEEVE = 0.312;
const D2R = Math.PI / 180;

export type Kind = "row" | "near" | "stack";
export type Place = { at: V3; /** turned about the upright, leaning back, scaled */ turn: number; lean: number; size: number };
export type Plan = {
  kind: Kind;
  W: number;
  H: number;
  shot: { eye: V3; look: V3; fov: number; lean: number };
  /** the receiver is this many times taller than the model's */
  tall: number;
  /** the top of the ledge over the turntable, if there is one */
  ledge: number | null;
  /** the sleeves on it are this many times larger than life, where there's wall to spare */
  big: number;
  /** the television's foot, square to the camera so that its hole is a true rectangle on the screen */
  tv: { at: V3; pitch: number; size: number };
};

const pitchOf = (s: Plan["shot"]) => Math.atan2(s.eye[1] - s.look[1], s.eye[0] - s.look[0]);

/** from the room to the screen, in CSS px */
export function seen(p: Pick<Plan, "W" | "H" | "shot">, [x, y, z]: V3): { x: number; y: number; far: number } {
  const { eye, fov } = p.shot;
  const a = pitchOf(p.shot);
  const [dx, dy] = [x - eye[0], y - eye[1]];
  const far = -dx * Math.cos(a) - dy * Math.sin(a);
  const up = -dx * Math.sin(a) + dy * Math.cos(a);
  const f = p.H / 2 / Math.tan((fov * D2R) / 2);
  return { x: p.W / 2 + (f * (eye[2] - z)) / far, y: p.H / 2 - (f * up) / far, far };
}
function around(p: Pick<Plan, "W" | "H" | "shot">, points: V3[]): Box {
  const s = points.map((q) => seen(p, q));
  const [xs, ys] = [s.map((q) => q.x), s.map((q) => q.y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** the value between lo and hi where f crosses zero; f goes up */
function solve(lo: number, hi: number, f: (v: number) => number) {
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (f(m) > 0) hi = m;
    else lo = m;
  }
  return (lo + hi) / 2;
}

const amp = (p: Pick<Plan, "W" | "H" | "shot" | "tall">) =>
  around(p, [
    [AMP.x, AMP.foot + AMP.y0 * p.tall, AMP.z0],
    [AMP.x, AMP.foot + AMP.y1 * p.tall, AMP.z1],
    [AMP.x, AMP.foot + AMP.y0 * p.tall, AMP.z1],
    [AMP.x, AMP.foot + AMP.y1 * p.tall, AMP.z0],
  ]);

export function plan(W: number, H: number, free: Free): Plan {
  const kind: Kind = W / H < 1.15 ? "stack" : H < 560 ? "near" : "row";
  return kind === "stack" ? stack(W, H, free) : kind === "near" ? near(W, H, free) : row(W, H);
}

function row(W: number, H: number): Plan {
  const eye: V3 = [-0.7, 1.19, 1.38];
  const look: V3 = [-2.5, 0.912, 1.38];
  // at least the cabinet's width
  const fov = Math.max(33, (2 * Math.atan((H / 2) * (0.8 / ((W / 2) * 1.85)))) / D2R);
  const p: Plan = { kind: "row", W, H, shot: { eye, look, fov, lean: 0 }, tall: 1.25, ledge: null, big: 1, tv: { at: [-2.76, 0.962, 1.265], pitch: 0, size: 0.268 } };
  return screen(p);
}

/** the television faces the camera, with a picture that is never too small */
function screen(p: Plan): Plan {
  const pitch = pitchOf(p.shot);
  const f = p.H / 2 / Math.tan((p.shot.fov * D2R) / 2);
  const size = Math.max(p.tv.size, (PICTURE * seen(p, [p.tv.at[0], p.tv.at[1] + 0.15, p.tv.at[2]]).far) / f);
  return { ...p, tv: { ...p.tv, pitch, size } };
}

function near(W: number, H: number, free: Free): Plan {
  const tall = 1.2;
  const eyeAt = -0.72;
  const base = { kind: "near" as const, W, H, tall, ledge: null, big: 1 };
  // the receiver and the television side by side, and all of it between the bars
  const across = Math.min((W - free.side * 2) / 1.33, (H - free.top - 58) / 0.44);
  const far = Math.hypot(1.8, 0.27);
  const fov = (2 * Math.atan(H / 2 / (across * far))) / D2R;
  const make = (y: number, z: number): Plan => ({ ...base, shot: { eye: [eyeAt, y + 0.27, z], look: [AMP.x, y, z], fov, lean: 0 }, tv: { at: [-2.47, TOP, 1.18], pitch: 0, size: 0.2 } });
  const z = solve(0, 3, (v) => amp(make(0.8, v)).x - free.side - 8);
  // the television's foot, the lowest thing here, just over the Dock
  const y = solve(0, 2, (v) => {
    const t = tv(screen(make(v, z))).shell;
    return t.y + t.h - (H - free.bottom - 2);
  });
  const p = screen(make(y, z));
  const edge = amp(p);
  // right of the receiver, with room for the record behind it
  p.tv.at[2] = solve(0, 1.6, (v) => edge.x + edge.w + 14 - tv(p, v).shell.x);
  return p;
}

function stack(W: number, H: number, free: Free): Plan {
  const tall = 1.45;
  const strip = 54;
  const far = 1.86;
  // the receiver as wide as the screen, unless the picture would then be too tall
  let big = 0.34;
  const widest = Math.min(W - 18 - free.side * 2, 640);
  let wide = widest;
  // a short screen has no room for both: there the television comes to stand in front of the turntable
  let ahead = false;
  for (let i = 0; ; i++) {
    const foot = Math.min(H - free.bottom - strip, H / 2 + W * 0.52);
    const make = (y: number): Plan => {
      const rise = 0.42;
      const fov = (2 * Math.atan(H / 2 / ((wide / (AMP.z1 - AMP.z0)) * Math.hypot(far, rise)))) / D2R;
      return { kind: "stack", W, H, tall, ledge: 1.1, big: 1, shot: { eye: [AMP.x + far, y + rise, 1.76], look: [AMP.x, y, 1.76], fov, lean: 0 }, tv: { at: [-2.86, 1.1, 1.76], pitch: 0, size: big } };
    };
    const y = solve(0.2, 2, (v) => amp(make(v)).y + amp(make(v)).h - foot);
    const p = screen(make(y));
    // the ledge: high enough to see the record turn under it, low enough for the television under the bar
    const arm = seen(p, [-2.86, 0.925 + AMP.high * (tall - 1), 1.6]).y;
    const top = (ledge: number) => tv({ ...p, tv: { ...p.tv, at: [-2.86, ledge, 1.76] } }).shell.y;
    const highest = solve(0.9, 2.4, (v) => free.top + 6 - top(v));
    const lowest = solve(0.9, 2.4, (v) => seen(p, [-2.8, v - 0.022, 1.76]).y * -1 + arm - 8);
    if (!ahead && highest < lowest && i < 40) {
      if (big > 0.2) big -= 0.02;
      else wide *= 0.97;
      if (wide < widest * 0.88) [ahead, wide] = [true, widest];
      continue;
    }
    if (ahead) {
      p.ledge = Math.min(lowest, solve(0.8, 2, (v) => free.top + 4 - sleeveBox({ ...p, ledge: v }, 0, 0).y));
      const stand = (y: number): V3 => [-2.5, y, 1.76];
      p.tv = screen({ ...p, tv: { ...p.tv, at: stand(1), size: 0.2 } }).tv;
      p.tv.at = stand(solve(0.6, 2, (v) => free.top + 6 - tv({ ...p, tv: { ...p.tv, at: stand(v) } }).shell.y));
      p.tv.at[2] = solve(1, 3, (v) => amp(p).x - tv(p, v).shell.x);
      return p;
    }
    const ledge = Math.min(highest, Math.max(lowest, 1.12));
    p.ledge = ledge;
    const life = sleeveBox(p, 0, 0);
    p.big = Math.max(1, Math.min(1.24, (life.y + life.h - free.top - 8) / life.h));
    p.tv.at = [-2.86, ledge, 1.76];
    p.tv.at[2] = solve(1, 3, (v) => amp(p).x - tv(p, v).shell.x);
    return p;
  }
}

/** the television on the screen: its picture, and the case around it */
export function tv(p: Plan, z = p.tv.at[2]): { hole: Box; shell: Box } {
  const { at, pitch, size } = p.tv;
  const on = (u: number, v: number): V3 => [at[0] - Math.sin(pitch) * v * size, at[1] + Math.cos(pitch) * v * size, z - u * size];
  const box = (x0: number, y0: number, x1: number, y1: number) => around(p, [on(x0, y0), on(x1, y1), on(x0, y1), on(x1, y0)]);
  const left = -TV_W / 2;
  return { hole: box(left + TV.left, TV.bottom, left + TV.left + TV.w, TV.bottom + 1), shell: box(left, 0, left + TV_W, TV_H) };
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => k * k * (3 - 2 * k);

/**
 * Where a sleeve stands, `d` places behind the front one (in between while
 * they move, less than 0 once it has been passed). `watching`: 0 to 1, the
 * television has come to stand in front, and the records make way.
 */
export function sleeveAt(p: Plan, d: number, watching: number): Place {
  if (p.ledge != null) {
    // on the ledge: the front one faces you, the others look out from behind it
    const side = Math.sign(d);
    const a = Math.min(Math.abs(d), 1);
    const more = Math.max(Math.abs(d) - 1, 0);
    const k = ease(a);
    const arc = Math.sin(a * Math.PI) * (d < 0 ? 0.05 : 0.02);
    const open = 0.07 - side * (k * 0.172 + Math.min(more, 3) * 0.052) * p.big;
    const aside = p.tv.at[2] - (TV_W * p.tv.size) / 2;
    const z = mix(1.76 + open, Math.min(aside, 1.62) - 0.022 - d * 0.012, watching);
    return { at: [mix(-2.88 - k * 0.012 - more * 0.007 + arc, -2.945, watching), p.ledge + 0.001, z], turn: mix(-side * k * 0.22, 0, watching), lean: 0.12, size: mix(p.big, 1, watching) * (1 - Math.min(1, Math.max(0, Math.abs(d) - 3.1) / 0.8)) };
  }
  // leaning on each other along the cabinet; one that has been passed tips forward and drops out of sight
  const shift = p.kind === "near" ? watching * 0.4 : 0;
  const back = Math.min(Math.max(d, 0), 3.4);
  const gone = Math.max(0, -d);
  return {
    at: [-2.532 - 0.018 * back + gone * 0.07, TOP + 0.001 - gone * gone * 0.62, 1.235 - 0.13 * back - shift],
    turn: 0.06,
    lean: 0.145 - gone * 1.5,
    size: gone > 0.97 || d > 3.6 ? 0 : 1,
  };
}

/** a sleeve's outline on the screen */
export function sleeveBox(p: Plan, d: number, watching: number): Box {
  const s = sleeveAt(p, d, watching);
  const [h, high] = [(SLEEVE * s.size) / 2, SLEEVE * s.size];
  const corner = (u: number, v: number): V3 => {
    const x = -Math.sin(s.lean) * v;
    return [s.at[0] + x - Math.sin(s.turn) * u, s.at[1] + Math.cos(s.lean) * v, s.at[2] - Math.cos(s.turn) * u];
  };
  return around(p, [corner(-h, 0), corner(h, 0), corner(-h, high), corner(h, high)]);
}

/** the sheet taped to the wall (Room.pin) */
export const NOTE: [number, number, number, number, number, number] = [-2.99, 1.1, 1.6, -2.99, 1.4, 2.0];

export type Spots = { amp: Box; tv: Box; shell: Box; note: Box; ledge: number };
export function spots(p: Plan): Spots {
  const t = tv(p);
  const [x, y0, z0, , y1, z1] = NOTE;
  return { amp: amp(p), tv: t.hole, shell: t.shell, note: around(p, [[x, y0, z0], [x, y1, z1], [x, y0, z1], [x, y1, z0]]), ledge: p.ledge == null ? 0 : seen(p, [-2.8, p.ledge, 1.76]).y };
}
