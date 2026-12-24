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

/** the row of buttons over the sheet */
export const TAB = 52;
/** Send, under a phone's sheet: how far down it starts, and how tall it is */
const FOOT = 48;
/** from where the sheet meets the roller down to the space bar, in sheet widths */
const KEYS = 0.66;

/** the least sheet to write on over a whole keyboard: a name, a subject and a few lines */
const PAGE = 206;
/** and on a phone, where Send lies over the machine */
const UPRIGHT = 236;

/** the whole machine, with Send beside it; lower than this it's a phone on its side */
export const isWide = (W: number, H: number) => W >= 720 && H >= 450;

export function pageFor(W: number, H: number, v: View): Page {
  // in a low window the buttons go up beside the menu bar's, where there's room for both
  const top = v.bars.top + (isWide(W, H) && H < 680 && W >= 900 ? 0 : TAB);
  const foot = H - v.bars.foot;
  if (isWide(W, H)) {
    // the whole machine stands on the Dock, and the sheet gets what's over it: the lower the window, the smaller both
    const fits = Math.max(300, Math.min(Math.max(380, foot * 0.56), (foot - top - PAGE) / KEYS));
    // (and Send has to fit beside it)
    const w = Math.round(Math.min(600, fits, (W / 2 - 124) / 0.67));
    const base = v.free ? v.free.bottom - 24 : foot - w * (v.read ? 0.25 : KEYS);
    return { x: Math.round((W - w) / 2), w, base: Math.round(base), top, full: false };
  }
  // on its side, a phone has room for Send next to the sheet, not under it
  const flat = H < 450 && W > H;
  // half a computer's screen is wide for its height: a sheet right across it would push the keys out
  const across = W < 520 ? W - (W < 360 ? 24 : 32) : Math.max(380, Math.min(W - 32, (foot - top - UPRIGHT) / KEYS));
  const w = Math.round(flat ? Math.min(560, W - 210) : across);
  const x = Math.round(flat ? Math.min((W - w) / 2, W - w - 178) : (W - w) / 2);
  if (v.free) return { x, w, base: Math.round(v.free.bottom - (flat ? 6 : FOOT + 18)), top: Math.round(v.free.top + 8), full: true };
  if (flat) return { x, w, base: H - 26, top, full: true };
  // the whole keyboard, unless that leaves too little to write on
  return { x, w, base: Math.round(v.read ? foot - w * 0.13 : Math.max(foot - w * KEYS, Math.min(top + UPRIGHT, foot - w * 0.4))), top, full: true };
}

/**
 * Without a room there is a photo of it (room.css, `cover`), with a sheet in
 * its typewriter: where that sheet is in the picture, in the picture's px.
 */
const TALL = { W: 798, H: 1680, x: 194, w: 410, base: 1331 };
const BROAD = { W: 2064, H: 960, x: 785, w: 494, base: 556 };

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
