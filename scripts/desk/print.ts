// npx tsx scripts/desk/print.ts — static icons and stepped 3D turns.
import sharp from "sharp";
import { miniature, poses, type Model } from "../../src/components/apps/home/miniatures";

async function print(id: Model) {
  const size = 88,
    steps = 16;
  const paint = miniature(id, size);
  const frames = Array.from({ length: steps + 1 }, (_, n) => {
    const amount = n / steps;
    return Buffer.from(paint(poses[id] * (1 - 1.6 * amount), 0.22 + amount * 0.1, amount));
  });
  const image = (data: Buffer) => sharp(data, { raw: { width: size, height: size, channels: 4 } });
  await image(frames[0])
    .png()
    .toFile("public/desk/" + id + ".png");
  await sharp({ create: { width: size * frames.length, height: size, channels: 4, background: "#0000" } })
    .composite(
      frames.map((input, i) => ({
        input,
        raw: { width: size, height: size, channels: 4 as const },
        left: i * size,
        top: 0,
      })),
    )
    .png({ palette: true })
    .toFile("public/desk/" + id + "-turn.png");
}
void Promise.all((Object.keys(poses) as Model[]).map(print));
