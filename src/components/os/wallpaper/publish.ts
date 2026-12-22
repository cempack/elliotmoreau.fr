import { skyLight } from "./light";

/** the hour's colours as CSS variables, so the interface sits in the same light as the city */
export function publishSky(ms: number) {
  const { sky, glow, water, amb } = skyLight(ms);
  const css = (v: readonly number[], k = 1) => `rgb(${v.map((n) => Math.round(Math.min(255, n * k))).join(" ")})`;
  const root = document.documentElement.style;
  sky.forEach((s, i) => root.setProperty(`--sky-${i + 1}`, css(s)));
  root.setProperty("--sky-glow", css(glow));
  root.setProperty("--sky-water", css(water));
  root.setProperty("--sky-amb", css(amb, 255));
}
