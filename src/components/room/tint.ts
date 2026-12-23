import { Color } from "three";

/**
 * A scene can paint the whole room in its own colour: the walls (`room.dye`)
 * and what's written on them. The hue comes from a picture; how light it is
 * follows the hour, so the writing can always be read.
 */
export function hueOf(art: HTMLCanvasElement): { h: number; s: number } {
  const n = 24;
  const pen = Object.assign(document.createElement("canvas"), { width: n, height: n }).getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(art, 0, 0, n, n);
  const px = pen.getImageData(0, 0, n, n).data;
  // the hue most of the picture's colourful parts share
  const bins = new Float32Array(24);
  const sat = new Float32Array(24);
  const c = new Color();
  const hsl = { h: 0, s: 0, l: 0 };
  for (let i = 0; i < px.length; i += 4) {
    c.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, "srgb").getHSL(hsl, "srgb");
    const w = hsl.s * (1 - Math.abs(hsl.l * 2 - 1)) ** 0.7;
    const b = Math.floor(hsl.h * 24) % 24;
    bins[b] += w;
    sat[b] += w * hsl.s;
  }
  const near = (b: number) => bins[b] + 0.6 * (bins[(b + 1) % 24] + bins[(b + 23) % 24]);
  let best = 0;
  for (let b = 1; b < 24; b++) if (near(b) > near(best)) best = b;
  if (near(best) < 6) return { h: 0.62, s: 0.08 };
  return { h: (best + 0.5) / 24, s: Math.min(0.72, Math.max(0.42, sat[best] / bins[best])) };
}

/** the walls' colour, and the two inks that go with it */
export function coat({ h, s }: { h: number; s: number }, night: boolean) {
  const of = (sat: number, l: number) => new Color().setHSL(h, sat, l, "srgb");
  return night ? { paint: of(s * 0.9, 0.27), ink: of(0.7, 0.955), inverse: of(s, 0.2) } : { paint: of(s, 0.64), ink: of(Math.min(1, s + 0.1), 0.115), inverse: of(0.8, 0.965) };
}

/** what's written on the room takes the scene's colours; null: the hour's own again */
export function inkWith(c: ReturnType<typeof coat> | null) {
  const st = document.documentElement.style;
  const put = (name: string, v?: Color) => (v ? st.setProperty(name, `#${v.getHexString("srgb")}`) : st.removeProperty(name));
  put("--paint", c?.paint);
  put("--ink", c?.ink);
  put("--ink-inverse", c?.inverse);
}
