import type { Object3D } from "three";
import { Cubes, CUBE } from "@/components/room/cubes";

/**
 * What each project looks like as a building: its own shape, its own
 * colours, and one small thing that moves. Written from what the project
 * is, so the city reads without a word.
 */

/** a part that moves about its own middle (in cubes) */
export type Moving = { cubes: Cubes; at: [number, number, number]; move: (o: Object3D, t: number) => void };
export type Landmark = { still: Cubes; moving: Moving[] };

const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const TAU = Math.PI * 2;
/** stones or boards that aren't all the same */
const mottled = (inks: string[], w = 3, h = 2) => (x: number, y: number, z: number) => {
  const row = Math.floor(y / h);
  return inks[Math.floor(noise(Math.floor((x + z + (row % 2) * Math.ceil(w / 2)) / w) * 7.3 + row * 31.7) * inks.length)];
};

/** Dos Moos: the dark hills of its wallpaper cut out of paper, with the mist that keeps drifting over them. */
function moor(): Landmark {
  const still = new Cubes().box(-13, 0, -11, 27, 2, 23, (x, y, z) => (x === -13 || x === 13 || z === -11 || z === 11 ? "#1c2224" : "#283133"));
  const ridges: [number, number, string, string, number, number][] = [
    [-9, 17, "#33423e", "#3d4f49", 0.9, 0.34],
    [-4, 12, "#4c6058", "#5a7167", 2.6, 0.42],
    [1, 8, "#6d877d", "#7f998d", 4.4, 0.38],
    [6, 4, "#93a89b", "#a9bbad", 0.4, 0.45],
  ];
  for (const [z, high, dark, light, shift, rate] of ridges)
    for (let x = -12; x <= 12; x++) {
      const top = 2 + Math.round(high * (0.62 + 0.3 * Math.sin(x * rate * 0.6 + shift) + 0.12 * Math.sin(x * rate * 1.9 + shift * 2)));
      still.box(x, 2, z, 1, top - 2, 3, dark).box(x, top, z, 1, 1, 3, light);
    }
  // pines on the second ridge, a cottage with its light on in the front
  for (const [x, z] of [[-9, -3], [-6, -3], [8, -3], [11, 2]] as const) {
    let y = 2;
    while (still.has(x, y, z)) y++;
    still.box(x, y, z, 1, 2, 1, "#33291f").box(x - 1, y + 2, z - 1, 3, 2, 3, "#22302b").box(x, y + 4, z, 1, 3, 1, "#22302b").set(x - 1, y + 4, z, "#22302b").set(x + 1, y + 4, z, "#22302b");
  }
  let foot = 2;
  while (still.has(3, foot, 8)) foot++;
  still.box(0, foot - 2, 5, 8, 6, 5, "#f8ebe3").box(3, foot - 2, 10, 2, 4, 1, "#6b3a2c").box(6, foot, 9, 1, 2, 1, "#ffc56a", 1).box(1, foot, 9, 1, 2, 1, "#ffc56a", 1);
  for (let j = 0; j < 4; j++) still.box(-1, foot + 4 + j, 4 + j, 10, 1, 7 - j * 2, j % 2 ? "#a3402f" : "#b84a36");
  const moon = new Cubes().ball(0, 0, 0, 3.6, "#f4e7b8", 0.55, [1, 1, 0.4]);
  const mist = (w: number) => new Cubes().box(-w, 0, 0, w * 2, 1, 1, "#e4ece6").box(-w + 3, 1, 0, w * 2 - 7, 1, 1, "#f3f7f4");
  return {
    still,
    moving: [
      { cubes: moon, at: [-7, 24, -9], move: (o, t) => void (o.position.y += Math.sin(t * 0.5) * 0.5 * CUBE) },
      { cubes: mist(7), at: [0, 9, -1], move: (o, t) => void (o.position.x += Math.sin(t * 0.35) * 6 * CUBE) },
      { cubes: mist(5), at: [0, 14, -6], move: (o, t) => void (o.position.x -= Math.sin(t * 0.27 + 1) * 7 * CUBE) },
    ],
  };
}

/** Jeu du Dragon: its castle tower, its coins, and the legend itself wound round the top. */
function dragon(): Landmark {
  const stone = mottled(["#8b8794", "#7d7988", "#99959f", "#726e7d"], 4, 3);
  const still = new Cubes().drum(0, 0, 0, 12, 2, (x, y, z) => (noise(x * 3 + z * 17) < 0.3 ? "#4d8a48" : "#5f9f52"));
  still.drum(0, 2, 0, 6.4, 20, stone).drum(0, 22, 0, 7.6, 3, stone);
  for (let a = 0; a < 8; a++) still.box(Math.round(Math.cos((a / 8) * TAU) * 7) - 1, 25, Math.round(Math.sin((a / 8) * TAU) * 7) - 1, 2, 3, 2, "#99959f");
  still.box(-2, 2, 6, 5, 7, 2, "#5a3423").box(-1, 9, 6, 3, 1, 2, "#5a3423").box(1, 5, 8, 1, 1, 1, "#f0c14b");
  still.box(0, 14, 6, 1, 4, 1, "#ffcf6e", 1);
  for (let i = 0; i < 12; i++) still.box(Math.round(7 + noise(i) * 3), 2 + (i % 3), Math.round(4 + noise(i + 40) * 5), 2, 1, 2, i % 2 ? "#f5c542" : "#ffdf7a");
  // the body, twice round the tower and over the top
  const [skin, dark, belly] = ["#d8402c", "#9c2620", "#f2b04a"];
  for (let i = 0; i <= 150; i++) {
    const k = i / 150;
    const a = 0.5 + k * TAU * 1.62;
    const r = 8.4 + 1.2 * k;
    const [x, y, z] = [Math.cos(a) * r, 3 + k * 22, Math.sin(a) * r];
    const thick = 0.9 + 2 * Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.55);
    still.ball(x, y, z, thick, (_, cy) => (cy < y - thick * 0.45 ? belly : skin));
    if (i % 9 === 0 && k > 0.1) still.box(Math.round(x), Math.round(y + thick), Math.round(z), 1, 2, 1, dark);
  }
  const end = 0.5 + TAU * 1.62;
  const [nx, nz] = [Math.cos(end) * 9.6, Math.sin(end) * 9.6];
  const [hx, hy, hz] = [1, 35, 9];
  for (let i = 0; i <= 24; i++) {
    const k = i / 24;
    still.ball(nx + (hx - nx) * k, 25 + (hy - 25) * Math.sin((k * Math.PI) / 2), nz + (hz - nz) * k ** 1.6, 2.8 - 0.5 * k, (_, __, cz) => (cz > nz + (hz - nz) * k ** 1.6 + 1.3 ? belly : skin));
  }
  still.box(hx - 3, hy - 2, hz - 3, 7, 6, 6, skin).box(hx - 2, hy - 1, hz + 3, 5, 3, 5, skin).box(hx - 2, hy - 2, hz + 3, 5, 1, 4, belly);
  still.box(hx - 3, hy + 1, hz + 2, 2, 2, 1, "#fff3cf").box(hx + 2, hy + 1, hz + 2, 2, 2, 1, "#fff3cf").box(hx - 2, hy + 1, hz + 3, 1, 1, 1, "#1b1420").box(hx + 2, hy + 1, hz + 3, 1, 1, 1, "#1b1420");
  still.box(hx - 2, hy + 1, hz + 7, 1, 1, 1, dark).box(hx + 2, hy + 1, hz + 7, 1, 1, 1, dark);
  for (const s of [-1, 1]) for (let j = 0; j < 4; j++) still.box(hx + s * (2 + Math.floor(j / 2)), hy + 4 + j, hz - 2 - Math.floor(j / 2), 1, 1, 1, "#f7e3b5");
  const wing = (s: number) => {
    const c = new Cubes();
    for (let i = 0; i < 15; i++) {
      const top = Math.round(9 * Math.sin(Math.min(1, i / 9) * 1.4));
      const drop = Math.round(8 - i * 0.35 + (i % 5 === 0 ? 0 : 2.4 * Math.sin(((i % 5) / 5) * Math.PI)) * -1);
      c.box(s * i, top - drop, 0, 1, drop, 1, i % 5 === 0 ? dark : "#e8743b").box(s * i, top, 0, 1, 1, 1, dark);
    }
    return c;
  };
  const fire = new Cubes().ball(0, 0, 2, 1.6, "#ffb13b", 1).ball(0, 0, 5, 2.3, "#ff7a2a", 1, [1, 1, 1.3]).ball(0, 0, 4, 1.2, "#fff0a8", 1);
  return {
    still,
    moving: [
      { cubes: wing(1), at: [6, 26, -5], move: (o, t) => void (o.rotation.y = 0.3 + 0.42 * Math.sin(t * 2.2)) },
      { cubes: wing(-1), at: [-6, 26, -5], move: (o, t) => void (o.rotation.y = -0.3 - 0.42 * Math.sin(t * 2.2)) },
      { cubes: fire, at: [hx, hy - 0.4, hz + 7], move: (o, t) => {
        // a puff now and then
        const k = Math.max(0, Math.sin(t * 0.9)) ** 0.5;
        o.scale.setScalar(Math.max(0.001, k * (0.9 + 0.14 * Math.sin(t * 23))));
      } },
    ],
  };
}

/** where there is land, roughly: longitude, latitude, and how far it reaches */
const LANDS = [[-100, 48, 25, 17], [-88, 34, 12, 9], [-108, 62, 28, 9], [-42, 72, 13, 9], [-60, -8, 15, 15], [-66, -32, 7, 18], [16, 8, 17, 14], [24, -18, 11, 16], [2, 24, 17, 9], [15, 50, 16, 9], [22, 64, 10, 7], [60, 58, 34, 13], [100, 60, 34, 11], [88, 40, 26, 13], [78, 20, 8, 12], [106, 18, 8, 10], [134, -25, 16, 10], [46, 24, 9, 9]];

/** Stratus: the globe it draws, and the planes it follows round it. */
function stratus(): Landmark {
  const still = new Cubes().drum(0, 0, 0, 9, 2, "#22314f").drum(0, 2, 0, 7, 1, "#2f4470").drum(0, 3, 0, 2, 6, "#c9d3e2");
  for (let a = 0; a < 12; a++) still.set(Math.cos((a / 12) * TAU) * 8.2, 2, Math.sin((a / 12) * TAU) * 8.2, a % 2 ? "#ffd36b" : "#ff6f59", 1);
  const R = 11.4;
  const globe = new Cubes().ball(0, 0, 0, R, (x, y, z) => {
    if (x * x + y * y + z * z < (R - 2.2) ** 2) return "#1b3f7a";
    const lat = (Math.asin(Math.max(-1, Math.min(1, y / Math.hypot(x, y, z)))) * 180) / Math.PI;
    const lon = (Math.atan2(x, z) * 180) / Math.PI;
    if (Math.abs(lat) > 74) return "#f4f8fc";
    const on = LANDS.some(([a, b, w, h]) => ((((lon - a + 540) % 360) - 180) / w) ** 2 + ((lat - b) / h) ** 2 < 1);
    return on ? (Math.abs(lat) < 24 ? "#79b356" : lat > 52 ? "#8fae8a" : "#5d9f54") : noise(x * 5 + y * 13 + z * 29) < 0.12 ? "#3f8fd2" : "#2f7cc4";
  });
  const plane = (tail: string) => new Cubes().box(-3, 0, 0, 7, 1, 1, "#ffffff").box(0, 0, -3, 2, 1, 7, "#e6edf5").box(-3, 1, 0, 1, 2, 1, tail).box(-3, 0, -1, 1, 1, 3, tail);
  const fly = (tilt: number, rate: number, from: number, r: number, tail: string): Moving => ({
    cubes: plane(tail),
    at: [0, 20, 0],
    move: (o, t) => {
      const a = from + t * rate;
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      o.position.x += x * CUBE;
      o.position.y += Math.sin(tilt) * z * CUBE;
      o.position.z += Math.cos(tilt) * z * CUBE;
      o.rotation.set(-tilt * Math.cos(a), -a - (Math.sign(rate) * Math.PI) / 2, 0);
    },
  });
  return {
    still,
    moving: [
      { cubes: globe, at: [0, 20, 0], move: (o, t) => void o.rotation.set(0.22, 0.1 + t * 0.22, -0.2) },
      fly(0.5, 0.75, 0.9, 14.6, "#ff6f59"),
      fly(-0.62, -0.6, 2.4, 15.4, "#ffd36b"),
      fly(0.06, 0.5, 4.4, 14.2, "#6fd3c0"),
    ],
  };
}

/** Hearth: a fire that crackles, for a mix of quiet sounds. */
function hearth(): Landmark {
  const stone = mottled(["#a59687", "#b5a797", "#938476", "#c2b5a4", "#867869"], 4, 3);
  const still = new Cubes().box(-13, 0, -7, 27, 2, 17, mottled(["#6f625a", "#7d7067", "#655950"], 5, 2));
  still.box(-10, 2, -6, 21, 15, 10, stone);
  still.clear(-5, 2, -3, 11, 9, 8).clear(-4, 11, -3, 9, 1, 8).clear(-2, 12, -3, 5, 1, 8);
  still.box(-5, 2, -4, 11, 10, 1, "#2a1d1c");
  still.box(-12, 17, -7, 25, 2, 13, (_, y) => (y === 17 ? "#7a4a2a" : "#96602f"));
  for (let j = 0; j < 17; j++) {
    const w = j < 6 ? 7 - Math.floor(j / 2) : 4;
    still.box(-w, 19 + j, -5, w * 2 + 1, 1, 7, stone);
  }
  still.box(-5, 35, -6, 11, 2, 9, "#7d7067").box(-2, 37, -3, 2, 3, 2, "#b3563a").box(2, 37, -3, 2, 3, 2, "#b3563a");
  // on the mantelpiece: a clock, a candle, two books
  still.box(-10, 19, 1, 4, 5, 3, "#c0893e").box(-9, 20, 4, 2, 2, 1, "#fff5dc").box(7, 19, 1, 1, 3, 3, "#2f6f73").box(8, 19, 1, 1, 4, 3, "#c8402c").box(10, 19, 2, 1, 3, 1, "#fff5dc").set(10, 22, 2, "#ffc24d", 1);
  still.box(-3, 2, -1, 7, 2, 2, "#5a3521").box(-2, 2, 1, 6, 2, 2, "#6c4229").box(-1, 4, 0, 4, 1, 2, "#4a2a1a");
  // logs for later, and the poker
  for (const [x, y] of [[8, 2], [10, 2], [12, 2], [9, 4], [11, 4], [10, 6]]) still.box(x - 1, y, 5, 2, 2, 5, "#7a4a2a").box(x - 1, y, 10, 2, 2, 1, "#d9a871");
  const flame = (h: number, w: number) => {
    const c = new Cubes();
    for (let y = 0; y < h; y++) {
      const r = w * Math.sin(Math.min(1, (y + 1.2) / (h * 0.42)) * (Math.PI / 2)) * (1 - Math.max(0, y / h - 0.35) / 0.65);
      c.drum(0, y, 0, Math.max(0.2, r), 1, y < h * 0.4 && r > 1 ? "#ffe27a" : y < h * 0.7 ? "#ffab32" : "#ff6a26", 1);
    }
    return c;
  };
  const flick = (at: [number, number, number], h: number, w: number, from: number): Moving => ({
    cubes: flame(h, w),
    at,
    move: (o, t) => void o.scale.set(1 + 0.1 * Math.sin(t * 9 + from), 0.86 + 0.16 * Math.sin(t * 7.3 + from) + 0.09 * Math.sin(t * 17 + from * 2), 1),
  });
  const puff = (from: number): Moving => ({
    cubes: new Cubes().ball(0, 0, 0, 2.1, "#eef0f4"),
    at: [-1, 41, -2],
    move: (o, t) => {
      const k = (t * 0.16 + from) % 1;
      o.position.y += k * 13 * CUBE;
      o.position.x += Math.sin(k * 5 + from * 9) * 2.4 * CUBE;
      o.scale.setScalar(Math.max(0.001, Math.sin(k * Math.PI) ** 0.7 * (0.5 + k * 0.7)));
    },
  });
  return { still, moving: [flick([0, 4, 0], 8, 2.8, 0), flick([-3, 4, 1], 5, 1.7, 2), flick([4, 4, 1], 6, 1.7, 4), puff(0), puff(0.33), puff(0.66)] };
}

export const LANDMARKS: Record<string, () => Landmark> = {
  "omarchy-dos-moos-theme": moor,
  "jeu-du-dragon": dragon,
  "2026_1584_stratus": stratus,
  hearth,
};
