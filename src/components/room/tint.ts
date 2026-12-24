import { Color } from "three";
import type { SkyPhase } from "@/components/os/sky";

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
export function coat({ h, s }: { h: number; s: number }, phase: SkyPhase) {
  const night = phase === "night";
  const of = (sat: number, l: number) => new Color().setHSL(h, sat, l, "srgb");
  const wall = night ? of(s * 0.82, 0.36) : of(s, 0.64);
  // the floor, where the writing stands, is in the shade: that's the colour to be read against
  const paint = wall.clone().multiplyScalar(night ? 0.8 : phase === "day" ? 0.62 : 0.28);
  const light = 0.2126 * paint.r + 0.7152 * paint.g + 0.0722 * paint.b < 0.19;
  return light ? { wall, paint, ink: of(0.85, 0.965), inverse: of(Math.min(1, s + 0.1), 0.17) } : { wall, paint, ink: of(Math.min(1, s + 0.1), 0.1), inverse: of(0.8, 0.965) };
}

const lum = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const ratio = (a: Color, b: Color) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
let light: boolean | null = null;
/** the floor the page was last dressed for */
let worn: Color | null = null;
const put = (name: string, v?: Color) => {
  const st = document.documentElement.style;
  if (v) st.setProperty(name, `#${v.getHexString("srgb")}`);
  else st.removeProperty(name);
};
/** dark writing or pale? For what comes in black or in white and in nothing between (Apple's logo) */
const say = (deep: boolean | null) => {
  if (deep == null) delete document.documentElement.dataset.ink;
  else document.documentElement.dataset.ink = deep ? "deep" : "pale";
};

/**
 * What is written on the floor takes its colour from the floor as it was
 * drawn (room.ts, onFloor), so that whatever the hour, the song or the country
 * does to it, the shade under the words is the floor's own and the words can
 * be read. null: the hour's own colours again (globals.css).
 */
export function wear(floor: Color | null) {
  if (!floor) {
    worn = null;
    light = null;
    for (const n of ["--paint", "--ink", "--ink-inverse"]) put(n);
    say(null);
    return;
  }
  // a new colour here has the browser restyle the whole page: only for one that can be told apart
  if (worn && Math.abs(worn.r - floor.r) + Math.abs(worn.g - floor.g) + Math.abs(worn.b - floor.b) < 0.012) return;
  worn = floor.clone();
  const hsl = { h: 0, s: 0, l: 0 };
  floor.getHSL(hsl, "srgb");
  const pale = new Color().setHSL(hsl.h, Math.min(0.9, hsl.s + 0.2), 0.965, "srgb");
  const deep = new Color().setHSL(hsl.h, Math.min(0.75, hsl.s + 0.25), 0.11, "srgb");
  const [p, d] = [ratio(pale, floor), ratio(deep, floor)];
  // the two inks don't take turns when it's a close call
  light = light == null ? p > d * 1.25 : light ? p > d * 0.8 : p > d * 1.25;
  const ink = light ? pale : deep;
  const paint = floor.clone();
  // the shade makes up what's missing, a little at a time
  for (let i = 0; i < 24 && ratio(ink, paint) < 5.2; i++) paint.offsetHSL(0, 0, light ? -0.02 : 0.02);
  put("--paint", paint);
  put("--ink", ink);
  put("--ink-inverse", light ? deep : pale);
  say(!light);
}

/** without a room there is no floor to look at: the scene's colour, as worked out from the picture */
export function inkWith(c: ReturnType<typeof coat> | null) {
  put("--paint", c?.paint);
  put("--ink", c?.ink);
  put("--ink-inverse", c?.inverse);
  say(c && lum(c.ink) < lum(c.paint));
}
