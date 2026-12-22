import { onPaper, sheetOf, typeFace } from "@/components/room/prints";

/**
 * Draws what's written on Mail's sheet, line for line where the page has it,
 * so the sheet in the room can carry the same letter: before the camera has
 * arrived, and once the sheet leaves the machine and folds.
 */

/** where a typewriter line breaks: `cols` letters across, words kept whole */
export function wrapType(text: string, cols: number) {
  const out: { from: number; to: number }[] = [];
  let at = 0;
  for (const para of text.split("\n")) {
    let from = 0;
    while (para.length - from > cols) {
      const space = para.lastIndexOf(" ", from + cols);
      const to = space > from ? space + 1 : from + cols;
      out.push({ from: at + from, to: at + to });
      from = to;
    }
    out.push({ from: at + from, to: at + para.length });
    at += para.length + 1;
  }
  return out;
}

/** how wide one letter is in a field: they're all the same */
let probe: CanvasRenderingContext2D | null = null;
export function pitch(cs: CSSStyleDeclaration) {
  probe ??= document.createElement("canvas").getContext("2d")!;
  probe.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  return probe.measureText("0").width || 9.6;
}
/** letters to a line, in a text area */
export function columns(ta: HTMLTextAreaElement) {
  const cs = getComputedStyle(ta);
  const inner = ta.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  return Math.max(8, Math.floor(inner / pitch(cs) + 0.01));
}

/** `root` is the sheet's element, `tall` how much paper to draw in CSS px; what matches `skip` isn't ink */
export async function typeset(root: HTMLElement, tall: number, skip = "") {
  await typeFace();
  const box = root.getBoundingClientRect();
  // the page may still be on its way in: only sizes count
  const w = root.offsetWidth;
  const { c, g } = sheetOf(w, tall, Math.min(2, Math.max(1.5, window.devicePixelRatio || 1)), !!skip);
  const left = box.left;
  const top = box.top;
  g.textBaseline = "alphabetic";
  const pen = (cs: CSSStyleDeclaration) => {
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    g.fillStyle = cs.color;
    const m = g.measureText("Hg");
    return { up: m.fontBoundingBoxAscent, down: m.fontBoundingBoxDescent };
  };
  const hidden = (el: Element) => (skip && el.closest(skip)) || el.closest("svg, .sr-only, [data-off], [hidden]") || !el.getClientRects().length;
  const range = document.createRange();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    const text = n.nodeValue ?? "";
    if (!el || !text.trim() || el.tagName === "TEXTAREA" || el.tagName === "SCRIPT" || hidden(el)) continue;
    const { up } = pen(getComputedStyle(el));
    for (const word of text.matchAll(/\S+/g)) {
      range.setStart(n, word.index);
      range.setEnd(n, word.index + word[0].length);
      const r = range.getBoundingClientRect();
      if (r.width) g.fillText(word[0], r.left - left, r.top - top + up);
    }
  }
  for (const el of root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea")) {
    if (hidden(el) || el.tabIndex < 0) continue;
    const cs = getComputedStyle(el);
    const { up, down } = pen(cs);
    const r = el.getBoundingClientRect();
    const x = r.left - left + parseFloat(cs.paddingLeft);
    if (!el.value) {
      // the hint is for whoever writes, not for whoever reads
      if (skip) continue;
      g.fillStyle = getComputedStyle(el, "::placeholder").color;
    }
    const said = el.value || el.placeholder;
    if (el instanceof HTMLTextAreaElement) {
      const line = parseFloat(cs.lineHeight);
      const y = r.top - top + parseFloat(cs.paddingTop) - el.scrollTop;
      wrapType(said, columns(el)).forEach(({ from, to }, i) => g.fillText(said.slice(from, to).trimEnd(), x, y + i * line + (line - up - down) / 2 + up));
    } else g.fillText(said, x, r.top - top + (r.height - up - down) / 2 + up);
  }
  return onPaper(c);
}

/** a clean sheet */
export const blank = (w: number, h: number) => onPaper(sheetOf(w, h, 1.5).c);
