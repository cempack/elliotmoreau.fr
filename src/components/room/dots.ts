/**
 * What the board on the wall shows (board.ts): 64 by 32 discs, each on its
 * bright side or its dark one. Elliot's name, and three small pictures of
 * what is true right now. Nothing here knows about the room.
 */
export const COLS = 64;
export const ROWS = 32;

/** a 1 for each disc on its bright side; row 0 is the top one */
export type Dots = Uint8Array;
export const blank = (): Dots => new Uint8Array(COLS * ROWS);

const put = (d: Dots, x: number, y: number, on = 1) => {
  if (x >= 0 && y >= 0 && x < COLS && y < ROWS) d[y * COLS + x] = on;
};
const stamp = (d: Dots, rows: readonly string[], x: number, y: number) => {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === "#") put(d, x + i, y + j);
  });
  return rows[0].length;
};
const line = (d: Dots, letters: readonly (readonly string[])[], x: number, foot: number, gap: number) => {
  for (const l of letters) x += stamp(d, l, x, foot - l.length) + gap;
  return x - gap;
};

/* the name: letters drawn for this board, eleven discs tall */
const E = ["########", "########", "##......", "##......", "#######.", "#######.", "##......", "##......", "##......", "########", "########"];
const L = Array.from({ length: 11 }, () => "##");
const I = ["##", "##", "..", "##", "##", "##", "##", "##", "##", "##", "##"];
const O = [".######.", "########", "##....##", "##....##", "##....##", "##....##", "########", ".######."];
const T = [".##..", ".##..", ".##..", "#####", "#####", ".##..", ".##..", ".##..", ".##..", ".####", "..###"];
const M = ["##......##", "###....###", "####..####", "##########", "##.####.##", "##..##..##", "##......##", "##......##", "##......##", "##......##", "##......##"];
const R = ["##.###", "######", "###...", "##....", "##....", "##....", "##....", "##...."];
const e = [".######.", "########", "##....##", "########", "########", "##......", "########", ".######."];
const a = [".######.", "########", "......##", ".#######", "########", "##....##", "########", ".###.###"];
const u = ["##....##", "##....##", "##....##", "##....##", "##....##", "##....##", "########", ".###.###"];

/** next to it, the sun or the moon, whichever is out; `up` as in `river` */
export function name(up: number | null): Dots {
  const d = blank();
  line(d, [E, L, L, I, O, T], 3, 14, 2);
  line(d, [M, O, R, e, a, u], 3, 29, 2);
  orb(d, 54.5, 8.5, 5, up == null);
  return d;
}

/** a full sun, or a moon in its first quarter */
function orb(d: Dots, cx: number, cy: number, r: number, moon: boolean) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      if (moon && (x - cx - r * 0.56) ** 2 + (y - cy + r * 0.3) ** 2 < (r * 0.86) ** 2) continue;
      put(d, x, y);
    }
}

/* everything else is set in five by seven, the letters such boards have always had */
const SMALL =
  "0000000000 00005f0000 0007000700 147f147f14 242a7f2a12 2313086462 3649562050 0008070300 001c224100 0041221c00 2a1c7f1c2a 08083e0808 0080703000 0808080808 0000606000 2010080402 " +
  "3e5149453e 00427f4000 7249494946 2141494d33 1814127f10 2745454539 3c4a494931 4121110907 3649494936 464949291e 0000140000 0040340000 0008142241 1414141414 0041221408 0201590906 " +
  "3e415d594e 7c1211127c 7f49494936 3e41414122 7f4141413e 7f49494941 7f09090901 3e41415173 7f0808087f 00417f4100 2040413f01 7f08142241 7f40404040 7f021c027f 7f0408107f 3e4141413e " +
  "7f09090906 3e4151215e 7f09192946 2649494932 03017f0103 3f4040403f 1f2040201f 3f4038403f 6314081463 0304780403 6159494d43 007f414141 0204081020 004141417f 0402010204 4040404040 " +
  "0003070800 2054547840 7f28444438 3844444428 384444287f 3854545418 00087e0902 18a4a49c78 7f08040478 00447d4000 2040403d00 7f10284400 00417f4000 7c04780478 7c08040478 3844444438 " +
  "fc18242418 18242418fc 7c08040408 4854545424 04043f4424 3c4040207c 1c2040201c 3c4030403c 4428102844 4c9090907c 4464544c44";
const FONT = SMALL.split(" ").map((g) => {
  const cols = Array.from({ length: 5 }, (_, i) => parseInt(g.slice(i * 2, i * 2 + 2), 16));
  const from = cols.findIndex(Boolean);
  return from < 0 ? [0, 0, 0] : cols.slice(from, cols.findLastIndex(Boolean) + 1);
});
/** the letters the board has: no accents, no emoji */
export const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/œ/g, "oe")
    .replace(/[^ -z]/g, "")
    .replace(/\s+/g, " ")
    .trim();
/** one column of eight discs after the other */
const columns = (s: string) => Array.from(plain(s)).flatMap((c, i) => [...(i ? [0] : []), ...(FONT[c.charCodeAt(0) - 32] ?? [])]);
/** small letters, their tops on row `y`; what runs past `to` isn't shown */
function write(d: Dots, cols: number[], x: number, y: number, from = 0, to = COLS) {
  cols.forEach((c, i) => {
    if (x + i < from || x + i >= to) return;
    for (let j = 0; j < 8; j++) if ((c >> j) & 1) put(d, x + i, y + j);
  });
}

/* ── the time in Toulouse ── */
const W = 11;
const H = 17;
/** seven strokes to a figure, as on every station clock: a the top, then clockwise, g the middle */
const FIGURES = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
function figure(d: Dots, n: number, x: number, y: number) {
  const box = (i: number, j: number, w: number, h: number) => {
    for (let q = 0; q < h; q++) for (let p = 0; p < w; p++) put(d, x + i + p, y + j + q);
  };
  const mid = (H - 3) / 2;
  if (n === 1) {
    box(5, 0, 3, H);
    box(2, 2, 3, 3);
    return;
  }
  const s = FIGURES[n];
  if (s.includes("a")) box(0, 0, W, 3);
  if (s.includes("g")) box(0, mid, W, 3);
  if (s.includes("d")) box(0, H - 3, W, 3);
  if (s.includes("f")) box(0, 0, 3, mid + 3);
  if (s.includes("e")) box(0, mid, 3, mid + 3);
  if (s.includes("b")) box(W - 3, 0, 3, mid + 3);
  if (s.includes("c")) box(W - 3, mid, 3, mid + 3);
  // the corners a brush would round
  const off = (i: number, j: number) => put(d, x + i, y + j, 0);
  if (n !== 4 && n !== 7 && n !== 5) off(0, 0);
  if (n !== 4 && n !== 5) off(W - 1, 0);
  if (n !== 7 && n !== 4 && n !== 9 && n !== 2) off(0, H - 1);
  if (n !== 7 && n !== 4 && n !== 2) off(W - 1, H - 1);
}
/** `hhmm`: "15:20"; `beat`: the two points in the middle go on and off */
export function clock(hhmm: string, city: string, beat = true): Dots {
  const d = blank();
  const [h, m] = hhmm.split(":");
  const x = 5;
  const y = 3;
  figure(d, +h[0], x, y);
  figure(d, +h[1], x + 13, y);
  figure(d, +m[0], x + 31, y);
  figure(d, +m[1], x + 44, y);
  if (beat) for (const j of [4, 10]) for (let q = 0; q < 3; q++) for (let p = 0; p < 3; p++) put(d, x + 26 + p, y + j + q);
  write(d, columns(city), x, 23);
  return d;
}

/* ── the sky over the Garonne ── */
export type Sky = "clear" | "cloudy" | "rain" | "fog" | "autan";
/** the Pont Neuf's arches: their middle, how wide, how high */
const ARCHES = [
  [6, 4.4, 5],
  [19, 5.4, 6],
  [34, 6.4, 7],
  [49, 5.4, 6],
  [62, 4.4, 5],
] as const;
const DECK = 16;
const WATER = 25;
const CLOUD = ["....####......", "..########.##.", ".#############", "##############", ".############."];
const chance = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};
/** `up`: how high the sun stands, 0 to 1, or null at night; `step` counts the pictures of the film */
export function river(sky: Sky, up: number | null, temp: number | null, step: number): Dots {
  const d = blank();
  const degrees = temp == null ? [] : [...columns(`${temp}`), 0, 0b10, 0b101, 0b10];
  // the sun and the moon keep to the left, the figures to the right
  const [cx, cy] = up == null ? [12.5, 7.5] : [13.5, 10.5 - Math.round(up * 4)];
  if (sky !== "rain" && sky !== "fog") orb(d, cx, cy, 5.3, up == null);
  if (up == null && (sky === "clear" || sky === "autan"))
    for (let i = 0; i < 24; i++) {
      const [x, y] = [Math.floor(chance(i) * 62) + 1, Math.floor(chance(i + 40) * 12) + 1];
      if ((Math.abs(x - cx) < 8 && y < 14) || x > 39) continue;
      // one twinkles
      if (chance(i + step * 0.37) > 0.12) put(d, x, y);
    }
  const cloud = (x: number, y: number) => {
    // a dark edge keeps it off the sun
    for (let j = -1; j <= CLOUD.length; j++)
      for (let i = -1; i <= 14; i++) {
        const near = [-1, 0, 1].some((q) => [-1, 0, 1].some((p) => CLOUD[j + q]?.[i + p] === "#"));
        if (near) put(d, x + i, y + j, 0);
      }
    stamp(d, CLOUD, x, y);
  };
  if (sky === "cloudy") {
    cloud(16 + Math.floor(step / 6), 7);
  }
  if (sky === "rain") {
    cloud(2 + Math.floor(step / 8), 1);
    cloud(20 + Math.floor(step / 8), 2);
  }
  if (sky === "fog")
    for (const [y, seed] of [[3, 1], [6, 2], [9, 3], [12, 4]] as const)
      for (let x = 0; x < 40; x++) if ((x + Math.floor(step / 3) * (seed & 1 ? 1 : -1) + seed * 9 + 400) % 17 < 12) put(d, x + 2, y);
  // the autan: long gusts from the south-east
  if (sky === "autan")
    for (const [y, seed] of [[3, 0], [8, 1], [12, 2]] as const) {
      const x = 74 - ((step * 3 + seed * 31) % 96);
      for (let i = 0; i < 16; i++) put(d, x + i, y);
      put(d, x - 1, y + 1);
    }

  // the bridge
  for (let x = 0; x < COLS; x++) {
    const hump = Math.round(1.4 * (1 - ((x - 34) / 34) ** 2));
    for (let y = DECK - hump; y < WATER; y++) {
      const open = ARCHES.some(([m, w, h]) => {
        const [i, j] = [(x - m) / (w + 0.4), (WATER - 1 - y) / (h + 0.6)];
        return i * i + j ** 3 < 1;
      });
      // (and the round holes in its piers, for the floods)
      const hole = [12, 26, 42, 56].some((m) => (x === m || x === m - 1) && (y === DECK + 2 || y === DECK + 3));
      put(d, x, y, open || hole ? 0 : 1);
    }
  }
  // and the river, never twice the same
  for (let y = WATER + 1; y < ROWS; y += 2)
    for (let x = 0; x < COLS; x++) {
      const drift = Math.floor(step / (2 + (y % 3))) + y * 13;
      if (chance(Math.floor((x + drift) / 5) + y * 7) > 0.52 && (x + drift) % 5 !== 4) put(d, x, y);
    }
  // it falls on the bridge, and in the river behind it
  if (sky === "rain")
    for (let i = 0; i < 40; i++) {
      const fall = (Math.floor(chance(i + 60) * 12) + step * 2) % 12;
      const x = Math.floor(chance(i) * 70) - Math.floor(fall / 2);
      for (let q = 0; q < 2; q++) if (6 + fall + q < DECK - 1) put(d, x - q, 6 + fall + q);
    }
  const x = COLS - 4 - degrees.length;
  if (degrees.length) {
    for (let j = 1; j < 11; j++) for (let i = x - 1; i <= COLS - 3; i++) put(d, i, j, 0);
    write(d, degrees, x, 3);
  }
  return d;
}

/* ── the record on the turntable ── */
const TEXT = 23;
const ROOM = COLS - TEXT - 2;
/** how many pictures it takes for the longer of the two lines to have gone by */
export const reel = (title: string, artist: string) => Math.max(0, ...[title, artist].map((s) => columns(s).length - ROOM));
export function song(title: string, artist: string, step: number, turn: number): Dots {
  const d = blank();
  const [cx, cy, r] = [10.5, 15.5, 9.4];
  const spin = turn * 0.42;
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < TEXT - 1; x++) {
      const [i, j] = [x - cx, y - cy];
      const q = Math.hypot(i, j);
      if (q > r) continue;
      // two rays of light stand on a turning record; what turns is the mark on its label
      const at = Math.atan2(j, i);
      const shine = Math.abs(Math.cos(at + 0.75)) > 0.93;
      const label = q < 3.3;
      const hole = q < 1.1;
      const mark = label && Math.cos(at - spin) > 0.72;
      put(d, x, y, hole ? 0 : label ? +!mark : q > r - 1.1 ? 1 : q > 5 && q < r - 2 && shine ? 1 : 0);
    }
  const say = (s: string, y: number) => {
    const c = columns(s);
    const over = Math.max(0, c.length - ROOM);
    write(d, c, TEXT - Math.min(over, Math.max(0, step)), y, TEXT, COLS - 2);
  };
  say(title, 7);
  say(artist, 18);
  return d;
}
