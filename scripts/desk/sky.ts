// npx tsx scripts/desk/sky.ts: a day of sky over Toulouse, midnight to
// midnight, to public/desk/sky.webp. It runs past while the admin opens
// (src/components/apps/admin/Dawn.tsx), so it is small, and its two ends meet.
import sharp from "sharp";
import { paint } from "../../src/components/apps/admin/sky/paint";
import { midnight } from "../../src/components/apps/admin/sky/toulouse";

const DAY = 86_400_000;
const W = 320;
const H = 272;
/** the rows over the roofs across the river */
const SKY = 152;

// the banks stand in the way of the first and the last hours: those come
// from a second picture, noon to noon, where they're over the middle
const from = midnight("2026-03-20");
const day = paint({ W, H, from, to: from + DAY });
const night = paint({ W, H, from: from - DAY / 2, to: from + DAY / 2 });
const out = new Uint32Array(W * SKY);
for (let x = 0; x < W; x++) {
  const byDay = x > W * 0.23 && x < W * 0.71;
  for (let y = 0; y < SKY; y++) out[y * W + x] = byDay ? day[y * W + x] : night[y * W + ((x + W / 2) % W)];
}
void sharp(Buffer.from(out.buffer), { raw: { width: W, height: SKY, channels: 4 } })
  .removeAlpha()
  .png({ palette: true, colours: 64, dither: 0 })
  .toBuffer()
  .then((png) => sharp(png).webp({ lossless: true, effort: 6 }).toFile("public/desk/sky.webp"))
  .then((i) => console.log(`${i.width}x${i.height}, ${i.size} bytes`));
