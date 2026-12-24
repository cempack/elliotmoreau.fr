import sharp from "sharp";

/** How a GIF was laid out: its frames side by side, row after row, and how long each stays, in ms. */
export type Reel = { cols: number; rows: number; aspect: number; stays: number[] };

/** no more frames than this: a longer GIF skips some */
const FRAMES = 60;
/** px: what every phone takes as one picture, and all it should have to hold */
const SIDE = 4096;
const AREA = 9_000_000;
const WIDEST = 960;

/** the arrangement that leaves the frames the largest */
function grid(n: number, w: number, h: number) {
  let best = { cols: 1, rows: n, k: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const k = Math.min(1, WIDEST / w, SIDE / (cols * w), SIDE / (rows * h), Math.sqrt(AREA / (cols * w * rows * h)));
    if (k > best.k) best = { cols, rows, k };
  }
  return best;
}

/** Browsers don't give a GIF's frames away one by one, so they are all put on one sheet. */
export async function layOut(gif: Buffer): Promise<{ data: Buffer; reel: Reel }> {
  const meta = await sharp(gif, { animated: true, limitInputPixels: 600_000_000 }).metadata();
  const pages = meta.pages ?? 1;
  const [w, h] = [meta.width!, meta.pageHeight ?? meta.height!];
  const n = Math.min(pages, FRAMES);
  const first = Array.from({ length: n }, (_, i) => Math.floor((i * pages) / n));
  // (browsers slow down frames of 10 ms or less, which are mistakes)
  const each = Array.from({ length: pages }, (_, i) => ((meta.delay?.[i] ?? 100) > 10 ? meta.delay![i] : 100));
  const stays = first.map((p, i) => each.slice(p, first[i + 1] ?? pages).reduce((a, b) => a + b, 0));
  const { cols, rows, k } = grid(n, w, h);
  const [cw, ch] = [Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k))];
  const cells = [];
  for (const [i, page] of first.entries()) {
    const input = await sharp(gif, { page, pages: 1 }).resize(cw, ch, { fit: "fill" }).flatten({ background: "#ffffff" }).removeAlpha().raw().toBuffer();
    cells.push({ input, raw: { width: cw, height: ch, channels: 3 as const }, left: (i % cols) * cw, top: Math.floor(i / cols) * ch });
  }
  const data = await sharp({ create: { width: cols * cw, height: rows * ch, channels: 3, background: "#000000" } })
    .composite(cells)
    .webp({ quality: 82 })
    .toBuffer();
  return { data, reel: { cols, rows, aspect: w / h, stays } };
}
