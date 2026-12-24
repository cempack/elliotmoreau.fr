/**
 * The site's typeface, measured: how wide a text will be, without a page to
 * try it on. Its letters can be drawn from half to one and a half times their
 * width and keep their weight, so any name can be made to fill any shape.
 */

/** what a letter takes, in ems, at its ordinary width */
const WIDTHS: Record<string, string> = { 0.2: "’'", 0.26: " .:!", 0.31: "iljI;îï\",", 0.38: "()“”", 0.48: "-", 0.54: "fLtF", 0.6: "zEZ17É/", 0.65: "ckvyKT23?ç045689", 0.77: "dgBCDGHOQSUVXYÇ«»AÀ", 0.84: "N&", 1: "mwMW", 1.13: "œ" };
const LETTER = new Map(Object.entries(WIDTHS).flatMap(([w, all]) => Array.from(all, (c) => [c, Number(w)] as const)));
/** (set a little tight, as on every sign) */
export const wide = (s: string) => Array.from(s).reduce((sum, c) => sum + (LETTER.get(c) ?? 0.68) - 0.02, 0);

/** how tall a capital stands, and how far a "g" hangs below the line, in ems */
export const CAP = 0.675;
const TAIL = 0.2;

/** the widths the typeface has, in per cent */
export const NARROW = 50;
export const BROAD = 150;
export const between = (v: number) => Math.min(BROAD, Math.max(NARROW, v));

export type Line = { text: string; /** the baseline, and the size, in the box's units */ y: number; size: number; /** per cent */ stretch: number };

/** `text` on as many lines as fill a box best, every line as wide as the box: what a poster does with a name */
export function fill(text: string, w: number, h: number): Line[] {
  // an address or a file name breaks before its "@" and its "."
  const words = text.trim().split(/\s+|(?=[@.]\w)/);
  let best: Line[] = [];
  let least = Infinity;
  for (let n = 1; n <= Math.min(words.length, 4); n++) {
    const rows = split(words, n);
    const hangs = rows.map((r): number => (/[gjpqy,ç]/.test(r) ? TAIL : 0));
    const gap = 0.12;
    // capitals, tails and the air between the lines share the height
    const size = h / (n * CAP + hangs.reduce((a, b) => a + b, 0) + (n - 1) * gap);
    let y = 0;
    let off = 0;
    const lines = rows.map((r, i) => {
      const needs = (100 * w) / (wide(r) * size);
      off = Math.max(off, Math.abs(Math.log(needs / 85)));
      y += CAP * size;
      const line = { text: r, y, size, stretch: between(needs) };
      y += (hangs[i] + gap) * size;
      return line;
    });
    if (off < least) [least, best] = [off, lines];
  }
  return best;
}

/** the words on `n` lines, as even as they can be */
function split(words: string[], n: number): string[] {
  if (n === 1) return [words.reduce((a, b) => a + (/^[@.]\w/.test(b) ? "" : " ") + b)];
  let best: string[] = [];
  let least = Infinity;
  for (let k = 1; k <= words.length - n + 1; k++) {
    const rows = [split(words.slice(0, k), 1)[0], ...split(words.slice(k), n - 1)];
    const most = Math.max(...rows.map(wide));
    if (most < least) [least, best] = [most, rows];
  }
  return best;
}
