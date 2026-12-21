import { INK } from "@/components/apps/atlas/ink";
import {
  add,
  b4,
  box,
  clamp,
  clearDepth,
  cross,
  draw,
  face,
  hash2,
  makeCam,
  mul,
  norm,
  P,
  pack,
  prism,
  ramp,
  sub,
  type Face,
  type Raster,
  type V3,
} from "@/lib/pixel3d";
import type { RoomPhase, RoomState } from "../state";

/**
 * Elliot's room in the round: a cutaway diorama in the globe's inks, drawn
 * by the pixel renderer (lib/pixel3d.ts). The back wall holds the window
 * over the Garonne with the desk under it; the left wall the shelf (a book
 * per post), the board (a postcard per trip) and the record cabinet with
 * its deck. The two walls nearest you are cut down to a stub, so you
 * always see in. Drag to turn it, through about a quarter turn.
 *
 * Everything is live, as in the flat room: the window's sky and light
 * follow the hour (by day the sun lays the window on the floor, from dusk
 * the desk lamp is on and warms what's near it), rain streaks the glass,
 * the clock keeps Toulouse time, the arm is on the record while something
 * plays and the sleeve is the real cover.
 *
 * Paints when something changes and while it turns; at rest it costs
 * nothing. Each thing that opens an app is its own object in the picking
 * buffer, and `boxes` says where each landed on screen.
 */

type RGB = readonly [number, number, number];

/** the things with doors, in the picking buffer's order (RoomSpots' keys) */
export const THINGS = ["window", "computer", "turntable", "shelf", "board", "tray"] as const;
export type Thing = (typeof THINGS)[number];
const ID = { window: 0, computer: 1, turntable: 2, shelf: 3, board: 4, tray: 5, clock: 6, lamp: 7 } as const;

/* the room, in world units: x across the back wall, y up, z out from it */
const RW = 12;
const RD = 9;
const RH = 6.4;
const T = 0.25; // the walls' thickness
const STUB = 0.08; // what's left of a cut wall
const WIN = { x0: 4.8, x1: 11.22, y0: 2.89, y1: 5.95 };

const LAMP: V3 = [5.03, 3.87, 1.97];

/** the yaw it opens at, and how far it turns: the left wall always stays up */
const YAW0 = -0.69;
const YAW: [number, number] = [-1.3, -0.1];
const PITCH0 = 0.47;
const PITCH: [number, number] = [0.3, 0.82];

const mixC = (a: RGB, b: RGB, k: number): RGB => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
const night: RGB = INK.oceanNight as RGB;

/** a material: its ramp in the cool light, and warmed by the lamp */
const ramps: Record<string, [number[], number[]]> = {};
function mat(name: string, list: RGB[]) {
  const colors = Array.from({ length: 32 }, (_, i) => {
    const f = (i / 31) * (list.length - 1),
      lo = Math.floor(f);
    return mixC(list[lo], list[Math.ceil(f)], f - lo);
  });
  ramps[name] = [ramp(colors), ramp(colors.map((c) => mixC(c, [255, 152, 77], 0.32)))];
}
mat("wall", [
  [28, 26, 51],
  [76, 69, 101],
  [135, 110, 128],
  [220, 178, 160],
]);
mat("wall2", [
  [23, 23, 43],
  [45, 52, 84],
  [88, 87, 136],
  [189, 156, 163],
]);
mat("oak", [
  [64, 32, 36],
  [163, 82, 53],
  [228, 150, 90],
  [255, 204, 136],
]);
mat("trim", [
  [27, 18, 35],
  [69, 39, 50],
  [124, 66, 54],
  [206, 136, 83],
]);
mat("clay", [
  [59, 25, 48],
  [164, 52, 44],
  [217, 86, 52],
  [255, 149, 91],
]);
mat("peach", [
  [96, 43, 59],
  [213, 86, 51],
  [251, 146, 69],
  [255, 217, 155],
]);
mat("brass", [
  [64, 38, 33],
  [162, 104, 50],
  [239, 183, 85],
  [255, 232, 174],
]);
mat("fern", [
  [12, 38, 50],
  [52, 110, 92],
  [112, 159, 80],
  [193, 222, 132],
]);
mat("velvet", [
  [16, 32, 57],
  [34, 81, 101],
  [59, 133, 141],
  [135, 188, 177],
]);
mat("ginger", [
  [140, 65, 41],
  [233, 127, 61],
  [255, 185, 101],
  [255, 227, 151],
]);
mat("floor", [
  [23, 16, 19],
  [49, 31, 31],
  [78, 50, 42],
  [106, 71, 52],
  [151, 94, 63],
  [189, 131, 87],
]);
mat("wood", [
  [43, 21, 33],
  [81, 35, 38],
  [134, 64, 45],
  [168, 92, 58],
  [199, 121, 71],
  [228, 163, 98],
]);
mat("ivory", [
  [67, 45, 54],
  [122, 91, 87],
  [172, 143, 124],
  [209, 184, 159],
  [241, 220, 184],
  [255, 242, 210],
]);
mat("leaf", [
  [11, 34, 41],
  [21, 66, 54],
  [38, 104, 75],
  [79, 156, 80],
  [139, 192, 106],
  [184, 223, 125],
]);
mat("dark", [
  [7, 11, 12],
  [15, 23, 26],
  [27, 41, 44],
  [42, 59, 63],
  [70, 90, 92],
  [94, 115, 117],
]);
mat("metal", [
  [26, 34, 36],
  [56, 73, 71],
  [97, 113, 110],
  [131, 140, 136],
  [183, 197, 194],
  [227, 235, 231],
]);
mat("rug", [
  [30, 14, 30],
  [60, 22, 46],
  [100, 34, 60],
  [150, 46, 70],
  [200, 60, 80],
  [240, 90, 100],
]);
mat("cork", [
  [40, 26, 30],
  [70, 46, 48],
  [104, 70, 66],
  [140, 98, 84],
  [176, 130, 104],
  [206, 160, 128],
]);
mat("cloth", [
  [8, 22, 30],
  [14, 38, 48],
  [22, 58, 70],
  [34, 84, 96],
  [50, 112, 120],
  [72, 140, 146],
]);
const BOOKS: RGB[] = [
  [85, 112, 132],
  [255, 184, 107],
  [113, 164, 160],
  [169, 197, 127],
  [216, 92, 63],
  [201, 185, 171],
];
BOOKS.forEach((c, i) =>
  mat(
    `book${i}`,
    [0.8, 0.6, 0.42, 0.25, 0.1, 0].map((k) => mixC(c, night, k)),
  ),
);

type Tex = { w: number; h: number; b: Uint32Array };
const makeTex = (w: number, h: number, fn: (x: number, y: number) => number): Tex => {
  const b = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b[y * w + x] = fn(x, y) >>> 0;
  return { w, h, b };
};
const sample = (t: Tex, u: number, v: number) =>
  t.b[clamp(Math.floor(v * t.h), 0, t.h - 1) * t.w + clamp(Math.floor(u * t.w), 0, t.w - 1)];

/** the light, by the hour outside */
const AMBIENT: Record<RoomPhase, number> = { day: 0.5, dawn: 0.44, dusk: 0.4, night: 0.28 };
/** towards the sun, through the window (it's behind the back wall) */
const SUN = norm([-0.3, 0.62, -1]);

type Walls = "back" | "left" | "right" | "front";
/** each wall's inside face: a wall you can't see the inside of is between you and the room */
const INSIDE: Record<Walls, V3> = { back: [0, 0, 1], left: [1, 0, 0], right: [-1, 0, 0], front: [0, 0, -1] };

export type Rect = { x: number; y: number; w: number; h: number };

// Keep the camera on the UI thread. Even when a frame takes a while to
// paint, the next one uses the latest pointer position and throw velocity.
export function roomCamera(reduced: boolean) {
  let yaw = YAW0;
  let pitch = PITCH0;
  let vYaw = 0;
  let held = false;
  let lit = -1;
  return {
    /** light up one thing (its index in THINGS), or none */
    light(i: number) {
      if (i === lit) return false;
      lit = i;
      return true;
    },
    grab() {
      held = true;
      vYaw = 0;
    },
    /** a drag: px across and down, over ms */
    turn(dx: number, dy: number, ms: number) {
      const k = 0.008;
      yaw = clamp(yaw + dx * k, YAW[0], YAW[1]);
      pitch = clamp(pitch + dy * 0.004, PITCH[0], PITCH[1]);
      if (ms > 0) vYaw = vYaw * 0.4 + ((dx * k) / (ms / 1000)) * 0.6;
    },
    release(still: boolean) {
      held = false;
      if (still || reduced) vYaw = 0;
      vYaw = clamp(vYaw, -3, 3);
    },
    /** a step round, for the arrow keys */
    nudge(d: number) {
      yaw = clamp(yaw + d, YAW[0], YAW[1]);
    },
    step(dt: number) {
      // a throw keeps turning a moment, slowing
      let moving = held;
      if (!held && vYaw) {
        yaw += vYaw * dt;
        vYaw *= Math.pow(0.02, dt);
        if (yaw <= YAW[0] || yaw >= YAW[1] || Math.abs(vYaw) < 0.02) vYaw = 0;
        yaw = clamp(yaw, YAW[0], YAW[1]);
        moving = vYaw !== 0;
      }

      return { yaw, pitch, lit, moving, coasting: !held && moving };
    },
  };
}

export type Pose = ReturnType<ReturnType<typeof roomCamera>["step"]>;

export function makeRoundRoom() {
  let state: RoomState | null = null;
  let cover: Uint32Array | null = null;
  let tex: { sky: Tex; screen: Tex; sleeve: Tex; clock: Tex; board: Tex } | null = null;
  // drawn nearest first, so what's hidden behind is never shaded: the furniture, what hangs on
  // the walls, the floor, then the walls themselves (or their stubs)
  const none = (): Record<Walls, Face[]> => ({ back: [], left: [], right: [], front: [] });
  let always: Face[] = [];
  let shell: Face[] = [];
  let hung = none();
  let walls = none();
  let stubs = none();
  let band = { top: 0, bottom: 0 };
  let found: Partial<Record<Thing, Rect>> = {};

  function textures(s: RoomState) {
    const ph = s.phase;
    // the window: the Garonne, the far quay and the Dôme de la Grave in this light
    const W = 48;
    const H = 32;
    const skyTop: RGB =
      ph === "day" ? [96, 140, 220] : ph === "dawn" ? [70, 64, 140] : ph === "dusk" ? [58, 50, 120] : [5, 6, 17];
    const skyLow: RGB =
      ph === "day"
        ? [178, 200, 240]
        : ph === "dawn"
          ? [255, 196, 150]
          : ph === "dusk"
            ? [255, 160, 96]
            : [27, 32, 78];
    const water: RGB =
      ph === "day" ? [58, 80, 150] : ph === "dawn" ? [96, 84, 140] : ph === "dusk" ? [70, 52, 100] : [10, 13, 38];
    const qy = Math.round(H * 0.62);
    const sky = makeTex(W, H, (x, y) => {
      const bx = b4(x, y);
      if (y < qy) {
        if (ph === "night" && hash2(x * 3, y * 7) < 0.03) return pack(INK.iceHi as RGB);
        return pack(mixC(skyTop, skyLow, clamp(y / qy + (bx - 0.5) * 0.25, 0, 1)));
      }
      const r = (y - qy) / (H - qy);
      return pack(mixC(water, night, r * 0.5 * bx));
    });
    const sil = pack(
      ph === "day" ? (INK.landLo as RGB) : ph === "dawn" ? [44, 36, 80] : ph === "dusk" ? [34, 28, 62] : [6, 7, 20],
    );
    const put = (x: number, y: number, c: number) => {
      if (x >= 0 && y >= 0 && x < W && y < H) sky.b[y * W + x] = c;
    };
    for (let x = 0; x < W; x++) for (let y = qy - 4; y < qy; y++) put(x, y, sil);
    for (let x = 3; x < W - 3; x++) {
      const hh = 2 + ((x * 13) % 5 > 2 ? 3 : 1);
      for (let y = qy - 4 - hh; y < qy - 4; y++) put(x, y, sil);
    }
    const dc = 31;
    const dr = 7;
    for (let y = -dr; y <= 0; y++)
      for (let x = -dr; x <= dr; x++) if (x * x + y * y * 1.6 <= dr * dr) put(dc + x, qy - 9 + y, sil);
    for (let y = qy - 9 - dr - 4; y < qy - 9 - dr; y++) put(dc, y, sil);
    for (let x = dc - 8; x <= dc + 8; x++) for (let y = qy - 9; y < qy - 4; y++) put(x, y, sil);
    // the far bank's windows, lit after dark, each with its broken streak on the river
    if (ph !== "day")
      for (let i = 0; i < (ph === "dawn" ? 4 : 14); i++) {
        const x = 3 + ((i * 17) % 42);
        const y = qy - 6 + ((i * 5) % 3);
        if (sky.b[y * W + x] !== sil) continue;
        put(x, y, P.light);
        for (let yy = qy + 1; yy < H - 1; yy += 2)
          if (hash2(x, yy) < 0.7 - (yy - qy) * 0.04) put(x + (yy & 2 ? 1 : 0), yy, P.light);
      }
    // rain on the glass
    if (s.rain)
      for (let x = 0; x < W; x += 3)
        for (let y = 0; y < H; y++)
          if (hash2(x, (y + x * 5) >> 2) < 0.16)
            put(x + ((y >> 2) & 1), y, pack(mixC(skyLow, [255, 255, 255], 0.3)));

    // A tiny terminal over the same river as the desktop.
    const CODE = [P.lime, pack(INK.landHi as RGB), P.light, P.ion, pack(INK.iceHi as RGB)];
    const screen = makeTex(64, 32, (x, y) => {
      if (y === 0 || y === 31) return P.oceanNight;
      if (x < 6 || x >= 47 || y < 5 || y >= 28) return sample(sky, x / 64, y / 32);
      x -= 6;
      y -= 5;
      if (y < 3) return x < 3 ? P.flare : P.oceanNight2;
      if (y % 3 !== 1 || x < 2) return P.oceanNight;
      const row = (y / 3) | 0;
      const ind = 2 + ((row * 5) % 4) * 2;
      const ln = ind + 6 + ((row * 13) % 22);
      if (x < ind || x > ln) return P.oceanNight;
      return CODE[(row + (((x - ind) / 5) | 0)) % CODE.length];
    });

    // the sleeve: the real cover when there is one, else a dithered sun
    const sleeve = makeTex(16, 16, (x, y) => {
      if (cover) return cover[y * 16 + x];
      const d = Math.hypot(x - 10, y - 6) / 9;
      if (d < 0.5) return b4(x, y) < 0.6 ? P.light : P.flare;
      return (y + x * 0.4) / 22 > b4(x, y) ? pack([60, 22, 46]) : pack([20, 14, 40]);
    });

    // the clock, at Toulouse time
    const clock = makeTex(17, 17, (x, y) => {
      const dx = x - 8;
      const dy = y - 8;
      const d = Math.hypot(dx, dy);
      if (d > 8.4) return 0;
      if (d > 7.2) return pack([62, 39, 43]);
      const hand = (a: number, l: number) => {
        const ax = Math.sin(a) * l;
        const ay = -Math.cos(a) * l;
        const k = clamp((dx * ax + dy * ay) / (l * l), 0, 1);
        return Math.hypot(dx - ax * k, dy - ay * k) < 0.62;
      };
      if (hand((((s.hour % 12) + s.minute / 60) / 12) * Math.PI * 2, 4.2)) return P.oceanNight;
      if (hand((s.minute / 60) * Math.PI * 2, 6.2)) return P.flare;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        if (Math.hypot(dx - Math.sin(a) * 6.3, dy + Math.cos(a) * 6.3) < 0.6) return P.oceanDeep;
      }
      return pack([243, 211, 167]);
    });

    // a postcard per trip, pinned to the cork
    const PC: RGB[] = [
      [136, 129, 234],
      [255, 184, 107],
      [139, 233, 255],
      [198, 255, 94],
      [178, 172, 234],
      [240, 51, 74],
    ];
    const cards = Math.max(0, Math.min(6, s.places));
    const board = makeTex(30, 16, (x, y) => {
      for (let i = 0; i < cards; i++) {
        const cx = 1 + (i % 3) * 10;
        const cy = 1 + Math.floor(i / 3) * 8;
        if (x >= cx && x < cx + 8 && y >= cy && y < cy + 6) {
          if (y === cy || x === cx) return pack([245, 242, 236]);
          if (y - cy === 5) return pack([255, 236, 205]);
          if (y - cy === 2 && x - cx === 5) return pack([255, 213, 140]);
          if (y - cy > 2 + Math.sin(x + i)) return pack([39, 50, 73]);
          return pack(mixC(PC[i], [248, 173, 124], 0.47));
        }
      }
      return 0;
    });
    tex = { sky, screen, sleeve, clock, board };
  }

  function build(s: RoomState) {
    always = [];
    shell = [];
    hung = none();
    walls = none();
    stubs = none();
    const A = always;
    const B = hung.back;
    const Lw = hung.left;
    // the walls as slabs; the ones facing you drop to a stub, which is the cutaway
    box(walls.back, [-T, 0, -T], [RW + T, RH, 0], "wall");
    box(walls.left, [-T, 0, -T], [0, RH, RD + T], "wall2");
    box(walls.right, [RW, 0, -T], [RW + T, RH, RD + T], "wall2");
    box(walls.front, [-T, 0, RD], [RW + T, RH, RD + T], "wall");
    box(stubs.back, [-T, 0, -T], [RW + T, STUB, 0], "wall");
    box(stubs.left, [-T, 0, -T], [0, STUB, RD + T], "wall2");
    box(stubs.right, [RW, 0, -T], [RW + T, STUB, RD + T], "wall2");
    box(stubs.front, [-T, 0, RD], [RW + T, STUB, RD + T], "wall");
    face(
      shell,
      [
        [0, 0, 0],
        [RW, 0, 0],
        [RW, 0, RD],
        [0, 0, RD],
      ],
      "floor",
      { n: [0, 1, 0] },
    );
    box(shell, [-T, -0.35, -T], [RW + T, 0, RD + T], "dark");

    // Fine-grained geometry in world space. Keep the pick IDs on each piece
    // of an object, so the doors still follow its silhouette during rotation.
    function part(x: number, y: number, z: number, w: number, h: number, d: number, mat: string, b = -1) {
      box(A, [x, y, z], [x + w, y + h, z + d], mat, { b });
    }
    function pot(x: number, y: number, z: number, size: number, count: number) {
      prism(A, "y", [x, y + size * 0.43, z], size * 0.46, size * 0.43, 9, "clay", "dark");
      prism(A, "y", [x, y + size * 0.81, z], size * 0.52, size * 0.1, 9, "peach", "dark");
      for (let j = 0; j < count; j++) {
        const a = j * 2.39,
          h = (1.34 + hash2(j, 14) * 1.5) * size;
        const tip: V3 = [x + Math.sin(a) * size * 0.87, y + h, z + Math.cos(a) * size * 0.87];
        const foot: V3 = [x, y + 0.8 * size, z];
        const right: V3 = [Math.cos(a) * 0.23 * size, 0, -Math.sin(a) * 0.23 * size];
        const mid = mul(add(foot, tip), 0.5);
        mid[1] += 0.22 * size;
        face(A, [foot, add(mid, right), tip, sub(mid, right)], j % 2 ? "fern" : "leaf", { two: true });
      }
    }
    // Painted skirting, corner timbers and a continuous rim around the plinth.
    part(0, 0, 0.01, 12, 0.42, 0.13, "trim");
    part(0.01, 0, 0, 0.13, 0.42, 9, "trim");
    for (const x of [0, 11.76]) part(x, 0, 0, 0.24, RH + 0.03, 0.24, "trim");
    part(-T, RH, -T, RW + T * 2, 0.115, T + 0.07, "oak");
    part(-T, RH, 0, T + 0.07, 0.115, RD + 0.25, "oak");
    part(-T, 0, RD, RW + 2 * T, 0.105, T, "oak");
    part(RW, 0, 0, T, 0.105, RD, "oak");
    part(-T, -0.45, RD + 0.008, RW + 2 * T, 0.12, T, "trim");
    part(RW + 0.01, -0.45, 0, T, 0.12, RD + 0.25, "trim");
    for (let i = 0; i < 13; i++) part(0.12, 0.05, i * 0.72, 0.055, 2.77, 0.055, "trim");
    part(0.09, 2.77, 0, 0.15, 0.11, 9, "oak");
    // A broad casement overlooking the river, deep reveals, pleated curtains.
    const win = ID.window;
    face(
      B,
      [
        [WIN.x0, WIN.y1, 0.05],
        [WIN.x1, WIN.y1, 0.05],
        [WIN.x1, WIN.y0, 0.05],
        [WIN.x0, WIN.y0, 0.05],
      ],
      "sky",
      { n: [0, 0, 1], b: win },
    );
    part(4.52, 2.76, 0.04, 6.91, 0.16, 0.53, "oak", win);
    for (const x of [4.78, 6.78, 9.12, 11.12]) part(x, 2.9, 0.05, 0.106, 3.04, 0.17, "trim", win);
    for (const y of [2.92, 5.04, 5.87]) part(4.77, y, 0.05, 6.47, 0.1, 0.17, "trim", win);
    part(4.01, 6, 0.22, 7.85, 0.06, 0.09, "brass", win);
    for (let i = 0; i < 6; i++)
      for (const x of [4.12 + i * 0.135, 11.02 + i * 0.135]) {
        part(x, 2.52 + (i % 3) * 0.06, 0.22 + (i % 2) * 0.08, 0.14, 3.5, 0.15, i % 2 ? "clay" : "peach", win);
      }
    // Shelves wrap the reading end of the room.
    for (const z of [0.29, 2.46, 4.64]) part(0.05, 3.35, z, 0.6, 2.58, 0.1, "oak", ID.shelf);
    for (const y of [3.32, 4.48, 5.82]) part(0.06, y, 0.25, 0.71, 0.12, 4.6, "oak", ID.shelf);
    for (let j = 0; j < 4; j++) {
      const n = j === 0 ? Math.max(1, s.posts) : [0, 6, 5, 4][j];
      const y = j < 2 ? 3.44 : 4.6;
      for (let i = 0; i < n; i++) {
        const h = 0.68 + 0.33 * hash2(i, j);
        const z = 0.46 + (j % 2) * 2.15 + i * 0.276;
        part(0.16, y, z, 0.46, h, 0.24, "book" + ((i + 4 * j) % 6), ID.shelf);
        part(0.62, y + h * 0.68, z + 0.02, 0.02, 0.055, 0.2, "ivory", ID.shelf);
      }
    }
    pot(0.52, 4.6, 4.11, 0.42, 9);
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 5 + j * 3; i++) {
        const x = 0.72 + 0.08 * Math.sin(i + j),
          z = 3.93 + j * 0.24;
        part(x, 4.8 - i * 0.147, z, 0.15, 0.17, 0.13, (j + i) % 2 ? "fern" : "leaf", ID.shelf);
      }
    }
    // A brass-framed board of travel cards next to a live Toulouse clock.
    part(0.21, 3.46, 5.25, 0.13, 2.14, 3.29, "oak", ID.board);
    part(0.34, 3.56, 5.35, 0.04, 1.94, 3.09, "cork", ID.board);
    face(
      Lw,
      [
        [0.4, 5.39, 5.46],
        [0.4, 5.39, 8.35],
        [0.4, 3.67, 8.35],
        [0.4, 3.67, 5.46],
      ],
      "board",
      { n: [1, 0, 0], b: ID.board },
    );
    face(
      B,
      [
        [1.94, 5.69, 0.06],
        [3.36, 5.69, 0.06],
        [3.36, 4.27, 0.06],
        [1.94, 4.27, 0.06],
      ],
      "clock",
      { n: [0, 0, 1], b: ID.clock },
    );
    // The string lights over the record collection are individual bulbs.
    for (let i = 0; i < 42; i++) {
      const z = 4.74 + i * 0.102,
        y = 6.26 - 0.48 * Math.sin((Math.PI * i) / 42);
      part(0.33, y, z, 0.044, 0.052, 0.11, "dark");
      if (i % 5 === 1) part(0.3, y - 0.125, z, 0.13, 0.16, 0.13, "bulb");
    }
    // Carved desk with a pedestal of narrow drawers and inset pulls.
    part(4.18, 2.34, 0.32, 7.2, 0.25, 2.32, "oak");
    part(4.28, 2.18, 0.39, 6.92, 0.17, 2.17, "trim");
    for (const z of [0.5, 2.25]) part(4.4, 0, z, 0.21, 2.34, 0.21, "trim");
    part(9.43, 0.09, 0.43, 1.69, 2.13, 2.04, "wood");
    for (let i = 0; i < 4; i++) {
      part(9.48, 0.19 + i * 0.492, 2.47, 1.6, 0.46, 0.075, "oak");
      part(10, 0.47 + i * 0.492, 2.545, 0.53, 0.066, 0.079, "brass");
    }
    // A low widescreen workstation, matching speakers, mechanical keyboard and mouse.
    const pc = ID.computer;
    part(6.45, 2.59, 0.66, 1.52, 0.11, 0.73, "metal", pc);
    part(7.02, 2.69, 0.78, 0.38, 0.91, 0.22, "metal", pc);
    part(5.43, 3.04, 0.92, 3.67, 2.01, 0.22, "dark", pc);
    part(5.44, 3.04, 1.14, 3.65, 0.16, 0.08, "metal", pc);
    face(
      A,
      [
        [5.53, 4.95, 1.151],
        [9, 4.95, 1.151],
        [9, 3.21, 1.151],
        [5.53, 3.21, 1.151],
      ],
      "screen",
      { n: [0, 0, 1], b: pc },
    );
    part(8.86, 3.09, 1.22, 0.075, 0.05, 0.01, "bulb", pc);
    part(5.62, 2.59, 1.46, 3.6, 0.025, 1.07, "cloth", pc);
    part(6.12, 2.62, 1.68, 2.16, 0.11, 0.69, "dark", pc);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 12; j++) {
        if (i === 3 && j > 2 && j < 8) continue;
        part(
          6.18 + j * 0.17,
          2.73,
          1.72 + i * 0.161,
          j === 2 && i === 3 ? 0.99 : 0.139,
          0.059,
          0.126,
          j === 0 && i === 0 ? "peach" : j > 9 ? "metal" : "ivory",
          pc,
        );
      }
    part(8.57, 2.62, 1.76, 0.3, 0.14, 0.48, "ivory", pc);
    part(8.68, 2.76, 1.83, 0.065, 0.028, 0.13, "dark", pc);
    for (const x of [4.68, 9.29]) {
      part(x, 2.59, 0.96, 0.53, 0.98, 0.58, "wood", pc);
      for (const y of [2.73, 3.21]) part(x + 0.08, y, 1.54, 0.37, 0.31, 0.06, "dark", pc);
    }
    // An amber banker's lamp, and a stack of three stamped envelopes.
    prism(A, "y", [5.03, 2.68, 1.98], 0.35, 0.09, 14, "brass", "brass", { b: ID.lamp });
    part(4.98, 2.76, 1.92, 0.095, 1.22, 0.095, "brass", ID.lamp);
    for (let i = 0; i < 5; i++)
      prism(A, "y", [5.03, 3.87 + i * 0.09, 1.97], 0.49 - 0.046 * i, 0.05, 12, i === 0 ? "bulb" : "peach", "clay", {
        b: ID.lamp,
      });
    pot(10.61, 2.59, 0.91, 0.77, 15);
    for (let i = 0; i < 3; i++)
      part(9.72 + i * 0.06, 2.59 + i * 0.068, 1.68 + i * 0.03, 1.11, 0.065, 0.65, "ivory", ID.tray);
    part(10.66, 2.8, 1.79, 0.19, 0.02, 0.17, "clay", ID.tray);
    part(10.01, 2.8, 2.13, 0.53, 0.02, 0.047, "cork", ID.tray);
    // Bentwood chair.
    for (const x of [6.41, 7.85]) for (const z of [3.1, 4.19]) part(x, 0, z, 0.145, 1.46, 0.145, "wood");
    part(6.28, 1.38, 2.98, 1.84, 0.12, 1.47, "oak");
    part(6.32, 1.5, 3.02, 1.76, 0.23, 1.39, "fern");
    for (const x of [6.41, 7.85]) part(x, 1.52, 4.19, 0.145, 1.55, 0.14, "wood");
    for (const y of [2.23, 2.7]) part(6.32, y, 4.28, 1.76, 0.39, 0.18, "oak");
    // Upholstered daybed with a quilt and a ginger cat on the cushions.
    part(0.12, 0.24, 0.31, 2.09, 0.49, 4.49, "trim");
    part(0.13, 0.74, 0.34, 0.44, 1.76, 4.37, "cloth");
    for (let j = 0; j < 3; j++) {
      part(0.58, 0.68, 0.5 + j * 1.35, 1.69, 0.49, 1.31, "velvet");
      part(0.49, 1.14, 0.5 + j * 1.35, 0.31, 1.08, 1.31, "velvet");
    }
    for (const z of [0.21, 4.5]) part(0.19, 0.62, z, 2.04, 1.02, 0.35, "cloth");
    part(0.78, 1.15, 0.66, 0.42, 0.92, 1.03, "peach");
    part(0.8, 1.15, 3.36, 0.41, 0.81, 0.94, "ivory");
    for (let i = 0; i < 8; i++) {
      const m = i % 3 ? "clay" : "peach";
      part(1.25, 1.17, 3.28 + i * 0.135, 1.08, 0.054, 0.14, m);
      part(2.26, 0.46, 3.28 + i * 0.135, 0.077, 0.72, 0.14, m);
    }
    part(1.03, 1.17, 1.88, 0.84, 0.33, 1.21, "ginger");
    part(1.05, 1.5, 1.92, 0.8, 0.09, 1.1, "ginger");
    part(1.94, 1.17, 1.61, 0.21, 0.08, 0.19, "ivory");
    part(1.94, 1.17, 1.9, 0.21, 0.08, 0.19, "ivory");
    part(1.11, 1.59, 2, 0.66, 0.12, 0.97, "ginger");
    for (const z of [2.12, 2.42, 2.72]) part(1.31, 1.59, z, 0.46, 0.132, 0.14, "clay");
    part(1.3, 1.17, 1.47, 0.68, 0.56, 0.67, "ginger");
    for (const z of [1.49, 1.97]) {
      part(1.43, 1.73, z, 0.26, 0.11, 0.15, "ginger");
      part(1.51, 1.84, z, 0.14, 0.08, 0.11, "ginger");
      part(1.98, 1.44, z + 0.03, 0.018, 0.041, 0.127, "dark");
    }
    part(1.98, 1.26, 1.68, 0.04, 0.16, 0.27, "ivory");
    part(1.86, 1.17, 2.19, 0.18, 0.19, 0.94, "ginger");
    part(1.88, 1.17, 2.01, 0.19, 0.17, 0.23, "ivory");
    pot(3, 0, 1.1, 1.21, 22);
    // A low rack of LPs and a vintage stereo receiver on the cabinet.
    part(0.21, 1.91, 7.88, 1.58, 0.65, 0.49, "trim", ID.turntable);
    for (let i = 0; i < 8; i++) part(0.4 + i * 0.154, 2.01, 8.371, 0.077, 0.42, 0.015, "dark", ID.turntable);
    part(0.03, 1.95, 6.17, 0.2, 1.21, 1.58, "trim", ID.turntable);
    for (let j = 0; j < 3; j++) part(0.23, 2.23 + j * 0.245, 6.24, 0.035, 0.115, 1.42, "metal", ID.turntable);
    // Woven floor rug, low oak table and a cup of coffee.
    face(
      A,
      [
        [2.69, 0.021, 3.21],
        [10.49, 0.021, 3.21],
        [10.49, 0.021, 8.38],
        [2.69, 0.021, 8.38],
      ],
      "rug",
      { n: [0, 1, 0] },
    );
    for (const x of [3.82, 5.73]) for (const z of [5.26, 6.33]) part(x, 0.02, z, 0.17, 0.93, 0.17, "trim");
    part(3.54, 0.94, 5, 2.64, 0.19, 1.81, "oak");
    for (let i = 0; i < 3; i++) {
      part(3.84 + i * 0.046, 1.13 + i * 0.134, 5.28, 0.82, 0.127, 1.14, "book" + i);
      part(4.66 + i * 0.046, 1.16 + i * 0.134, 5.29, 0.02, 0.072, 1.11, "ivory");
    }
    prism(A, "y", [5.54, 1.36, 6.16], 0.208, 0.23, 12, "ivory", "dark");
    part(5.72, 1.26, 6.11, 0.15, 0.23, 0.09, "ivory");
    // Tall floor lamp, ribbed paper shade.
    prism(A, "y", [11.28, 0.13, 5.53], 0.54, 0.13, 12, "brass", "brass");
    part(11.22, 0.26, 5.48, 0.12, 3.77, 0.12, "brass");
    for (let j = 0; j < 9; j++) {
      const r = 0.64 + 0.18 * Math.sin((Math.PI * j) / 8);
      prism(A, "y", [11.28, 3.6 + j * 0.157, 5.53], r, 0.079, 16, j % 2 ? "silk" : "bulb", "silk");
    }
    pot(10.68, 0, 7.5, 0.85, 15);

    /* the record cabinet and its deck, standing against the left wall */
    box(A, [0, 0, 5.2], [1.9, 1.9, 8.5], "wood", { b: ID.turntable });
    for (let i = 0; i < 14; i++) {
      const spine = 5.34 + 0.22 * i;
      box(A, [1.9, 0.18, spine], [1.96, 1.71, spine + 0.17], `book${i % BOOKS.length}`, { b: ID.turntable });
    }
    box(A, [0.15, 1.9, 5.5], [1.8, 2.15, 7.8], "dark", { b: ID.turntable });
    prism(A, "y", [0.95, 2.22, 6.5], 0.62, 0.07, 18, "dark", "record", { b: ID.turntable });
    box(A, [1.45, 2.15, 7.2], [1.65, 2.55, 7.4], "metal", { b: ID.turntable });
    const a0: V3 = [1.55, 2.5, 7.3];
    const to: V3 = s.playing ? [1.0, 2.36, 6.85] : [1.55, 2.36, 7.15];
    const side = norm(cross(norm(sub(to, a0)), [0, 1, 0]));
    const w = 0.06;
    face(
      A,
      [add(a0, mul(side, -w)), add(a0, mul(side, w)), add(to, mul(side, w)), add(to, mul(side, -w))],
      "metal",
      {
        b: ID.turntable,
        two: true,
        n: [0, 1, 0],
      },
    );
    face(
      A,
      [
        [2.0, 1.75, 5.9],
        [2.0, 1.75, 7.5],
        [2.35, 0, 7.5],
        [2.35, 0, 5.9],
      ],
      "sleeve",
      { b: ID.turntable, n: norm([1, 0.2, 0]) },
    );
  }

  function frame(R: Raster, { yaw, pitch, moving, lit }: Pose) {
    if (!state || !tex) return;
    const top = band.bottom > band.top ? band.top : 0;
    const bottom = band.bottom > band.top ? band.bottom : R.h;
    const h = bottom - top;
    const scale = Math.min(R.w / 16.6, h / (7.12 * Math.cos(pitch) + 15.6 * Math.sin(pitch) + 0.65));
    const cam = makeCam(yaw, pitch, scale, R.w / 2, top + h * 0.5, [RW / 2, 3, RD / 2]);
    const up = (k: Walls) => cam.facing(INSIDE[k]) > 0.05;
    const sides = Object.keys(INSIDE) as Walls[];
    const shown: Face[] = [...always];
    for (const k of sides) if (up(k)) shown.push(...hung[k]);
    shown.push(...shell);
    for (const k of sides) shown.push(...(up(k) ? walls[k] : stubs[k]));

    R.c.fill(0);
    clearDepth(R);
    const s = state;
    const T_ = tex;
    const amb = AMBIENT[s.phase] + (s.lamp ? 0.055 : 0);
    const lampOn = s.lamp ?? (s.phase === "night" || s.phase === "dusk");
    const sunIn = s.phase === "day" ? 0.75 : s.phase === "dawn" ? 0.4 : s.phase === "dusk" ? 0.3 : 0;
    const lampK = s.phase === "night" ? 1.25 : 0.7;
    const sunWarm = s.phase !== "day" ? 0.7 : 0;
    const PAPER = pack([236, 230, 220]);
    const PAPER2 = pack([216, 181, 152]);
    const GROOVE = pack([24, 26, 40]);
    // what doesn't change across a face, worked out once per face (draw goes a face at a time)
    let cf: Face | null = null;
    let kind = 0;
    let base = 0;
    let sunLam = 0;
    let cool: number[] = ramps.wall[0];
    let warmR: number[] = ramps.wall[1];
    let tx: Tex | null = null;
    draw(R, shown, cam, (f, u, v, wx, wy, wz, x, y) => {
      const bx = b4(x, y);
      if (f.mat === "bulb") return pack(lampOn ? [255, 224, 142] : [158, 133, 126]);
      if (f.mat === "silk") return pack(lampOn ? [255, 173, 85] : [123, 101, 93]);
      if (f !== cf) {
        cf = f;
        const m = f.mat;
        tx =
          m === "sky"
            ? T_.sky
            : m === "screen"
              ? T_.screen
              : m === "board"
                ? T_.board
                : m === "clock"
                  ? T_.clock
                  : m === "sleeve"
                    ? T_.sleeve
                    : null;
        kind = tx
          ? 1
          : m === "paper"
            ? 2
            : m === "shade"
              ? 3
              : m === "record"
                ? 4
                : m === "floor"
                  ? 5
                  : m === "rug"
                    ? 6
                    : 0;
        const n = f.n;
        base =
          amb * (0.55 + 0.45 * Math.max(0, n[1] * 1.2 + n[2] * 0.68 + n[0] * 0.14)) +
          (lit >= 0 && f.b === lit ? 0.2 : 0);
        sunLam = sunIn ? Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]) * sunIn : 0;
        [cool, warmR] = ramps[m] ?? ramps.wall;
      }
      switch (kind) {
        case 1:
          return sample(tx!, u, v);
        case 2:
          return bx < 0.7 ? PAPER : PAPER2;
        case 3:
          return lampOn
            ? f.side === "top" || bx < 0.3
              ? P.lightHot
              : P.light
            : bx < 0.5
              ? ramps.metal[0][2]
              : ramps.metal[0][3];
        case 4: {
          const r = Math.sqrt((wx - 0.95) * (wx - 0.95) + (wz - 6.5) * (wz - 6.5));
          if (r < 0.18) return P.flare;
          return ((r * 30) | 0) % 2 ? P.oceanNight : GROOVE;
        }
      }
      // ambient, the window's patch of sun, the lamp
      let l = base;
      if (f.mat === "wall" || f.mat === "wall2") {
        base = Math.max(0.08, 0.14 + wy * 0.033 + 0.095 * Math.cos(wz * 1.43));
        l = base;
        if (wy < 2.77) l *= 0.6;
        if (f.mat === "wall2" && wy > 5.45) l += 0.12;
      }
      let warm = 0;
      if (sunLam && wz > 0.05) {
        const k = -wz / SUN[2];
        const hx = wx + k * SUN[0];
        const hy = wy + k * SUN[1];
        if (hx > WIN.x0 && hx < WIN.x1 && hy > WIN.y0 && hy < WIN.y1) {
          l +=
            sunLam *
            Math.min(1, (hx - WIN.x0) * 1.7, (WIN.x1 - hx) * 1.7, (hy - WIN.y0) * 1.7, (WIN.y1 - hy) * 1.7);
          warm = sunWarm;
        }
      }
      if (lampOn) {
        const dx = LAMP[0] - wx;
        const dy = LAMP[1] - wy;
        const dz = LAMP[2] - wz;
        const d2 = dx * dx + dy * dy + dz * dz;
        const n = f.n;
        const dot = n[0] * dx + n[1] * dy + n[2] * dz;
        if (dot > 0) {
          const k = (dot / Math.sqrt(d2) / (1 + d2 * 0.09)) * lampK;
          l += k;
          if (k * 1.6 > warm) warm = k * 1.6;
        }
      }
      // Window light, contact shadows and the two pools of lamplight.
      const lx = wx - 11.28,
        lz = wz - 5.53;
      const distance = lx * lx + lz * lz + (wy - 4.24) ** 2;
      if (lampOn) {
        const facing = Math.max(0.12, -f.n[0] * lx + f.n[1] * (4.24 - wy) - f.n[2] * lz);
        const light = (0.9 * facing) / (1 + distance * 0.38) / Math.sqrt(0.1 + distance);
        l += light;
        warm = Math.max(warm, Math.min(1, light * 2.7));
      }
      if (wy < 0.85 && kind !== 6 && kind !== 5) l *= 0.68 + wy * 0.34;
      if (kind === 5 || kind === 6) {
        const shade = (x: number, z: number, w: number, d: number) =>
          Math.max(0, 1 - ((wx - x) / w) ** 2 - ((wz - z) / d) ** 2);
        l *=
          1 -
          0.81 *
            Math.max(
              shade(4.85, 5.88, 2, 1.53),
              shade(7.21, 3.8, 1.66, 1.48),
              shade(10.8, 5.53, 0.89, 0.87),
              shade(10.68, 7.5, 1.14, 1.1),
              shade(7.6, 1, 5, 2.2),
              shade(0.75, 4.52, 2.3, 7),
            );
        const p = wz * 1.78;
        if (kind === 5) {
          if (p % 1 < 0.044 || (wx * 0.22 + Math.floor(p) * 0.37) % 1 < 0.005) l *= 0.64;
          if (wy < 0.1 && wz > 4.5) l += 0.067;
          l += 0.075 * (hash2(Math.floor(p), Math.floor(wx * 0.22 + Math.floor(p) * 0.37)) - 0.5);
        } else {
          const u1 = Math.floor(u * 81),
            v1 = Math.floor(v * 55);
          const edge = Math.min(u1, 80 - u1, v1, 54 - v1);
          const diamond = Math.abs(((u1 + 1) % 27) - 13) + Math.abs((v1 % 27) - 13);
          const medallion = diamond < 10;
          const blue = edge < 2 || edge === 6 || edge === 8 || (medallion && diamond > 4);
          const cream =
            edge === 2 ||
            edge === 7 ||
            (edge < 6 && (u1 + v1) % 4 < 2) ||
            diamond === 9 ||
            diamond === 4 ||
            diamond === 0;
          const dye = cream ? ramps.ivory : blue ? ramps.cloth : ramps.clay;
          cool = dye[0];
          warmR = dye[1];
          l += 0.08;
        }
      }
      // Smooth the temperature transition without a full-resolution shader.
      const i = clamp(Math.floor(l * (cool.length - 1) * 1.12 + bx), 0, cool.length - 1);
      const a = cool[i],
        b = warmR[i],
        k = clamp(warm, 0, 1);
      if (!k) return a;
      const blend = (shift: number) => Math.round(((a >>> shift) & 255) * (1 - k) + ((b >>> shift) & 255) * k);
      return (0xff000000 | blend(0) | (blend(8) << 8) | (blend(16) << 16)) >>> 0;
    });

    // A soft glow around the luminous paper lantern, bulbs and monitor.
    if (lampOn) {
      const bloom = (p: V3, radius: number, amount: number, tint: RGB) => {
        const [cx, cy] = cam.proj(p),
          r = radius * scale;
        for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(R.h, cy + r); y++) {
          for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(R.w, cx + r); x++) {
            const t = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
            const i = y * R.w + x,
              c = R.c[i];
            if (t <= 0 || !c) continue;
            const k = t * t * t * amount;
            const bloomChannel = (index: number) =>
              Math.min(255, ((c >>> (index * 8)) & 255) + tint[index] * k) | 0;
            R.c[i] = (0xff000000 | bloomChannel(0) | (bloomChannel(1) << 8) | (bloomChannel(2) << 16)) >>> 0;
          }
        }
      };
      const gold: RGB = [255, 148, 60];
      bloom([11.28, 4.24, 5.53], 2.42, 0.37, gold);
      bloom([5.03, 3.87, 1.97], 1.53, 0.39, gold);
      bloom([7, 3.8, 1.2], 2.6, 0.12, [58, 178, 255]);
      for (let j = 1; j < 42; j += 5)
        bloom([0.36, 6.17 - 0.48 * Math.sin((Math.PI * j) / 42), 4.74 + j * 0.102], 0.78, 0.42, gold);
    }

    // where each thing landed, once it has stopped moving (the doors follow)
    if (!moving) {
      const x0 = new Array(THINGS.length).fill(Infinity);
      const y0 = new Array(THINGS.length).fill(Infinity);
      const x1 = new Array(THINGS.length).fill(-Infinity);
      const y1 = new Array(THINGS.length).fill(-Infinity);
      const id = R.id;
      for (let yy = 0, k = 0; yy < R.h; yy++)
        for (let xx = 0; xx < R.w; xx++, k++) {
          const i = id[k];
          if (i < 0 || i >= THINGS.length) continue;
          if (xx < x0[i]) x0[i] = xx;
          if (xx > x1[i]) x1[i] = xx;
          if (yy < y0[i]) y0[i] = yy;
          if (yy > y1[i]) y1[i] = yy;
        }
      found = {};
      THINGS.forEach((t, i) => {
        if (x1[i] >= x0[i]) found[t] = { x: x0[i], y: y0[i], w: x1[i] - x0[i] + 1, h: y1[i] - y0[i] + 1 };
      });
    }
  }

  return {
    /** what's live in the room; the cover as 16×16 packed pixels */
    set(s: RoomState, art: Uint32Array | null) {
      state = s;
      cover = art;
      textures(s);
      build(s);
    },
    /** the band the room sits in, between the menu bar and the Dock, in cells */
    setBand(top: number, bottom: number) {
      band = { top, bottom };
    },
    /** where each thing with a door landed, in cells (absent: out of sight) */
    boxes: () => found,
    frame,
  };
}

/** a cover image as 16×16 packed pixels for the sleeve (null when it can't be read: no CORS) */
export function coverPixels(img: CanvasImageSource | null): Uint32Array | null {
  if (!img) return null;
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    const out = new Uint32Array(256);
    for (let i = 0; i < 256; i++) out[i] = pack([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
    return out;
  } catch {
    return null;
  }
}
