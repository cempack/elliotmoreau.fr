import type { Post } from "@/lib/posts";
import type { Clear } from "@/components/room/room";

/**
 * The posts' shelf in the room's bookcase, in numbers: which books stand on
 * it, where, and where the camera stands to look at them. All of it is plain
 * arithmetic, so the page can put a cover over the photo of the room at the
 * very spot where the real book will be.
 */

/** how many books the shelf holds, covers out */
export const HOLDS = 3;

/** what's written on the books themselves, for the room as well as the page */
export const SAID = {
  en: { newest: "New", first: "Soon", next: "Soon" },
  fr: { newest: "Nouveau", first: "Bientôt", next: "Bientôt" },
};

/** a book as it was modelled, and the shelf it stands on, in metres */
export const BOOK = { wide: 0.238, tall: 0.33 };
const [WIDE, TALL, BASE, FRONT] = [BOOK.wide, BOOK.tall, 1.49, 0.24];
const MIDDLE = -2.27;
/** the newest is a larger format than the others */
const [BIG, SMALL, GAP] = [1.15, 0.92, 0.035];
/** from the camera to the covers */
const AWAY = 1.5;

/** the place of a post on the shelf, if it has one: newest first, left to right, as in the list */
export function slotOf(posts: Pick<Post, "slug">[], slug: string): number | null {
  const i = posts.findIndex((p) => p.slug === slug);
  return i < 0 || i >= HOLDS ? null : i;
}

/** where `n` books stand: the middle of each, and its size next to how it was modelled */
export function standing(n: number) {
  const sizes = Array.from({ length: n }, (_, i) => (i ? SMALL : BIG));
  let x = MIDDLE - (sizes.reduce((sum, s) => sum + s * WIDE, 0) + GAP * Math.max(0, n - 1)) / 2;
  return sizes.map((size) => {
    const at = x + (size * WIDE) / 2;
    x += size * WIDE + GAP;
    return { x: at, size };
  });
}
/** the bar's height and the room a leaning book takes, in CSS px */
const BAR = 84;
/** a full shelf, whatever is on it today: the view never jumps when a post comes out */
const ROW = WIDE * (BIG + 2 * SMALL) + 2 * GAP;

export const upright = (W: number, H: number) => W / H < 1.15;

/** the view of the shelf in a window: pixels to the metre, the middle of the row, and the line the books stand on */
export function view(W: number, H: number) {
  // a phone: the row right across, over the sign. All in widths, so that a photo lines up with it too
  if (upright(W, H)) return { scale: 1.17 * W, x: W / 2, y: 0.76 * W };
  // on its side: the sign is on the left, the books on the right
  if (H < 560) return { scale: Math.min((W * 0.6) / ROW, (H * 0.62) / (BIG * TALL)), x: W * 0.66, y: H * 0.8 };
  // (in a low window the tallest book stays under the bar)
  return { scale: Math.min((W * 0.66) / ROW, Math.min(H * 0.49, H * 0.595 - BAR) / (BIG * TALL)), x: W * 0.52, y: H * 0.595 };
}

/** where the camera stands for it, `clear` being what the room already does to make space (RoomLayer) */
export function seat(W: number, H: number, clear: Clear) {
  const { scale, x, y } = view(W, H);
  const [dx, dy] = [((clear[0] + clear[2]) / 2 - 0.5) * W, ((clear[1] + clear[3]) / 2 - 0.5) * H];
  const ex = MIDDLE + (W / 2 + dx - x) / scale;
  const ey = BASE + (y - H / 2 - dy) / scale;
  return {
    eye: [ex, ey, FRONT + AWAY] as [number, number, number],
    look: [ex, ey, 0] as [number, number, number],
    fov: (Math.atan(H / (2 * scale * AWAY)) * 360) / Math.PI,
  };
}

/** the front of book `i` of `n`, as a box in the room */
export function boxOf(i: number, n: number) {
  const { x, size } = standing(n)[i];
  return [x - (size * WIDE) / 2, BASE, FRONT - 0.03, x + (size * WIDE) / 2, BASE + size * TALL, FRONT] as const;
}

/** the photos of the shelf (scripts/room/stills.mjs), and how each lies behind the window */
const PHOTO = { wide: [1484, 928], tall: [798, 1680] } as const;
/** the front of book `i` of `n` over the photo, in CSS px */
export function onPhoto(i: number, n: number, W: number, H: number) {
  const tall = upright(W, H);
  const [pw, ph] = PHOTO[tall ? "tall" : "wide"];
  const k = Math.max(W / pw, H / ph);
  const v = view(pw, ph);
  const { x, size } = standing(n)[i];
  const s = v.scale * k;
  const left = (W - pw * k) * 0.5;
  // (in a low window the photo is cut above and below: further down, just enough for the whole of the tallest book. library.css does the same)
  const cut = (ph * k - H) / 2;
  const top = tall ? 0 : Math.min(0, Math.max(-cut, 24 - (v.y - BIG * TALL * v.scale) * k));
  const [w, h] = [size * WIDE * s, size * TALL * s];
  return { x: left + v.x * k + (x - MIDDLE) * s - w / 2, y: top + v.y * k - h, w, h };
}
