import type { Cells } from "@/components/glyphs";

/** Parse "#"/"." rows into PixelGlyph cells (7 × 7 unless noted). */
function cells(rows: string[]): Cells {
  const out: Cells = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === "#") out.push([x, y]);
  });
  return out;
}

/* mailboxes */
export const G_PEN = cells(["....##.", "...#.##", "..#.##.", ".#.##..", "#.##...", "##.....", "#######"]);
export const G_AT = cells([".#####.", "#.....#", "#.###.#", "#.#.#.#", "#.####.", "#......", ".#####."]);
export const G_KEY = cells([".###...", "#...#..", "#.#.#..", "#...###", ".###.##", "......#", "......."]);
export const G_LOCK = cells(["..###..", ".#...#.", ".#...#.", "#######", "###.###", "###.###", "#######"]);
/** a sealed envelope: Sent */
export const G_LETTER = cells([".......", "#######", "##...##", "#.#.#.#", "#..#..#", "#.....#", "#######"]);

/* actions */
export const G_COPY = cells(["####...", "#..#...", "#.####.", "###..#.", "..#..#.", "..####.", "......."]);
export const G_CHECK = cells([".......", "......#", ".....#.", "#...#..", ".#.#...", "..#....", "......."]);
/** paper plane in profile (macOS Mail's Send) */
export const G_SEND = cells(["#......", "###....", ".####..", "..#####", ".####..", "###....", "#......"]);
export const G_BACK = cells(["....#..", "...#...", "..#....", ".#.....", "..#....", "...#...", "....#.."]);

/* elsewhere: each network's mark, 9 × 9; generic pixel marks, not brand logos */
/** angle brackets round a leaning stroke: code */
export const M_CODE = cells([
  ".........",
  "....#....",
  "..#.#.#..",
  ".#..#..#.",
  "#...#...#",
  ".#.#...#.",
  "..##..#..",
  "...#.....",
  ".........",
]);
/** a play button */
export const M_PLAY = cells([
  ".........",
  ".#######.",
  "###.#####",
  "###..####",
  "###...###",
  "###..####",
  "###.#####",
  ".#######.",
  ".........",
]);
/** a speech bubble, someone typing */
export const M_TOOT = cells([
  ".#######.",
  "#########",
  "#########",
  "##.#.#.##",
  "#########",
  "#########",
  ".#######.",
  ".##......",
  ".#.......",
]);
/** an X, one stroke bold and one thin */
export const M_X = cells([
  "##......#",
  ".##....#.",
  "..##..#..",
  "...###...",
  "....##...",
  "...#.##..",
  "..#...##.",
  ".#.....##",
  "#.......#",
]);
/** two beamed notes */
export const M_NOTES = cells([
  "...######",
  "...######",
  "...#....#",
  "...#....#",
  "...#....#",
  ".###..###",
  "####.####",
  "####.####",
  ".##...##.",
]);
/** a briefcase, its clasp on the seam: studies and work */
export const M_CASE = cells([
  ".........",
  "..#####..",
  "..#...#..",
  "#########",
  "#########",
  "#...#...#",
  "#########",
  "#########",
  ".........",
]);
