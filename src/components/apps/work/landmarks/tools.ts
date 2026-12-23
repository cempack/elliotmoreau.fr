import { Cubes, CUBE } from "@/components/room/cubes";
import { mottled, noise, TAU, type Landmark, type Moving } from "./kit";

type Ink = string | ((x: number, y: number, z: number) => string | null);
const inkAt = (c: Ink, x: number, y: number, z: number) => (typeof c === "string" ? c : c(x, y, z));

/** a block with round corners, seen from the front */
function soft(c: Cubes, x: number, y: number, z: number, w: number, h: number, d: number, r: number, ink: Ink) {
  for (let k = 0; k < d; k++) {
    // the front and back edges are rounded off too
    const e = k === 0 || k === d - 1 ? 1 : 0;
    for (let j = e; j < h - e; j++)
      for (let i = e; i < w - e; i++) {
        const [a, b] = [Math.max(r - i - 0.5, i + 0.5 - (w - r), 0), Math.max(r - j - 0.5, j + 0.5 - (h - r), 0)];
        if (a * a + b * b > r * r) continue;
        const on = inkAt(ink, x + i, y + j, z + k);
        if (on) c.set(x + i, y + j, z + k, on);
      }
  }
  return c;
}
/** a wheel, its axle pointing at whoever is looking */
function wheel(c: Cubes, x: number, y: number, z: number, r: number, d: number, ink: Ink) {
  for (let k = 0; k < d; k++)
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        if (i * i + j * j > r * r + 0.6) continue;
        const on = inkAt(ink, i, j, k);
        if (on) c.set(x + i, y + j, z + k, on);
      }
  return c;
}
/** a letter or a sign written in cubes, from its top left corner */
function write(c: Cubes, x: number, y: number, z: number, rows: string[], ink: string, glow = 0) {
  rows.forEach((row, j) => [...row].forEach((p, i) => void (p === "#" && c.set(x + i, y - j, z, ink, glow))));
  return c;
}
/** the mountain of Arch Linux */
const PEAK = ["....#....", "....#....", "...###...", "...###...", "..#####..", "..##.##..", ".##...##.", ".##...##.", "##.....##"];

/** Euclide: the teacher's big compasses, drawing on squared paper in front of a set square. */
export function blackboard(): Landmark {
  const still = new Cubes().box(-13, 0, -10, 27, 2, 21, mottled(["#9a5f34", "#a86a3b", "#8d5630"], 9, 1));
  still.box(-12, 2, -8, 25, 1, 18, (x, _, z) => ((x + 60) % 4 === 0 || (z + 60) % 4 === 0 ? "#bcd4ee" : "#fbfaf4"));
  const [R, mid] = [8, 1];
  const on = (a: number) => [Math.cos(a) * R, mid + Math.sin(a) * R];
  const corners = [0.35, 2.5, 4.5].map(on);
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % 3];
    for (let k = 0; k <= 30; k++) still.set(ax + ((bx - ax) * k) / 30, 2, az + ((bz - az) * k) / 30, "#e0533d");
  });
  for (let a = 0; a < 80; a++) still.set(on((a / 80) * TAU)[0], 2, on((a / 80) * TAU)[1], "#1f57c3");
  // the set square stands behind, hollow, with its marks
  const H = 27;
  for (let y = 0; y < H; y++) {
    const w = Math.round((1 - y / H) * 25);
    for (let x = 0; x < w; x++) {
      const inside = x > 4 && y > 4 && x + (y * 25) / H < 25 - 7;
      if (!inside) still.box(-12 + x, 3 + y, -8, 1, 1, 2, y === 0 && x % 2 ? "#a34a12" : "#ff9b3d");
    }
  }
  const legs = new Cubes();
  for (let i = 0; i <= 25; i++) {
    const k = i / 25;
    const steel = i < 3 ? "#39404e" : i % 9 === 4 ? "#eef2f8" : "#5877b8";
    legs.box(Math.round(4 * k), i, 0, 2, 1, 2, steel);
    legs.box(Math.round(R - 4 * k), i, 0, 2, 1, 2, i < 2 ? "#1d2230" : i < 5 ? "#f1c98f" : i < 12 ? "#ffc531" : "#46629f");
  }
  legs.box(3, 13, 0, 4, 1, 2, "#eef2f8").ball(5, 26, 1, 2.9, "#f2b632").box(4, 29, 0, 2, 5, 2, "#39404e");
  return {
    still,
    moving: [
      {
        cubes: legs,
        at: [0, 3, mid],
        // round, a rest, and round again
        move: (o, t) => {
          const k = (t * 0.14) % 1;
          const s = Math.min(1, k / 0.72);
          o.rotation.y = 0.5 - (s * s * (3 - 2 * s) + Math.floor(t * 0.14)) * TAU;
        },
      },
    ],
  };
}

/** OmaPods: the case is open and the two of them are floating out of it. */
export function airpods(): Landmark {
  const shell: Ink = (_, y) => (y < 4 ? "#e3e6ec" : "#f8f9fc");
  const still = soft(new Cubes(), -13, 0, -8, 27, 2, 17, 1, "#d9603f");
  soft(still, -11, 2, -6, 23, 15, 13, 5, shell);
  still.clear(-12, 15, -7, 25, 3, 15);
  // the two hollows, and the little light
  for (const s of [-1, 1]) still.clear(s * 5 - 2, 10, -3, 5, 5, 7).box(s * 5 - 2, 9, -3, 5, 1, 7, "#aab2c1");
  still.box(0, 9, 6, 1, 1, 1, "#4fe07d", 1);
  const lid = new Cubes();
  soft(lid, -11, -6, 0, 23, 14, 13, 5, shell);
  lid.clear(-12, -7, -1, 25, 7, 15).clear(-8, 0, 2, 17, 4, 9);
  const pod = (s: number) => {
    const c = new Cubes().box(-1, -9, 0, 3, 10, 3, "#f8f9fc").box(-1, -10, 0, 3, 1, 3, "#aeb6c4").ball(0, 3, 1, 4.1, "#ffffff");
    return c.ball(-s * 3, 3, 3, 2.3, "#dfe3ea").box(-1, 5, 5, 3, 1, 1, "#39404e").box(s * 1, -3, 3, 1, 4, 1, "#39404e");
  };
  const float = (s: number): Moving => ({
    cubes: pod(s),
    at: [s * 5.4, 23, 1],
    move: (o, t) => {
      o.position.y += Math.sin(t * 1.5 + s) * 1.6 * CUBE;
      o.rotation.set(0, s * 0.35 + Math.sin(t * 0.9 + s) * 0.25, s * -0.09);
    },
  });
  return { still, moving: [{ cubes: lid, at: [0, 15, -7], move: (o, t) => void (o.rotation.x = -1.32 + 0.05 * Math.sin(t * 1.5)) }, float(-1), float(1)] };
}

/** Proton Pass: a shield with a lock in it, the key, and four hidden letters. */
export function shield(): Landmark {
  const still = soft(new Cubes(), -13, 0, -7, 27, 4, 16, 1, "#2a1a5e");
  for (let n = 0; n < 4; n++) {
    const x = -9 + n * 6;
    write(still, x - 1, 3, 9, ["#.#", ".#.", "#.#"], "#ffd36b", 1);
  }
  const H = 30;
  for (let y = 0; y < H; y++) {
    const half = y > 15 ? 12 : Math.round(12 * Math.sin((Math.min(1, (y + 2) / 17) * Math.PI) / 2) ** 0.85);
    const top = y > 26 ? 3 * (y - 26) : 0;
    for (let x = -half; x <= half; x++) {
      if (top && Math.abs(x) > 3 && Math.abs(x) < 3 + top) continue;
      const rim = half - Math.abs(x) < 2 || y > 27;
      const ink = rim ? "#efe6ff" : x + y * 0.8 < 6 ? "#5a35e0" : x + y * 0.8 < 16 ? "#7a50f5" : "#a47bff";
      still.box(x, 4 + y, rim ? -3 : -2, 1, 1, rim ? 6 : 4, ink);
    }
  }
  still.ball(0, 24, 2, 3.4, (_, __, z) => (z >= 1 ? "#1a0f42" : null), 0, [1, 1, 0.4]);
  for (let j = 0; j < 7; j++) still.box(-1 - Math.floor(j / 4), 15 + 6 - j, 1, 3 + 2 * Math.floor(j / 4), 1, 2, "#1a0f42");
  const key = new Cubes();
  for (let a = 0; a < 26; a++) key.box(Math.round(Math.cos((a / 26) * TAU) * 3.6), Math.round(Math.sin((a / 26) * TAU) * 3.6) + 6, 0, 2, 2, 2, "#ffc531");
  key.box(0, -10, 0, 2, 13, 2, "#f2ae1c").box(2, -10, 0, 3, 2, 2, "#ffc531").box(2, -6, 0, 2, 2, 2, "#ffc531");
  return {
    still,
    moving: [{ cubes: key, at: [10, 16, 9], move: (o, t) => {
      o.position.y += Math.sin(t * 1.4) * 1.3 * CUBE;
      o.rotation.set(0, Math.sin(t * 0.8) * 0.9, 0.22);
    } }],
  };
}

/** SongRec: an old stage microphone that has heard something. */
export function microphone(): Landmark {
  const still = new Cubes().drum(0, 0, 0, 9, 2, "#2b2430").drum(0, 2, 0, 6, 1, "#453a4b").drum(0, 3, 0, 1.4, 10, "#c5ccd8");
  still.box(-6, 12, -1, 13, 2, 3, "#8f97a8").box(-8, 13, -1, 2, 10, 3, "#8f97a8").box(7, 13, -1, 2, 10, 3, "#8f97a8");
  still.ball(0, 24, 0, 8, (x, y, z) => {
    if (Math.abs(x) < 1.5 && z > 0) return "#f7f9fc";
    if (y === 24 || y === 23) return "#e8412f";
    return y % 2 ? "#3a3542" : "#dfe5ee";
  }, 0, [0.88, 1.3, 0.82]);
  const inks = ["#e8412f", "#ff7a2f", "#ffb52e", "#ffd95a", "#7ed0a4", "#38b6b1", "#2f7cc4"];
  const bars = inks.map((ink, n): Moving => ({
    cubes: new Cubes().box(-1, 0, 0, 3, 26, 2, ink, 0.25),
    at: [-12 + n * 4, 0, -9],
    move: (o, t) => void (o.scale.y = 0.5 + 0.28 * Math.sin(t * (3.1 + n * 0.47) + n * 1.7) + 0.18 * Math.sin(t * 7.3 + n * 2.9)),
  }));
  const note = (two: boolean) => {
    const c = new Cubes().ball(0, 0, 0, 1.8, "#fff6df", 0.35, [1.15, 0.9, 0.5]).box(1, 0, 0, 1, 8, 1, "#fff6df", 0.35);
    return two ? c.ball(6, 1, 0, 1.8, "#fff6df", 0.35, [1.15, 0.9, 0.5]).box(7, 1, 0, 1, 8, 1, "#fff6df", 0.35).box(1, 7, 0, 7, 2, 1, "#fff6df", 0.35) : c.box(2, 6, 0, 2, 1, 1, "#fff6df", 0.35).box(3, 4, 0, 1, 2, 1, "#fff6df", 0.35);
  };
  const rise = (from: number, x: number, two: boolean): Moving => ({
    cubes: note(two),
    at: [x, 23, 6],
    move: (o, t) => {
      const k = (t * 0.17 + from) % 1;
      o.position.x += Math.sin(k * 7) * 1.6 * CUBE;
      o.position.y += k * 13 * CUBE;
      o.rotation.z = Math.sin(k * 9) * 0.2;
      o.scale.setScalar(Math.max(0.001, Math.min(1, Math.sin(k * Math.PI) * 1.8) * 0.9));
    },
  });
  return { still, moving: [...bars, rise(0.3, 9, true), rise(0.8, -13, false)] };
}

/** Arch extra: everything in the catalogue, from a machine. */
export function vending(): Landmark {
  const [blue, deep] = ["#1793d1", "#0f6fa3"];
  const still = new Cubes().box(-11, 0, -7, 23, 2, 15, "#23303c").box(-10, 2, -7, 21, 29, 14, (x) => (x === -10 || x === 10 ? deep : blue));
  // the window, lit from the back
  still.clear(-8, 10, 2, 13, 19, 5).box(-8, 10, 1, 13, 19, 1, "#fff2cf", 0.55);
  const inks = ["#e8412f", "#ffc531", "#7a50f5", "#39a45c", "#ff8a3c", "#f7f3ea", "#d6467f", "#2f7f86"];
  for (let r = 0; r < 4; r++) {
    still.box(-8, 10 + r * 5, 2, 13, 1, 4, "#c8d4de");
    for (let n = 0; n < 4; n++) {
      const ink = inks[(r * 3 + n * 5 + (r > 1 ? 1 : 0)) % inks.length];
      still.box(-7 + n * 3, 11 + r * 5, 3, 2, 3, 2, ink).box(-7 + n * 3, 12 + r * 5, 5, 2, 1, 1, n % 2 ? "#ffffff" : ink);
    }
  }
  // the keys, the slot, and the flap the parcel falls behind
  still.box(6, 20, 7, 4, 7, 1, "#e9eef3");
  for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) still.box(6 + i * 2, 21 + j * 2, 8, 1, 1, 1, "#34414e");
  still.box(7, 15, 7, 2, 3, 1, "#22303c").set(8, 28, 7, "#5fe08a", 1);
  still.clear(-7, 4, 3, 12, 4, 4).box(-7, 4, 2, 12, 4, 1, "#132430").box(-8, 3, 7, 14, 1, 2, "#c8d4de");
  // the mountain on the roof
  still.box(-6, 31, -2, 13, 1, 4, "#e9eef3");
  for (const z of [-1, 0]) write(still, -4, 40, z, PEAK, "#e6f7ff", 0.7);
  const parcel = new Cubes().box(-2, 0, 0, 4, 4, 3, "#d79a5b").box(-2, 2, 0, 4, 1, 3, "#f0c48d").box(0, 0, 0, 1, 4, 3, "#f0c48d");
  return {
    still,
    moving: [{ cubes: parcel, at: [-1, 4, 5], move: (o, t) => {
      // one drops, lies there, and is taken
      const k = (t * 0.2) % 1;
      const fall = Math.min(1, k / 0.1);
      const bounce = k > 0.1 && k < 0.2 ? Math.sin(((k - 0.1) / 0.1) * Math.PI) * 1.2 : 0;
      o.position.y += ((1 - fall * fall) * 7 + bounce) * CUBE;
      o.position.z += Math.max(0, k - 0.72) * 30 * CUBE;
      o.scale.setScalar(k > 0.86 ? Math.max(0.001, 1 - (k - 0.86) / 0.14) : Math.min(1, k / 0.02 + 0.001));
    } }],
  };
}

/** Archloom: other people's parcels go in, and Arch cloth comes off the loom. */
export function loom(): Landmark {
  const wood = mottled(["#8a5630", "#97612f", "#7d4c2a"], 7, 5);
  const still = new Cubes().box(-13, 0, -7, 27, 2, 16, mottled(["#5b3a24", "#654229"], 6, 1));
  still.box(-12, 2, -3, 3, 33, 4, wood).box(10, 2, -3, 3, 33, 4, wood).box(-13, 31, -4, 27, 3, 6, wood).box(-13, 5, -4, 27, 3, 6, wood);
  still.box(-14, 32, -3, 1, 1, 4, "#f2b632").box(14, 32, -3, 1, 1, 4, "#f2b632");
  const line = 21;
  for (let x = -8; x <= 9; x++) {
    if (x % 2 === 0) still.box(x, line, -1, 1, 31 - line, 1, "#f6ead2");
    for (let y = 8; y < line; y++) {
      const [i, j] = [x + 4, 19 - y];
      const peak = PEAK[j]?.[i] === "#";
      const band = y === 8 || y === 9;
      still.set(x, y, -1, peak ? "#1793d1" : band ? "#e0533d" : (x + y) % 2 ? "#fff4dc" : "#f3e2bf").set(x, y, 0, peak ? "#1793d1" : band ? "#e0533d" : (x + y) % 2 ? "#fff4dc" : "#f3e2bf");
    }
  }
  const parcel = (x: number, z: number, w: number, h: number, label: string) => still.box(x, 2, z, w, h, 5, "#c98f55").box(x + Math.floor(w / 2), 2, z, 1, h, 5, "#ecc794").box(x + 1, 3, z + 5, 2, 2, 1, label);
  parcel(-12, 3, 7, 5, "#d6335a");
  parcel(6, 3, 6, 4, "#2f62c9");
  still.box(-11, 7, 4, 4, 3, 4, "#dba56a").box(-10, 8, 8, 2, 1, 1, "#39a45c");
  const shuttle = new Cubes().box(-3, 0, 0, 7, 2, 2, "#b3441f").box(-4, 0, 0, 1, 1, 2, "#f2b632").box(4, 0, 0, 1, 1, 2, "#f2b632").box(-1, 1, 0, 3, 1, 3, "#1793d1");
  const comb = new Cubes().box(-9, 0, 0, 20, 2, 2, "#c98f55");
  for (let x = -8; x <= 9; x += 2) comb.box(x + 1, -3, 0, 1, 3, 1, "#e9d3a8");
  const pass = (t: number) => Math.sin(t * 1.7);
  return {
    still,
    moving: [
      { cubes: shuttle, at: [0.5, line, 1], move: (o, t) => void (o.position.x += Math.max(-1, Math.min(1, pass(t) * 1.4)) * 7 * CUBE) },
      { cubes: comb, at: [0, line + 6, 1], move: (o, t) => void (o.position.y -= Math.max(0, Math.abs(pass(t)) * 6 - 4.6) * 1.6 * CUBE) },
    ],
  };
}

/** Epitech dump: everything a student needs, tipped out in one go. */
export function truck(): Landmark {
  const still = new Cubes().box(-14, 0, -8, 29, 1, 18, (x, _, z) => (z === 6 && (x + 60) % 6 < 3 ? "#f7f3ea" : "#3b3f4a"));
  const tyre = (i: number, j: number) => (i * i + j * j < 3 ? "#d8dee8" : "#1c1d24");
  for (const x of [-8, 7]) for (const z of [-6, 3]) wheel(still, x, 4, z, 3, 2, (i, j) => tyre(i, j));
  still.box(-12, 4, -4, 25, 2, 7, "#2a2e39");
  still.box(-13, 5, -6, 8, 7, 11, "#1f6fd6").box(-12, 12, -6, 7, 5, 11, "#1f6fd6").box(-12, 17, -5, 6, 1, 9, "#174f9c");
  still.box(-11, 12, 5, 4, 4, 1, "#bfe6ff").box(-13, 12, -4, 1, 4, 7, "#bfe6ff").box(-14, 6, -5, 1, 2, 2, "#ffe9a0", 1).box(-14, 6, 2, 1, 2, 2, "#ffe9a0", 1).box(-14, 5, -6, 1, 1, 11, "#d8dee8");
  still.box(-10, 18, -1, 2, 2, 2, "#ff8a1f", 1);
  const inks = ["#e8412f", "#39a45c", "#7a50f5", "#f7f3ea", "#ff8a3c", "#38b6b1", "#d6467f"];
  const app = (c: Cubes, x: number, y: number, z: number, n: number, s = 3) => c.box(x, y, z, s, s, s, inks[n % inks.length]).box(x + 1, y + 1, z + s - 1, 1, 1, 1, "#ffffff");
  // what has already been tipped out
  [[11, 1, 3], [11, 1, -1], [12, 1, -5], [8, 1, 7], [12, 4, 1]].forEach(([x, y, z], n) => app(still, x, y, z, n + 2));
  const bed = new Cubes().box(-17, 0, -6, 18, 1, 12, "#d99a12").box(-17, 1, -6, 18, 7, 1, "#ffc531").box(-17, 1, 5, 18, 7, 1, (x) => ((x + 60) % 5 === 0 ? "#d99a12" : "#ffc531")).box(-17, 1, -6, 1, 9, 12, "#ffc531");
  for (let n = 0; n < 15; n++) app(bed, -15 + (n % 5) * 3, 1 + Math.floor(n / 10) * 3 + (n % 2), -4 + (Math.floor(n / 5) % 2) * 4, n);
  for (let n = 0; n < 5; n++) app(bed, -15 + n * 3, 5 + (n % 2), -2 + (n % 3), n * 3 + 1);
  return {
    still,
    moving: [{ cubes: bed, at: [11, 7, -1], move: (o, t) => {
      const k = 0.5 - 0.5 * Math.cos(t * 0.8);
      o.rotation.z = -(0.24 + 0.42 * k * k * (3 - 2 * k)) + (k > 0.96 ? 0.012 * Math.sin(t * 40) : 0);
    } }],
  };
}

/** CodeGo: a bridge from one machine to the other, in Toulouse brick. */
export function bridge(): Landmark {
  const brick = mottled(["#c2593a", "#b44e33", "#cf6a47", "#a8472f"], 4, 2);
  const still = new Cubes().box(-14, 0, -8, 29, 2, 17, (x, _, z) => (noise(x * 3 + z * 11) < 0.14 ? "#8fd0ea" : "#2f86bd"));
  const deck = 13;
  for (let x = -9; x <= 9; x++) {
    const under = Math.sqrt(Math.max(0, 1 - (x / 7.6) ** 2)) * 10;
    const from = Math.abs(x) > 7 ? 2 : 2 + Math.round(under);
    still.box(x, from, -3, 1, deck - from, 7, brick).box(x, deck, -4, 1, 1, 9, "#f1dcc0");
    if (x % 3 === 0) still.box(x, deck + 1, 4, 1, 2, 1, "#f1dcc0").box(x, deck + 1, -4, 1, 2, 1, "#f1dcc0");
  }
  still.box(-9, deck + 3, 4, 19, 1, 1, "#f1dcc0").box(-9, deck + 3, -4, 19, 1, 1, "#f1dcc0");
  const machine = (x: number, screen: string, ink: string, sign: string[]) => {
    still.box(x - 4, 2, -5, 9, deck - 1, 11, mottled(["#8d8593", "#9b93a0", "#7f7786"], 4, 3));
    still.box(x - 5, deck + 1, -4, 11, 2, 11, "#d9ceb8").box(x - 4, deck + 3, -3, 9, 1, 8, "#b9ad95").box(x - 5, deck + 4, -4, 11, 11, 9, "#efe5d0");
    still.box(x - 4, deck + 6, 5, 9, 8, 1, screen, 0.25);
    write(still, x - 3, deck + 12, 6, sign, ink, 1);
    still.set(x + 4, deck + 2, 7, "#5fe08a", 1);
  };
  machine(-9, "#31201c", "#ff9d6b", ["#......", ".#.....", "..#....", ".#.....", "#..###."]);
  machine(9, "#0f2b2f", "#7ff0d0", ["..#.#..", ".#...#.", "#.....#", ".#...#.", "..#.#.."]);
  const run = (ink: string, from: number, way: number, z: number): Moving => ({
    cubes: new Cubes().box(-1, 0, -1, 2, 2, 2, ink, 1),
    at: [0, deck + 1, z],
    move: (o, t) => {
      const k = (t * 0.34 + from) % 1;
      o.position.x += way * (k * 12 - 6) * CUBE;
      o.position.y += Math.abs(Math.sin(k * Math.PI * 3)) * 1.8 * CUBE;
      o.scale.setScalar(Math.max(0.001, Math.min(1, Math.sin(k * Math.PI) * 4)));
    },
  });
  return { still, moving: [run("#ffb27d", 0, 1, 2), run("#ffb27d", 0.5, 1, 2), run("#7ff0d0", 0.25, -1, -2), run("#7ff0d0", 0.75, -1, -2)] };
}

/** CAI Monitoring: a rack of servers, with a lighthouse on top to watch over them. */
export function lighthouse(): Landmark {
  const still = new Cubes().drum(0, 0, 0, 12.4, 2, mottled(["#6c7684", "#7b8593", "#5f6876"], 4, 1)).box(-8, 2, -7, 17, 24, 14, "#20242d");
  for (let r = 0; r < 6; r++) {
    const y = 3 + r * 4;
    still.box(-7, y, 7, 15, 3, 1, r === 3 ? "#01a982" : "#aab4c2");
    for (let i = 0; i < 4; i++) still.box(-6 + i * 2, y + 1, 8, 1, 1, 1, "#39414f");
    still.set(3, y + 1, 8, "#5fe08a", 1).set(5, y + 1, 8, r === 1 ? "#ffb52e" : "#5fe08a", 1);
    for (const s of [-9, 9]) still.box(s, y + 1, -4, 1, 1, 8, "#39414f");
  }
  still.box(-9, 26, -8, 19, 1, 16, "#f7f3ea");
  for (let a = 0; a < 12; a++) still.box(Math.round(Math.cos((a / 12) * TAU) * 6.4), 27, Math.round(Math.sin((a / 12) * TAU) * 6.4), 1, 3, 1, "#f7f3ea");
  still.drum(0, 27, 0, 4.2, 2, "#e0412f").drum(0, 29, 0, 2.6, 5, "#ffe38a", 1);
  for (const [x, z] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) still.box(x, 29, z, 1, 5, 1, "#39414f");
  for (let j = 0; j < 5; j++) still.drum(0, 34 + j, 0, 5 - j, 1, j % 2 ? "#c93425" : "#e0412f");
  still.box(0, 39, 0, 1, 2, 1, "#39414f");
  const beam = new Cubes();
  for (const s of [-1, 1]) for (let i = 4; i < 14; i++) {
    const w = Math.floor((i - 2) / 4);
    beam.box(s * i, -w, -w, 1, 1 + w * 2, 1 + w * 2, "#fff0b0", 1);
  }
  const blink = (x: number, r: number, ink: string, from: number): Moving => ({
    cubes: new Cubes().box(0, 0, 0, 1, 1, 1, ink, 1.4),
    at: [x, 4 + r * 4, 8.2],
    move: (o, t) => o.scale.setScalar(noise(Math.floor(t * 5) + from) > 0.45 ? 1.05 : 0.001),
  });
  return { still, moving: [{ cubes: beam, at: [0, 31, 0], move: (o, t) => void (o.rotation.y = 0.35 - t * 0.7) }, ...[0, 1, 2, 4, 5].map((r) => blink(7, r, r % 2 ? "#ffb52e" : "#7fffa8", r * 17))] };
}

/** Standard Notes at home: a house for notebooks, under an open one, and locked. */
export function notebook(): Landmark {
  const still = new Cubes().box(-13, 0, -9, 27, 2, 20, (x, _, z) => (noise(x * 7 + z * 13) < 0.2 ? "#5d9a51" : "#6fae5e"));
  still.box(-8, 2, -6, 17, 13, 13, mottled(["#fff4dc", "#fbecd0"], 5, 3));
  const slope = (i: number) => 30 - Math.round(i * 0.92);
  // the gable, ruled like a page
  for (let y = 15; y < 28; y++) {
    const half = Math.min(8, Math.floor((28 - y) / 0.92));
    still.box(-half, y, -6, half * 2 + 1, 1, 13, y % 3 === 0 ? "#a9c7ee" : "#fffaf0");
  }
  for (const s of [-1, 1])
    for (let i = 0; i <= 13; i++) {
      const y = slope(i);
      still.box(s * i, y - 3, -8, 1, 3, 17, (_, py) => (py % 2 ? "#ffffff" : "#d9d2c2")).box(s * i, y, -9, 1, 2, 19, i > 2 && i < 5 ? "#ffc531" : "#2566d8");
    }
  still.box(-1, 31, -9, 3, 2, 19, "#184a9e");
  // a ribbon to keep the page
  still.box(0, 24, 10, 1, 7, 1, "#e8412f").box(1, 22, 10, 1, 3, 1, "#e8412f");
  still.box(-6, 6, 7, 4, 5, 1, "#ffd98a", 0.9).box(-4, 6, 7, 1, 5, 1, "#8a5630").box(-6, 8, 7, 4, 1, 1, "#8a5630");
  still.box(1, 2, 7, 6, 10, 1, "#8a3f2a").box(0, 2, 8, 8, 1, 2, "#b9b2a4");
  // the padlock on the door
  still.box(2, 5, 8, 4, 4, 1, "#ffc531").box(2, 9, 8, 1, 2, 1, "#cfd6e0").box(5, 9, 8, 1, 2, 1, "#cfd6e0").box(3, 11, 8, 2, 1, 1, "#cfd6e0").box(3, 6, 9, 1, 2, 1, "#5b3a12");
  const pencil = new Cubes().box(-1, 5, -1, 3, 17, 3, (x, _, z) => (x === 0 || z === 0 ? "#ffd04a" : "#f2ae1c")).box(-1, 22, -1, 3, 2, 3, "#cfd6e0").box(-1, 24, -1, 3, 3, 3, "#f08aa0").box(-1, 3, -1, 3, 2, 3, "#f1c98f").box(0, 1, 0, 1, 2, 1, "#2a2430");
  return {
    still,
    moving: [{ cubes: pencil, at: [-11, 2, 7], move: (o, t) => {
      // it writes in the grass, a line at a time
      o.position.x += (((t * 0.5) % 1) * 3 - 1) * CUBE;
      o.position.z += Math.sin(t * 13) * 0.35 * CUBE;
      o.rotation.set(0.1 + 0.03 * Math.sin(t * 13), 0, 0.16);
    } }],
  };
}
