import "./hand.css";

/**
 * A book in the visitor's hands. It leaves the shelf (or the list), comes
 * closer and opens, and the page printed in it grows until it is the page on
 * the screen; closing, the page shrinks, the cover shuts over it and the book
 * goes back to its place. Under a second out, half a second back.
 *
 * What moves is a copy: the cover, and whatever part of the page is in sight.
 * It lies exactly over the real one where they meet, so nothing jumps or goes
 * blank, and it moves by transform and opacity alone, so it stays smooth on a
 * phone while the next page is being put together.
 */

type Box = { x: number; y: number; w: number; h: number };
type Held = {
  slug: string;
  root: HTMLElement;
  book: HTMLElement;
  /** at rest in front of the visitor */
  ready: boolean;
  /** its page is there */
  here: boolean;
  watch: number;
};
let held: Held | null = null;
/** the page that was just left, as it was on the screen */
let left: { slug: string; print: HTMLElement; box: Box; when: number; /** still opening: how far the book and its cover had got */ at?: [string, string] } | null = null;

const FLY = "cubic-bezier(0.3, 0.7, 0.2, 1)";
const TURN = "cubic-bezier(0.5, 0.05, 0.25, 1)";
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const html = () => document.documentElement;

/** where a book is held, closed: the middle of the window, a little above */
function grip(): Box {
  const [W, H] = [window.innerWidth, window.innerHeight];
  const h = Math.min(H * 0.6, W * 0.98);
  const w = (h * 5) / 7;
  return { x: (W - w) / 2, y: (H - h) * 0.44, w, h };
}
/** the held book, laid over something `wide` whose corner is at x, y */
const over = (g: Box, x: number, y: number, wide: number) => `translate(${x - g.x}px, ${y - g.y}px) scale(${wide / g.w})`;
/** ...and over a page: its corner on the page's corner, and large enough to cover it */
const wideFor = (g: Box, p: Box) => Math.max(p.w, (p.h / g.h) * g.w);

/* ── copies ── */

const seen = (r: DOMRect) => r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;
function lay(el: HTMLElement, r: DOMRect, from: { x: number; y: number }) {
  el.style.cssText += `;position:absolute;margin:0;max-width:none;max-height:none;min-height:0;left:${r.x - from.x}px;top:${r.y - from.y}px;width:${r.width}px;height:${r.height}px`;
  return el;
}
/** what's in sight of `el`, each piece where it is: a long article is never copied whole */
function sight(el: Element, from: { x: number; y: number }): HTMLElement {
  const r = el.getBoundingClientRect();
  const copy = lay(el.cloneNode(false) as HTMLElement, r, from);
  Array.from(el.children).forEach((child, i) => {
    const at = child.getBoundingClientRect();
    if (!seen(at)) {
      // (so that no other paragraph takes the first one's drop cap)
      if (!i) copy.append(document.createElement("i"));
      return;
    }
    if (child.matches(".tome-page, .prose")) return copy.append(sight(child, r));
    const piece = child.cloneNode(true) as HTMLElement;
    piece.querySelectorAll("img").forEach((im) => (im.decoding = "sync"));
    // a film would start loading again
    piece.querySelectorAll("iframe, video, audio").forEach((x) => {
      const hole = document.createElement("div");
      hole.className = "hand-film";
      x.replaceWith(hole);
    });
    copy.append(window.getComputedStyle(child).position === "fixed" ? piece : lay(piece, at, r));
  });
  return copy;
}
/** the part of an open page that's on the screen, and where that is */
function printed(page: Element) {
  const r = page.getBoundingClientRect();
  const y = Math.max(0, r.y);
  const box = { x: r.x, y, w: r.width, h: window.innerHeight - y };
  const print = document.createElement("div");
  print.className = "tome hand-print";
  print.style.cssText = `width:${box.w}px;height:${box.h}px`;
  print.append(sight(page, box));
  return { print, box };
}

function make(cover: Element) {
  const root = document.createElement("div");
  root.className = "hand";
  root.inert = true;
  root.setAttribute("aria-hidden", "true");
  root.innerHTML = '<i class="hand-dim"></i><div class="hand-book"><div class="hand-page"></div><div class="hand-cover"><i class="hand-inside"></i></div></div>';
  const book = root.querySelector<HTMLElement>(".hand-book")!;
  // (up close there is room for its title, even if it came from the list)
  const near = cover.cloneNode(true) as HTMLElement;
  near.removeAttribute("data-small");
  root.querySelector(".hand-cover")!.append(near);
  const g = grip();
  book.style.cssText = `left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px`;
  document.body.append(root);
  return { root, book, g };
}
/** a page printed small in the book, so that it is life-size once the book covers the page */
function print(root: HTMLElement, g: Box, p: { print: HTMLElement; box: Box }) {
  p.print.style.transform = `scale(${g.w / wideFor(g, p.box)})`;
  root.querySelector(".hand-page")!.append(p.print);
}

function clear(h: Held | null = held) {
  if (!h) return;
  window.clearInterval(h.watch);
  h.root.remove();
  if (held === h) {
    held = null;
    delete html().dataset.hand;
  }
}
export { clear as letGo };

/* ── opening ── */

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
  if (r.width < 8 || !seen(r)) return true;

  // what it's taken from stays in sight although its page is about to go: the list slips away, an open book waits underneath
  const behind = from.closest(".lib, .tome");
  const still = behind && sight(behind, { x: 0, y: 0 });
  still?.classList.add("hand-still");
  const { root, book, g } = make(cover);
  if (behind && still) {
    const i = Array.from(behind.querySelectorAll("[data-slot]")).indexOf(from);
    if (i >= 0) still.querySelectorAll("[data-slot]")[i]?.remove();
    root.prepend(still);
    const [card, real] = [still, behind].map((el) => el.querySelector<HTMLElement>(".lib-card"));
    if (card && real) {
      card.scrollTop = real.scrollTop;
      card.animate({ opacity: [1, 0], transform: ["none", "translateY(70px)"] }, { duration: 300, easing: "cubic-bezier(0.4, 0, 0.8, 0.6)", fill: "both" });
    }
  }

  const start = window.location.pathname;
  const since = performance.now();
  const h: Held = (held = { slug, root, book, ready: false, here: false, watch: 0 });
  // Back, another app, or a page that never comes: put it down again
  h.watch = window.setInterval(() => {
    const now = window.location.pathname;
    if ((now !== start && !decodeURIComponent(now).endsWith(`/${slug}`)) || performance.now() - since > 8000) clear(h);
  }, 200);
  // (hand.css keeps the real pages out of sight meanwhile)
  html().dataset.hand = "";
  root.querySelector(".hand-dim")!.animate({ opacity: [0, 1] }, { duration: 380, easing: "ease-out", fill: "both" });
  book.animate({ transform: [over(g, r.x, r.y, r.width), "none"] }, { duration: 380, easing: FLY, fill: "both" }).onfinish = () => {
    h.ready = true;
    if (h.here) open(h);
  };
  return true;
}

/** the page of a book is there */
export function arrive(slug: string) {
  const h = held;
  if (!h || h.slug !== slug || h.here) return;
  // two frames on, it is scrolled to where it will be read from
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      h.here = true;
      if (h.ready) open(h);
    })
  );
}

function open(h: Held) {
  if (held !== h) return;
  const page = Array.from(document.querySelectorAll(".tome-page")).find((el) => !h.root.contains(el));
  if (!page) return clear(h);
  const g = grip();
  const p = printed(page);
  h.book.style.cssText = `left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px`;
  print(h.root, g, p);
  h.root.querySelector(".hand-cover")!.animate({ transform: ["rotateY(0deg)", "rotateY(-180deg)"] }, { duration: 500, easing: TURN, fill: "both" });
  h.book.animate({ transform: ["none", over(g, p.box.x, p.box.y, wideFor(g, p.box))] }, { duration: 520, easing: TURN, fill: "both" }).onfinish = () => {
    if (held !== h) return;
    delete html().dataset.hand;
    h.root.querySelectorAll(".hand-dim, .hand-still").forEach((el) => el.remove());
    h.root.animate({ opacity: [1, 0] }, { duration: 140, easing: "ease-out", fill: "both" }).onfinish = () => clear(h);
  };
}

/* ── closing ── */

/** the reader is about to go: remember the page as it was */
export function leave(slug: string, page: Element | null) {
  left = null;
  if (!page || calm() || (held && held.slug !== slug)) return;
  const at = held && [held.book, held.root.querySelector(".hand-cover")!].map((el) => window.getComputedStyle(el).transform);
  left = { slug, ...printed(page), when: performance.now(), at: (at as [string, string] | null) ?? undefined };
}

/**
 * Close the book that was just left. It covers the window at once, then goes
 * to `place()` as soon as that knows where (a cover on the page); `done` once
 * it stands there. False if there is nothing to close.
 */
export function putBack(slug: string, cover: Element | null, place: () => Element | null | undefined, done: () => void) {
  clear();
  const p = left;
  left = null;
  if (!p || !cover || p.slug !== slug || performance.now() - p.when > 1500) return false;
  const { root, book, g } = make(cover);
  print(root, g, p);
  const [from, open] = p.at ?? [over(g, p.box.x, p.box.y, wideFor(g, p.box)), "rotateY(-180deg)"];
  book.style.transform = from;
  const lid = root.querySelector<HTMLElement>(".hand-cover")!;
  lid.style.transform = open;
  const h: Held = (held = { slug, root, book, ready: false, here: true, watch: 0 });
  const since = performance.now();
  let [was, still] = ["", 0];
  const go = () => {
    if (held !== h) return done();
    const r = place()?.getBoundingClientRect();
    const there = !!r && r.width > 8 && seen(r);
    // (the camera may still be moving, or the browser putting the list's scroll back)
    const now = there ? `${Math.round(r.x)} ${Math.round(r.y)}` : "";
    still = now && now === was ? still + 1 : 0;
    was = now;
    if (still < 3 && performance.now() - since < 700) return void requestAnimationFrame(go);
    root.querySelector(".hand-dim")!.animate({ opacity: [1, 0] }, { duration: 460, easing: "ease-in", fill: "both" });
    lid.animate({ transform: [open, "rotateY(0deg)"] }, { duration: 340, easing: "cubic-bezier(0.4, 0, 0.3, 1)", fill: "both" });
    // (nowhere to be seen: it is put down below the edge of the window)
    const to = there ? over(g, r.x, r.y, r.width) : `translate(0px, ${window.innerHeight}px)`;
    book.animate({ transform: [from, to] }, { duration: 540, easing: "cubic-bezier(0.45, 0, 0.2, 1)", fill: "both" }).onfinish = () => {
      done();
      root.animate({ opacity: [1, 0] }, { duration: 140, delay: 50, fill: "both" }).onfinish = () => clear(h);
    };
  };
  requestAnimationFrame(() => requestAnimationFrame(go));
  return true;
}
