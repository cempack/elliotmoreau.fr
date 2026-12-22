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

/** the lamps shine on this ink and not on the page's: as dark again, so that one passes for the other */
const ink = (c: string) => `color-mix(in srgb, ${c} 45%, #000)`;

/** Send is a stamp, so the letter leaves with it: in the corner it was in, or from under the sheet on a phone */
function stamp(g: CanvasRenderingContext2D, w: number, h: number, low: boolean) {
  const [sw, sh] = low ? [64, 44] : [92, 52];
  g.save();
  g.translate(w - (low ? 24 : 28) - sw, low ? h - 28 - sh : 30);
  g.rotate(0.028);
  g.fillStyle = "#fffaf0";
  g.fillRect(1.5, 1.5, sw - 3, sh - 3);
  // torn off along its holes
  for (let x = 2; x < sw; x += 5) for (const y of [1.5, sh - 1.5]) g.fillRect(x, y - 1.5, 2.6, 3);
  for (let y = 2; y < sh; y += 5) for (const x of [1.5, sw - 1.5]) g.fillRect(x - 1.5, y, 3, 2.6);
  g.fillStyle = "#1f4783";
  g.fillRect(4, 4, sw - 8, sh - 8);
  g.strokeStyle = "#fdf6e6b0";
  g.strokeRect(6.5, 6.5, sw - 13, sh - 13);
  // a paper plane, as on the real ones
  g.fillStyle = "#fdf6e6";
  g.translate(sw / 2, sh / 2);
  g.scale(sh / 52, sh / 52);
  g.beginPath();
  for (const [x, y] of [[-15, 1], [16, -12], [3, 13], [-2, 5]]) g.lineTo(x, y);
  g.fill();
  g.strokeStyle = "#1f4783";
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(16, -12);
  g.lineTo(-2, 5);
  g.stroke();
  g.restore();
}

/**
 * `root` is the sheet's element, `tall` how much paper to draw in CSS px; what
 * matches `skip` isn't ink. `whole`: the letter as it leaves, stamped, without
 * the hints for whoever writes.
 */
export async function typeset(root: HTMLElement, tall: number, { skip, whole = false }: { skip: string; whole?: boolean }) {
  await typeFace();
  const box = root.getBoundingClientRect();
  // the page may still be on its way in: only sizes count
  const w = root.offsetWidth;
  const { c, g } = sheetOf(w, tall, Math.min(2, Math.max(1.5, window.devicePixelRatio || 1)), whole);
  const left = box.left;
  const top = box.top;
  g.textBaseline = "alphabetic";
  const pen = (cs: CSSStyleDeclaration) => {
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    g.fillStyle = ink(cs.color);
    const m = g.measureText("Hg");
    return { up: m.fontBoundingBoxAscent, down: m.fontBoundingBoxDescent };
  };
  const hidden = (el: Element) => el.closest(skip) || el.closest("svg, .sr-only, [data-off], [hidden]") || !el.getClientRects().length;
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
    // the hint is for whoever writes, not for whoever reads
    if (!el.value && whole) continue;
    const { up, down } = pen(el.value ? cs : getComputedStyle(el, "::placeholder"));
    const r = el.getBoundingClientRect();
    const x = r.left - left + parseFloat(cs.paddingLeft);
    const said = el.value || el.placeholder;
    if (el instanceof HTMLTextAreaElement) {
      const line = parseFloat(cs.lineHeight);
      const y = r.top - top + parseFloat(cs.paddingTop) - el.scrollTop;
      wrapType(said, columns(el)).forEach(({ from, to }, i) => g.fillText(said.slice(from, to).trimEnd(), x, y + i * line + (line - up - down) / 2 + up));
    } else {
      // a field shows no more than fits in it
      g.save();
      g.beginPath();
      g.rect(x, r.top - top, r.width, r.height);
      g.clip();
      g.fillText(said, x, r.top - top + (r.height - up - down) / 2 + up);
      g.restore();
    }
  }
  // the lines of the header, dotted as they are on the page
  g.strokeStyle = "#74616a99";
  g.setLineDash([1, 2]);
  for (const el of root.querySelectorAll(".tw-line")) {
    if (hidden(el)) continue;
    const r = el.getBoundingClientRect();
    g.beginPath();
    g.moveTo(r.left - left, r.bottom - top - 0.5);
    g.lineTo(r.right - left, r.bottom - top - 0.5);
    g.stroke();
  }
  if (whole) stamp(g, w, tall, !root.querySelector<HTMLElement>(".tw-letter > .tw-air")?.offsetWidth);
  return onPaper(c);
}

/** a clean sheet */
export const blank = (w: number, h: number) => onPaper(sheetOf(w, h, 1.5).c);
