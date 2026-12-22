/**
 * Where Mail's sheet stands in the window, in CSS px. The machine puts the
 * camera there (room/machine.ts), the page lays its words there (Paper.tsx),
 * and paper.css has the same sums for the time before either runs.
 */

export type Page = {
  x: number;
  w: number;
  /** where the sheet meets the roller */
  base: number;
  /** as high as it may reach; its tabs stick out above that */
  top: number;
  /** a phone's sheet is always as tall as it may be: its tabs keep their place, and only the letter moves */
  full: boolean;
};
export type View = {
  /** something long to read: the machine makes room */
  read: boolean;
  /** what the visitor's own keyboard leaves of the window */
  free: { top: number; bottom: number } | null;
  /** what the menu bar and the Dock take */
  bars: { top: number; foot: number };
};

/** how far a tab sticks out */
export const TAB = 46;
/** Send, under the sheet: how far down it starts, and how tall it is */
const FOOT = 48;

export const isWide = (W: number, H: number) => W >= 1024 && H >= 560;

export function pageFor(W: number, H: number, v: View): Page {
  if (isWide(W, H)) {
    const w = Math.round(Math.min(640, Math.max(540, H * 0.62)));
    const top = v.bars.top + TAB + 12;
    const base = Math.min(H - 60, Math.max(top + 380, H - 90 - w * (v.read ? 0.25 : 0.47)));
    return { x: Math.round((W - w) / 2), w, base: Math.round(base), top, full: false };
  }
  // on its side, a phone has room for Send next to the sheet, not under it
  const flat = H < 560 && W > H;
  const w = Math.round(flat ? Math.min(560, W - 190) : Math.min(600, W - (W < 360 ? 24 : 32)));
  const x = Math.round(flat ? Math.min((W - w) / 2, W - w - 164) : (W - w) / 2);
  if (v.free) return { x, w, base: Math.round(v.free.bottom - (flat ? 6 : FOOT + 16)), top: Math.round(v.free.top + 8), full: true };
  const top = v.bars.top + TAB + 6;
  if (flat) return { x, w, base: H - 26, top, full: true };
  const foot = H - v.bars.foot;
  // the machine's own keyboard down to its space bar, or three whole rows of it where that leaves the letter too little
  const keys = w * ((foot - top) * 0.36 > w * 0.6 ? 0.6 : 0.39);
  return { x, w, base: Math.round(foot - (v.read ? w * 0.13 : keys)), top, full: true };
}

/**
 * Without a room there is a photo of it (room.css, `cover`), with a sheet in
 * its typewriter: where that sheet is in the picture, in the picture's px.
 */
const TALL = { W: 798, H: 1680, x: 120, w: 556, base: 1374 };
const BROAD = { W: 2064, H: 960, x: 738, w: 590, base: 587 };

/** lays the photo so that its sheet is under ours, and moves ours where the photo wouldn't fill the window */
export function onPhoto(W: number, H: number, p: Page) {
  const s = W / H <= 1.15 ? TALL : BROAD;
  const k = Math.max(p.w / s.w, W / s.W, H / s.H);
  const w = Math.round(s.w * k);
  const wide = Math.min(s.x * k, Math.max(W - (s.W - s.x) * k, p.x - (w - p.w) / 2));
  const base = Math.round(p.top < 40 ? p.base : Math.min(s.base * k, Math.max(H - (s.H - s.base) * k, p.base)));
  const page = p.top < 40 ? p : { ...p, x: Math.round(wide), w, base };
  return { page, photo: { size: `${s.W * k}px ${s.H * k}px`, at: `${page.x - s.x * k}px ${page.base - s.base * k}px` } };
}
