import { onPaper, sheetOf } from "@/components/room/prints";
import { STAMP, STAMP_W } from "./stamp";

/**
 * Draws what's written on Mail's sheet, word for word where the page has it,
 * so the sheet in the room can carry the same letter: before the camera has
 * arrived, and once the sheet leaves the machine and folds.
 */

/** the lamps shine on this ink and not on the page's: as dark again, so that one passes for the other */
const ink = (c: string) => `color-mix(in srgb, ${c} 45%, #000)`;

/** a field's words in an element of the same shape, so that they can be measured: a text area tells nobody where its lines break */
function mirror(el: HTMLTextAreaElement | HTMLInputElement, text: string) {
  const cs = getComputedStyle(el);
  const d = document.createElement("div");
  for (const k of ["font", "letterSpacing", "textIndent", "tabSize"] as const) d.style[k] = cs[k];
  Object.assign(d.style, {
    position: "fixed",
    left: "0",
    top: "0",
    visibility: "hidden",
    pointerEvents: "none",
    width: `${el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)}px`,
    whiteSpace: el instanceof HTMLTextAreaElement ? "pre-wrap" : "pre",
    overflowWrap: "break-word",
  });
  d.textContent = text;
  document.body.append(d);
  return d;
}

/** where the caret is in a field, from the corner of its first letter */
export function caretAt(el: HTMLTextAreaElement | HTMLInputElement, at: number) {
  // what's above the paragraph only matters for how far down it is
  const d = mirror(el, el.value.slice(0, at));
  const end = document.createElement("span");
  // (the word it's in may go to the next line because of what follows it)
  end.textContent = el.value.slice(at).match(/^\S+/)?.[0] ?? "\u200b";
  d.append(end);
  const box = d.getBoundingClientRect();
  const r = end.getClientRects()[0] ?? end.getBoundingClientRect();
  const out = { x: r.left - box.left, y: r.top - box.top, across: box.width };
  d.remove();
  return out;
}

/** every word in a node, and where it stands: a word that breaks counts once a line */
function words(root: Node, each: (word: string, r: DOMRect, el: Element) => void) {
  const range = document.createRange();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    const text = n.nodeValue ?? "";
    if (!el || !text.trim()) continue;
    for (const w of text.matchAll(/\S+/g)) {
      range.setStart(n, w.index);
      range.setEnd(n, w.index + w[0].length);
      const lines = range.getClientRects();
      if (lines.length < 2) {
        if (lines[0]?.width) each(w[0], lines[0], el);
        continue;
      }
      // too long for a line: letter by letter
      for (let i = 0; i < w[0].length; i++) {
        range.setStart(n, w.index + i);
        range.setEnd(n, w.index + i + 1);
        const r = range.getBoundingClientRect();
        if (r.width) each(w[0][i], r, el);
      }
    }
  }
}

/**
 * `root` is the sheet's element, `tall` how much paper to draw in CSS px; what
 * matches `skip` isn't ink. `whole`: the letter as it leaves, without the hints
 * for whoever writes.
 */
export async function typeset(root: HTMLElement, tall: number, { skip, whole = false }: { skip: string; whole?: boolean }) {
  const face = getComputedStyle(root).fontFamily;
  await Promise.all([500, 700].map((w) => document.fonts.load(`${w} 16px ${face}`).catch(() => [])));
  const box = root.getBoundingClientRect();
  // the page may still be on its way in: only sizes count
  const { c, g } = sheetOf(root.offsetWidth, tall, Math.min(2, Math.max(1.5, window.devicePixelRatio || 1)));
  const { left, top } = box;
  g.textBaseline = "alphabetic";
  const pen = (cs: CSSStyleDeclaration) => {
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ("letterSpacing" in g) g.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
    g.fillStyle = ink(cs.color);
    const m = g.measureText("Hg");
    return { up: m.fontBoundingBoxAscent, down: m.fontBoundingBoxDescent };
  };
  const hidden = (el: Element) => el.closest(skip) || el.closest("svg, script, .sr-only, [data-off], [hidden]") || !el.getClientRects().length;
  words(root, (word, r, el) => {
    if (el.tagName === "TEXTAREA" || hidden(el)) return;
    const { up, down } = pen(getComputedStyle(el));
    g.fillText(word, r.left - left, r.top - top + (r.height - up - down) / 2 + up);
  });
  for (const el of root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")) {
    if (hidden(el) || el.tabIndex < 0) continue;
    // the hint is for whoever writes, not for whoever reads
    if (!el.value && whole) continue;
    const cs = getComputedStyle(el);
    const { up, down } = pen(el.value ? cs : getComputedStyle(el, "::placeholder"));
    const r = el.getBoundingClientRect();
    const x = r.left - left + parseFloat(cs.paddingLeft);
    // a field shows no more than fits in it
    g.save();
    g.beginPath();
    g.rect(x, r.top - top, r.width, r.height);
    g.clip();
    if (el instanceof HTMLTextAreaElement) {
      const d = mirror(el, el.value || el.placeholder);
      const at = d.getBoundingClientRect();
      const y = r.top - top + parseFloat(cs.paddingTop) - el.scrollTop;
      words(d, (word, b) => g.fillText(word, x + b.left - at.left, y + b.top - at.top + (b.height - up - down) / 2 + up));
      d.remove();
    } else g.fillText(el.value || el.placeholder, x, r.top - top + (r.height - up - down) / 2 + up);
    g.restore();
  }
  // the lines to write on
  g.fillStyle = "#0a1f4d40";
  for (const el of root.querySelectorAll(".tw-line")) {
    if (hidden(el)) continue;
    const r = el.getBoundingClientRect();
    g.fillRect(r.left - left, r.bottom - top - 2, r.width, 2);
  }
  for (const el of root.querySelectorAll<HTMLElement>(".tw-stamp svg")) {
    if (el.closest("[data-off]") || el.classList.contains("tw-mark")) continue;
    const r = el.getBoundingClientRect();
    const px = r.width / STAMP_W;
    for (const [x, y, w, h, fill] of STAMP) {
      g.fillStyle = fill;
      g.fillRect(r.left - left + x * px, r.top - top + y * px, w * px + 0.3, h * px + 0.3);
    }
  }
  return onPaper(c);
}

/** a clean sheet */
export const blank = (w: number, h: number) => onPaper(sheetOf(w, h, 1.5).c);
