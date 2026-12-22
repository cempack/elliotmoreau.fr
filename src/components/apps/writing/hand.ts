import "./hand.css";

/**
 * A book in the visitor's hands: it leaves the shelf (or the list), comes
 * closer, opens, and its page becomes the screen; going back, it returns to
 * its place. About a second out, less than half a second back.
 *
 * The room draws one picture for all of it (the gap on the shelf). What moves
 * is a copy of the cover, by transform and opacity alone, so it stays smooth
 * while the next page is being put together, even on a phone.
 */

type Held = {
  slug: string;
  root: HTMLElement;
  book: HTMLElement;
  /** at rest in front of the visitor */
  ready: boolean;
  /** its page is there */
  here: boolean;
  timer: number;
};
let held: Held | null = null;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const html = () => document.documentElement;

/** where a book is held, closed: the middle of the window, a little above */
function grip() {
  const [W, H] = [window.innerWidth, window.innerHeight];
  const h = Math.min(H * 0.6, W * 0.98);
  const w = (h * 5) / 7;
  return { x: (W - w) / 2, y: (H - h) * 0.44, w, h };
}

function make(cover: Element) {
  const root = document.createElement("div");
  root.className = "hand";
  root.setAttribute("aria-hidden", "true");
  root.innerHTML = '<i class="hand-dim"></i><div class="hand-book"><i class="hand-page"></i><div class="hand-cover"><i class="hand-inside"></i></div></div>';
  const book = root.querySelector<HTMLElement>(".hand-book")!;
  root.querySelector(".hand-cover")!.append(cover.cloneNode(true));
  const g = grip();
  book.style.cssText = `left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px`;
  document.body.append(root);
  return { root, book, g };
}
/** the held book, laid over `r` */
const over = (g: ReturnType<typeof grip>, r: { x: number; y: number; width: number }) => `translate(${r.x - g.x}px, ${r.y - g.y}px) scale(${r.width / g.w})`;

function clear(h: Held | null = held) {
  if (!h) return;
  window.clearTimeout(h.timer);
  h.root.remove();
  if (held === h) {
    held = null;
    delete html().dataset.hand;
  }
}
export { clear as letGo };

/**
 * Take a book down: `from` holds its cover (Book.tsx). False when this very
 * book is already on its way, so that an impatient second tap goes nowhere.
 */
export function takeDown(slug: string, from: Element) {
  if (held?.slug === slug) return false;
  clear();
  const cover = from.querySelector(".bk");
  if (calm() || !cover) return true;
  const r = cover.getBoundingClientRect();
  if (r.width < 8 || r.bottom < 0 || r.top > window.innerHeight) return true;
  const { root, book, g } = make(cover);
  // a page that never comes: put it down again
  const h: Held = (held = { slug, root, book, ready: false, here: false, timer: window.setTimeout(() => clear(h), 7000) });
  root.querySelector(".hand-dim")!.animate({ opacity: [0, 1] }, { duration: 420, easing: "ease-out", fill: "both" });
  book.animate({ transform: [over(g, r), "none"] }, { duration: 420, easing: "cubic-bezier(0.3, 0.7, 0.2, 1)", fill: "both" }).onfinish = () => {
    h.ready = true;
    if (h.here) open(h);
  };
  return true;
}

/** the page of a book is there: true if the book has still to open on it */
export function arrive(slug: string) {
  const h = held;
  if (!h || h.slug !== slug || h.here) return !!h?.here;
  h.here = true;
  // (hand.css keeps the page out of sight until the paper covers the window)
  html().dataset.hand = "";
  if (h.ready) open(h);
  return true;
}

function open(h: Held) {
  if (held !== h) return;
  const g = grip();
  const [W, H] = [window.innerWidth, window.innerHeight];
  const s = Math.max(W / g.w, H / g.h) * 1.06;
  const ease = "cubic-bezier(0.5, 0.05, 0.3, 1)";
  h.root.querySelector(".hand-cover")!.animate({ transform: ["rotateY(0deg)", "rotateY(-168deg)"] }, { duration: 520, easing: ease, fill: "both" });
  h.book.animate({ transform: ["none", `translate(${(W - g.w * s) / 2 - g.x}px, ${(H - g.h * s) / 2 - g.y}px) scale(${s})`] }, { duration: 460, delay: 90, easing: ease, fill: "both" }).onfinish = () => {
    delete html().dataset.hand;
    h.root.animate({ opacity: [1, 0] }, { duration: 160, easing: "ease-out", fill: "both" }).onfinish = () => clear(h);
  };
}

/** put a book back where its cover is on the page; `done` once it stands there */
export function putBack(to: Element, done: () => void) {
  clear();
  const cover = to.querySelector(".bk");
  const r = cover?.getBoundingClientRect();
  if (calm() || !cover || !r || r.width < 8) return done();
  const { root, book, g } = make(cover);
  root.dataset.back = "";
  root.querySelector(".hand-dim")!.animate({ opacity: [1, 0] }, { duration: 380, easing: "ease-in", fill: "both" });
  book.animate({ transform: ["none", over(g, r)] }, { duration: 400, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "both" }).onfinish = () => {
    done();
    root.animate({ opacity: [1, 0] }, { duration: 140, delay: 60, fill: "both" }).onfinish = () => root.remove();
  };
}
