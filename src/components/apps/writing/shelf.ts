import type { GhostPost } from "@/lib/ghost";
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
  en: { newest: "New", first: "Volume one", next: "Soon" },
  fr: { newest: "Nouveau", first: "Premier tome", next: "Bientôt" },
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
export function slotOf(posts: Pick<GhostPost, "slug">[], slug: string): number | null {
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
/** a full shelf, whatever is on it today: the view never jumps when a post comes out */
const ROW = WIDE * (BIG + 2 * SMALL) + 2 * GAP;

export const upright = (W: number, H: number) => W / H < 1.15;

/** the view of the shelf in a window: pixels to the metre, the middle of the row, and the line the books stand on */
export function view(W: number, H: number) {
  // a phone: the row right across, under the menu bar. All in widths, so that a photo lines up with it too
  if (upright(W, H)) return { scale: 1.2 * W, x: W / 2, y: 0.64 * W };
  const free = W * 0.97 - cardWidth(W);
  const [top, foot] = H < 560 ? [40, 62] : [46, 100];
  const high = (H - top - foot) * (H < 560 ? 0.8 : 0.64);
  const scale = Math.min((free * 0.84) / ROW, high / (BIG * TALL));
  return { scale, x: free / 2, y: top + (H - top - foot) * 0.48 + (scale * BIG * TALL) / 2 };
}
/** the card beside the shelf (library.css has the same sum) */
const cardWidth = (W: number) => Math.min(470, Math.max(320, W * 0.32));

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
  const left = (W - pw * k) * (tall ? 0.5 : 0.35);
  const top = (H - ph * k) * (tall ? 0 : 0.5);
  const [w, h] = [size * WIDE * s, size * TALL * s];
  return { x: left + v.x * k + (x - MIDDLE) * s - w / 2, y: top + v.y * k - h, w, h };
}
