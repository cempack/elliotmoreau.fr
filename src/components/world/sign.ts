import * as THREE from "three";
import { dice, ENAMEL, Geo } from "./geo";
import { BRIDGE_Z, deckAt } from "./toulouse";
import type { Actor, World } from "./world";

/** EmPixel is drawn on a grid of 0.09 em, each square a hair larger than its cell */
const EM = 200;
const CELL = 18;

/** the pixels of a line in the site's own font */
export async function lettering(text: string) {
  const font = `${EM}px EmPixel, monospace`;
  await document.fonts.load(font, text).catch(() => []);
  const cv = document.createElement("canvas");
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.font = font;
  cv.width = Math.ceil(ctx.measureText(text).width) + 2 * CELL;
  cv.height = EM * 1.6;
  ctx.font = font;
  ctx.fillText(text, CELL, EM * 1.1);
  const { data, width: W, height: H } = ctx.getImageData(0, 0, cv.width, cv.height);
  const on = (x: number, y: number) => x < W && y < H && data[(y * W + x) * 4 + 3] > 127;
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (on(x, y)) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  const cols = Math.max(0, Math.round((x1 - x0) / CELL)), rows = Math.max(0, Math.round((y1 - y0) / CELL));
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => on(x0 + 1 + (c + 0.5) * CELL, y0 + 1 + (r + 0.5) * CELL)));
}

/**
 * The name, in letters as tall as a house, standing on the Pont Neuf like
 * an old rooftop sign: cream faces, terracotta sides, struts behind. After
 * dark the bulbs come on.
 */
export async function nameSign(world: World, text: string, tall = false): Promise<Actor> {
  // on a phone the two words stack
  const lines = await Promise.all((tall ? text.split(" ").reverse() : [text]).map(lettering));
  const width = Math.max(...lines.map((l) => l[0]?.length ?? 1));
  const px = Math.min(2.7, 184 / width);
  const group = new THREE.Group();
  let y = deckAt(3) + 5;
  for (const rows of lines) {
    group.add(line(world, rows, px, y));
    y += (rows.length + 2) * px;
  }
  return { group };
}

function line(world: World, rows: boolean[][], px: number, base: number) {
  const cols = rows[0]?.length ?? 1;
  const g = new Geo();
  const x0 = 3 - (cols * px) / 2;
  const z = BRIDGE_Z - 3;
  const r = dice(4);
  rows.forEach((row, j) =>
    row.forEach((ink, i) => {
      if (!ink) return;
      const x = x0 + (i + 0.5) * px, y = base + (rows.length - 1 - j) * px;
      // a dark tray a little larger than the letter, so it reads against any sky
      g.box(x, y - px * 0.22, z - px * 0.3, px * 1.45, px * 1.45, px, "#4b1f35");
      g.box(x, y, z + px * 0.3, px, px, px * 1.3, "#d2573e");
      g.box(x, y, z + px, px, px, px * 0.2, "#fff6df", ENAMEL, 0.3 + r() * 0.12);
    })
  );
  // the scaffold
  for (let i = 0; i <= cols; i += 9) {
    const x = x0 + i * px;
    g.box(x, deckAt(x), z - 2.4, 0.5, base - deckAt(x) + rows.length * px * 0.8, 0.5, "#4a3a4c");
  }
  g.box(3, base - 0.7, z - 1, cols * px + 5, 0.7, 4.4, "#4a3a4c");
  const mesh = new THREE.Mesh(g.done(), world.material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
