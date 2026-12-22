/**
 * Redraws the still skies shown before the wallpaper's canvas has painted,
 * from the same city and the same light. Run it after changing either:
 *   npx tsx --tsconfig tsconfig.json scripts/studio/skies.ts
 * It prints the gradients for wallpaper.css, which stand in until these load.
 */
import sharp from "sharp";
import { buildCity } from "../../src/components/os/wallpaper/city";
import { lampsAt, relight } from "../../src/components/os/wallpaper/light";
import { pinnedMs } from "../../src/components/os/wallpaper/sunClock";

const SKIES = { night: "night", dawn: "dawn", day: "day", sunset: "dusk" } as const;
const SHAPES = { "": [480, 300], "-tall": [156, 338] } as const;
/** an ordinary day, so a run in June and one in December agree */
const DAY = new Date("2026-10-10T12:00:00+02:00");

async function draw() {
  for (const [shape, [W, H]] of Object.entries(SHAPES)) {
    const city = buildCity(W, H);
    for (const [file, phase] of Object.entries(SKIES)) {
      const ms = pinnedMs(phase, DAY);
      const px = new Uint32Array(city.W * city.H);
      relight(city, { ms, lamps: lampsAt(ms, city) }, px);
      const raw = Buffer.from(px.buffer);
      await sharp(raw, { raw: { width: city.W, height: city.H, channels: 4 } })
        .removeAlpha()
        .png({ palette: true, colours: 96, dither: 0 })
        .toFile(`public/studio/${file}${shape}.png`);
      if (shape) continue;
      const stops = [0, 0.2, 0.4, 0.55, 0.62, 0.7, 0.85, 0.99].map((at) => {
        const row = Math.floor(at * city.H) * city.W * 4;
        const c = [0, 1, 2].map((ch) => {
          let sum = 0;
          for (let x = 0; x < city.W; x++) sum += raw[row + x * 4 + ch];
          return Math.round(sum / city.W).toString(16).padStart(2, "0");
        });
        return `#${c.join("")} ${Math.round(at * 100)}%`;
      });
      console.log(`${phase}: linear-gradient(${stops.join(", ")})`);
    }
  }
}
void draw();
