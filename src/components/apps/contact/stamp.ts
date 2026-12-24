/** Poupie on a stamp: one character a pixel, the paper's teeth round the edge included. Drawn by the page (Stamp.tsx) and on the sheet that folds (typeset.ts). */
const FACE = [
  ".kk............kk.",
  "kkkk..wwwwww..kkkk",
  "kkkkkttwwwwttkkkkk",
  "kkkttttwwwwttttkkk",
  "kk.tttkwwwwkttt.kk",
  "k..ttnnwwwwnntt..k",
  "...ttnnwwwwnntt...",
  "...wttwwwwwwttw...",
  "....wwwwnnwwww....",
  "....wwwnnnnwww....",
  ".....wwwnnwww.....",
  "......wwppww......",
  ".....ggggggggg....",
  "....wwwwwrwwwww...",
];
const INK: Record<string, string> = { k: "#29252f", w: "#fffaf2", t: "#d07f3c", n: "#17141b", p: "#f08a7c", g: "#7f7d8b", r: "#f2a493" };
export const STAMP_W = 26;
export const STAMP_H = 24;

/** what to fill, in stamp pixels: [x, y, width, height, colour] */
export const STAMP: [number, number, number, number, string][] = [
  [1, 1, STAMP_W - 2, STAMP_H - 2, "#fffdf8"],
  // the teeth: every other pixel
  ...Array.from({ length: STAMP_W / 2 }, (_, i) => [[i * 2 + (i * 2 === 0 ? 1 : 0), 0], [i * 2 + (i * 2 === 0 ? 1 : 0), STAMP_H - 1]]).flat().map(([x, y]) => [x, y, 1, 1, "#fffdf8"] as [number, number, number, number, string]),
  ...Array.from({ length: STAMP_H / 2 - 1 }, (_, i) => [[0, i * 2 + 2], [STAMP_W - 1, i * 2 + 2]]).flat().map(([x, y]) => [x, y, 1, 1, "#fffdf8"] as [number, number, number, number, string]),
  [3, 3, STAMP_W - 6, STAMP_H - 6, "#ffc531"],
  ...FACE.flatMap((row, y) => {
    const runs: [number, number, number, number, string][] = [];
    for (let x = 0; x < row.length; ) {
      let to = x + 1;
      while (row[to] === row[x]) to++;
      if (row[x] !== ".") runs.push([x + 4, y + 7, to - x, 1, INK[row[x]]]);
      x = to;
    }
    return runs;
  }),
];
