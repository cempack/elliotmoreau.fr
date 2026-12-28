/** Where everything stands, in the room's metres. scripts/room/projector.py has the machine and the light table at the same places. */

type P = [number, number, number];

/** the canvas: its middle, and its size */
export const CLOTH = { x: 0.2, y: 1.56, z: 0.95, w: 3.06, h: 1.78 } as const;
/** the largest a picture gets on it */
export const LARGEST = { w: 2.9, h: 1.62 } as const;
/** the end of the lens */
export const LENS: P = [0.24, 0.492, 4.14];
/** the tray's axis */
export const TRAY = { x: 0.24, z: 4.4 } as const;
/** the lit panel the slides lie on */
export const PANEL = { x: 1.12, y: 0.4662, z: 4.45, w: 1.15, d: 0.43 } as const;
/** where Poupie watches from, and how far the table is moved from where it was modelled: an upright window has the slides in the middle of it */
export const WIDE = { table: [0.17, -0.45], dog: { x: 1.36, z: 2.62, turn: -1.05 } } as const;
export const TALL = { table: [-0.8, -0.4], dog: { x: 1.36, z: 1.05, turn: -1.05 } } as const;
/** a short phone has no floor left between the canvas and the words: she watches from beside it, out of the picture */
const SHORT = { table: TALL.table, dog: { x: 2.7, z: 1.05, turn: -1.05 } } as const;
export const upright = (a: number) => a < 1.15;
export const staging = (a: number) => (!upright(a) ? WIDE : a < 0.54 ? TALL : SHORT);

/** a picture of these proportions, as large as the canvas takes it */
export function fitted(aspect: number) {
  const h = Math.min(LARGEST.h, LARGEST.w / aspect);
  return { w: h * aspect, h };
}

/** `n` slides laid out on the panel, as large as they go: the middle of each, and its side */
export function rows(n: number) {
  let best = { cols: 1, rows: 1, cell: 0 };
  for (let r = 1; r <= n; r++) {
    const cols = Math.ceil(n / r);
    const cell = Math.min((PANEL.w - 0.03) / cols, (PANEL.d - 0.03) / r);
    if (cell > best.cell) best = { cols, rows: r, cell };
  }
  const { cols, cell } = best;
  return {
    side: cell * 0.88,
    at: Array.from({ length: n }, (_, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      return [PANEL.x + (c - (cols - 1) / 2) * cell, PANEL.z + (r - (best.rows - 1) / 2) * cell] as const;
    }),
  };
}

/** where the Dock begins, and how far down the top bar comes, in CSS px */
const DOCK = 96;
const BAR = 34;

/** where you sit; `close`: right in front of the canvas */
export function seat(W: number, H: number, close: boolean) {
  const a = W / H;
  if (close) {
    // the whole canvas between the top bar and what's written under it
    const free = Math.max(0.5, 1 - (BAR + DOCK + 90) / H);
    const high = Math.max((CLOTH.h + 0.05) / free, CLOTH.w / a / 0.94);
    const down = (0.5 - (BAR + ((H - BAR - DOCK - 90) * 0.5)) / H) * high;
    return { eye: [CLOTH.x, CLOTH.y - down, CLOTH.z + 2.5] as P, look: [CLOTH.x, CLOTH.y - down, 0] as P, fov: (Math.atan(high / 2 / 2.5) * 360) / Math.PI, lean: 0.1, gain: 1 };
  }
  const tall = upright(a);
  const [x, z] = tall ? [CLOTH.x, 6.2] : [0.5, 7];
  const far = z - CLOTH.z;
  const half = tall ? (CLOTH.w * 0.525) / far / a : CLOTH.h / far / 2 / 0.44;
  // two things decide how high you sit and how far you look down: the canvas starts under the bar, the slides end above the Dock
  const table = z - PANEL.z - (tall ? TALL : WIDE).table[1];
  const top = Math.atan((1 - (2 * (tall ? 74 : BAR)) / H) * half);
  const low = Math.atan(-(1 - (2 * (DOCK + (tall ? 46 : 58))) / H) * half);
  const rise = (y: number) => Math.atan((CLOTH.y + CLOTH.h / 2 + 0.03 - y) / far);
  let [lo, hi] = [0.9, 3];
  for (let i = 0; i < 24; i++) {
    const y = (lo + hi) / 2;
    if (rise(y) - Math.atan((PANEL.y - y) / table) < top - low) lo = y;
    else hi = y;
  }
  const y = Math.min(2.86, lo);
  return { eye: [x, y, z] as P, look: [x - (tall ? 0 : 0.12), y + Math.tan(rise(y) - top) * far, CLOTH.z] as P, fov: (Math.atan(half) * 360) / Math.PI, lean: tall ? 0.12 : 0.35, gain: 1 };
}
