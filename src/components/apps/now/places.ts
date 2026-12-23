/**
 * Where everything in Now stands, and where the camera has to be to see it:
 * sums only, so that the page can lay its keys over the receiver, its words
 * over the display and YouTube's player in the television's hole without
 * asking the 3D room, and over the photo that stands in for it.
 *
 * Three ways to stand in front of the hi-fi:
 * - row: a wide window. The records lean beside the turntable, the
 *   television is on the speaker behind them.
 * - near: a phone on its side. Closer; the television comes to stand on the
 *   cabinet when someone listens.
 * - stack: held upright. The television stands on a ledge over the turntable,
 *   and the records lean on it until someone listens.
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
const PICTURE = 206;
/** the corner of the close key, from the right edge: nothing of ours goes under it */
const KEY = 64;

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
  /** how the records on it lean on the television: the front one's size and place, and how far the others look out from behind it */
  fan: { size: number; z: number; left: number; right: [number, number, number]; /** put away beside the television */ filed: number };
  /** the television is always there; otherwise it comes when it's needed */
  rests: boolean;
  /** the television's foot, square to the camera so that its hole is a true rectangle on the screen */
  tv: { at: V3; pitch: number; size: number; /** how deep it is, of what it could be */ deep: number };
};

const FAN: Plan["fan"] = { size: 1, z: 0, left: 0, right: [0, 0, 0], filed: 0 };
/** where the television stands on the ledge: leaning back to face the camera, its top just clears the wall */
const TELE_X = -2.8;
/** the ledge's front edge */
export const LEDGE_X = -2.66;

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
  const kind: Kind = W / H < 1.15 ? "stack" : H < 680 ? "near" : "row";
  return kind === "stack" ? stack(W, H, free) : kind === "near" ? near(W, H, free) : row(W, H);
}

function row(W: number, H: number): Plan {
  const eye: V3 = [-0.7, 1.19, 1.38];
  const look: V3 = [-2.5, 0.912, 1.38];
  // at least the cabinet's width
  const fov = Math.max(33, (2 * Math.atan((H / 2) * (0.8 / ((W / 2) * 1.85)))) / D2R);
  const p: Plan = { kind: "row", W, H, shot: { eye, look, fov, lean: 0 }, tall: 1.4, ledge: null, fan: FAN, rests: true, tv: { at: [-2.76, 0.962, 1.265], pitch: 0, size: 0.268, deep: 1 } };
  return screen(p);
}

/** the television faces the camera, with a picture that is never too small */
function screen(p: Plan, picture = PICTURE): Plan {
  const pitch = pitchOf(p.shot);
  const f = p.H / 2 / Math.tan((p.shot.fov * D2R) / 2);
  const size = Math.max(p.tv.size, (picture * seen(p, [p.tv.at[0], p.tv.at[1] + 0.15, p.tv.at[2]]).far) / f);
  return { ...p, tv: { ...p.tv, pitch, size } };
}

function near(W: number, H: number, free: Free): Plan {
  const tall = 1.5;
  const eyeAt = -0.72;
  const base = { kind: "near" as const, W, H, tall, ledge: null, fan: FAN, rests: false };
  // the receiver and the television side by side, and all of it between the bars
  const across = Math.min((W - free.side * 2) / 1.33, (H - free.top - 66) / 0.44);
  const far = Math.hypot(1.8, 0.27);
  const fov = (2 * Math.atan(H / 2 / (across * far))) / D2R;
  const make = (y: number, z: number): Plan => ({ ...base, shot: { eye: [eyeAt, y + 0.27, z], look: [AMP.x, y, z], fov, lean: 0 }, tv: { at: [-2.47, TOP, 1.18], pitch: 0, size: 0.2, deep: 1 } });
  const z = solve(0, 3, (v) => amp(make(0.8, v)).x - free.side - 8);
  // the television right under the bar, or under the close key where it reaches that far: what's left below is for the paper
  const right = amp(make(0.8, z));
  const wide = tv(screen(make(0.8, z))).shell;
  const top = right.x + right.w + 14 + wide.w > W - KEY ? free.top + 58 : free.top + 8;
  const foot = Math.min(top + wide.h, H - free.bottom - 2);
  const y = solve(0, 2, (v) => {
    const t = tv(screen(make(v, z))).shell;
    return t.y + t.h - foot;
  });
  const p = screen(make(y, z));
  const edge = amp(p);
  p.tv.at[2] = solve(0, 1.6, (v) => edge.x + edge.w + 14 - tv(p, v).shell.x);
  return p;
}

function stack(W: number, H: number, free: Free): Plan {
  const tall = 1.75;
  const strip = 54;
  const far = 1.86;
  // the receiver as wide as the screen, unless the television would then be out of it
  const widest = Math.min(W - 18 - free.side * 2, 640);
  let wide = widest;
  // the picture as large as the screen's width lets it, clear of the close key
  const most = Math.max(PICTURE, Math.min(340, (W - 12 - KEY) / TV_W));
  let picture = most;
  // a short screen has no room for both: there the television comes to stand in front of the turntable
  let ahead = false;
  for (let i = 0; ; i++) {
    const foot = Math.min(H - free.bottom - strip, H / 2 + W * 0.52);
    const make = (y: number): Plan => {
      const rise = 0.42;
      const fov = (2 * Math.atan(H / 2 / ((wide / (AMP.z1 - AMP.z0)) * Math.hypot(far, rise)))) / D2R;
      return { kind: "stack", W, H, tall, ledge: 1.1, fan: FAN, rests: !ahead, shot: { eye: [AMP.x + far, y + rise, 1.76], look: [AMP.x, y, 1.76], fov, lean: 0 }, tv: { at: [TELE_X, 1.1, 1.76], pitch: 0, size: 0.2, deep: 0.7 } };
    };
    const y = solve(0.2, 2, (v) => amp(make(v)).y + amp(make(v)).h - foot);
    const p = screen(make(y), ahead ? PICTURE : picture);
    // the ledge: high enough to see the record turn under it, low enough for the television under the bar
    const arm = seen(p, [-2.86, 0.925 + AMP.high * (tall - 1), 1.6]).y;
    const on = (ledge: number): Plan => ({ ...p, ledge, tv: { ...p.tv, at: [TELE_X, ledge, 1.76] } });
    const highest = solve(0.9, 2.4, (v) => free.top + 2 - tv(on(v)).shell.y);
    const lowest = solve(0.9, 2.4, (v) => arm + 10 - seen(p, [LEDGE_X, v - 0.022, 1.76]).y);
    if (!ahead && highest < lowest && i < 60) {
      if (picture > PICTURE) picture = Math.max(PICTURE, picture - 12);
      else wide *= 0.97;
      if (wide < widest * 0.84) [ahead, wide] = [true, widest];
      continue;
    }
    const at = ahead ? lowest : Math.min(highest, Math.max(lowest, 1.12));
    const put = fan({ ...on(at), tv: ahead ? p.tv : on(at).tv }, free);
    if (ahead) {
      const stand = (y: number): V3 => [-2.5, y, 1.76];
      put.tv = screen({ ...put, tv: { ...put.tv, at: stand(1), size: 0.2, deep: 1 } }).tv;
      put.tv.at = stand(solve(0.6, 2, (v) => free.top + 6 - tv({ ...put, tv: { ...put.tv, at: stand(v) } }).shell.y));
    }
    // in the middle where there's room, and to the left of the close key
    const shell = tv(put).shell;
    const x = Math.max(free.side + 8, Math.min((W - shell.w) / 2, W - KEY - 12 - shell.w));
    put.tv.at[2] = solve(1, 3, (v) => x - tv(put, v).shell.x);
    put.fan.filed = put.tv.at[2] - (TV_W * put.tv.size) / 2;
    return put;
  }
}

/** the records in front of the television: all that shows of them is inside the screen */
function fan(p: Plan, free: Free): Plan {
  const x = LEDGE_X - 0.055;
  const per = seen(p, [x, p.ledge!, 0]).x - seen(p, [x, p.ledge!, 1]).x;
  const foot = seen(p, [x, p.ledge!, 1.76]).y;
  const front = Math.min((p.W - 20 - free.side * 2) / 1.9, p.rests ? tv(p).shell.h * 0.8 : (foot - free.top) * 0.93);
  const middle = 1.76 + (front * 0.235) / per;
  return { ...p, fan: { size: front / per / SLEEVE, z: middle, left: (front * 0.22) / per, right: [0.36, 0.55, 0.69].map((k) => (front * k) / per) as [number, number, number], filed: 0 } };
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
    // the front one faces you, the others look out from behind it, turned a little towards it
    const { size, z, left, right, filed } = p.fan;
    const a = Math.min(Math.abs(d), 1);
    const k = ease(a);
    const n = Math.min(Math.max(d, 0), 3);
    const out = d < 0 ? -left * k : n < 1 ? right[0] * k : n < 2 ? mix(right[0], right[1], n - 1) : mix(right[1], right[2], n - 2);
    const swing = Math.sin(a * Math.PI) * 0.035 * (Math.abs(d) < 1 ? 1 : 0);
    const x = LEDGE_X - 0.055 - Math.min(Math.abs(d), 3.4) * 0.012 - k * 0.012 + swing;
    const w = p.rests ? watching : 0;
    // put away beside the television, their backs out, the one in front a little forward
    const slot = Math.min(Math.max(d, -1), 4.4);
    return {
      at: [mix(x, -2.82 + 0.02 * (1 - a), w), p.ledge + 0.001, mix(z - out, filed - 0.03 - slot * 0.011, w)],
      turn: mix(d < 0 ? k * 0.12 : -k * 0.3, -1.5, w),
      lean: mix(0.1, 0.03, w),
      size: size * (1 - Math.min(1, Math.max(0, d - mix(3.1, 3.6, w)) / 0.7)) * (1 - Math.min(1, Math.max(0, -d - 1.05) / 0.6)),
    };
  }
  // leaning on each other along the cabinet; one that has been passed tips forward and drops out of sight
  const back = Math.min(Math.max(d, 0), 3.4);
  const gone = Math.max(0, -d);
  // on a phone the last one ends inside the screen
  const step = p.kind === "near" ? 0.088 : 0.13;
  return {
    at: [-2.532 - 0.018 * back + gone * 0.07, TOP + 0.001 - gone * gone * 0.62, 1.235 - step * back],
    turn: 0.06 - 0.05 * Math.min(back, 1),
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
export const NOTE: [number, number, number, number, number, number] = [-2.99, 1.088, 1.515, -2.99, 1.392, 2.035];

export type Spots = { amp: Box; tv: Box; shell: Box; note: Box; ledge: number };
export function spots(p: Plan): Spots {
  const t = tv(p);
  const [x, y0, z0, , y1, z1] = NOTE;
  return { amp: amp(p), tv: t.hole, shell: t.shell, note: around(p, [[x, y0, z0], [x, y1, z1], [x, y0, z1], [x, y1, z0]]), ledge: p.ledge == null ? 0 : seen(p, [-2.8, p.ledge, 1.76]).y };
}
