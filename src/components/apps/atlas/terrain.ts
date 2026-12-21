import type { ReliefData } from "./relief/scene";

export type Stop = [string, number, number];
// Suggested routes. These are geographic waypoints, not claims about past visits.
export const routes: Record<string, Stop[]> = {
  japan: [
    ["Sapporo", 141.35, 43.06],
    ["Tokyo", 139.69, 35.67],
    ["Nagoya", 136.91, 35.18],
    ["Kyoto", 135.77, 35.01],
    ["Fukuoka", 130.4, 33.6],
  ],
  france: [
    ["Toulouse", 1.44, 43.6],
    ["Bordeaux", -0.58, 44.84],
    ["Paris", 2.35, 48.86],
    ["Lyon", 4.84, 45.76],
  ],
  russia: [
    ["Москва", 37.62, 55.75],
    ["Казань", 49.12, 55.79],
    ["Иркутск", 104.28, 52.29],
    ["Владивосток", 131.88, 43.12],
  ],
  canada: [
    ["Vancouver", -123.12, 49.28],
    ["Calgary", -114.07, 51.05],
    ["Toronto", -79.38, 43.65],
    ["Montréal", -73.57, 45.5],
  ],
  ireland: [
    ["Dublin", -6.26, 53.35],
    ["Cork", -8.47, 51.9],
    ["Galway", -9.05, 53.27],
  ],
  "northern-ireland": [
    ["Belfast", -5.93, 54.6],
    ["Antrim", -6.21, 54.72],
    ["Derry", -7.32, 55],
  ],
  spain: [
    ["Barcelona", 2.17, 41.39],
    ["Madrid", -3.7, 40.42],
    ["Sevilla", -5.98, 37.39],
  ],
  canaries: [
    ["Arrecife", -13.55, 28.96],
    ["Las Palmas", -15.43, 28.12],
    ["Santa Cruz", -16.25, 28.46],
  ],
  usa: [
    ["Seattle", -122.33, 47.61],
    ["San Francisco", -122.42, 37.77],
    ["Denver", -104.99, 39.74],
    ["New York", -74, 40.71],
  ],
  "south-africa": [
    ["Cape Town", 18.42, -33.92],
    ["Durban", 31.02, -29.86],
    ["Johannesburg", 28.05, -26.2],
  ],
  norway: [
    ["Oslo", 10.75, 59.91],
    ["Bergen", 5.32, 60.39],
    ["Trondheim", 10.4, 63.43],
    ["Tromsø", 18.96, 69.65],
  ],
};

const palette = [
  0xe7c99b, 0xcac995, 0xacc192, 0x88af86, 0x719b80, 0x5d8979, 0x47756b, 0x416461, 0x6b8176, 0x9ea89f,
  0xd7d5c6, 0xfaf2df,
];
function tint(c: number, f: number) {
  const channel = (shift: number) => Math.min(255, Math.max(0, ((c >> shift) & 255) * f)) | 0;
  return 0xff000000 | (channel(0) << 16) | (channel(8) << 8) | channel(16);
}
// Orthographic height field. Sample the sea plane back to front and raise
// each pixel by its elevation. The same projection anchors the stops.
export function terrain(
  data: ReliefData,
  stops: Stop[],
  width: number,
  height: number,
  angle: number,
  zoom: number,
  active: number,
  flight?: { from: number; zoom: number; t: number },
) {
  const { W, H, b } = data;
  const heights = Uint8Array.from(atob(data.d), (v) => v.charCodeAt(0));
  function value(x: number, y: number) {
    if (x < 0 || y < 0 || x >= W - 1 || y >= H - 1) return 0;
    const i = x | 0,
      j = y | 0,
      u = x - i,
      v = y - j,
      n = j * W + i;
    return (
      (heights[n] * (1 - u) + heights[n + 1] * u) * (1 - v) +
      (heights[n + W] * (1 - u) + heights[n + W + 1] * u) * v
    );
  }
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const pos = ([, lon, lat]: Stop) => [
    ((lon - b[0]) / (b[1] - b[0])) * W - 0.5,
    ((b[3] - lat) / (b[3] - b[2])) * H - 0.5,
  ];
  const tilt = 0.7;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  heights.forEach((v, n) => {
    if (!v) return;
    const x = n % W,
      y = Math.floor(n / W),
      px = x * cos - y * sin,
      py = x * sin + y * cos;
    left = Math.min(left, px);
    right = Math.max(right, px);
    top = Math.min(top, py);
    bottom = Math.max(bottom, py);
  });
  const mobile = width < height;
  const t = flight?.t ?? 1;
  const blend = (from: number, to: number) => from + (to - from) * t;
  const magnification = blend(flight?.zoom ?? zoom, zoom);
  const scale =
    Math.min(
      (width * (mobile ? 0.94 : 0.87)) / Math.max(1, right - left),
      (height * (mobile ? 0.49 : 0.76)) / Math.max(1, (bottom - top) * tilt),
    ) * magnification;
  function centre(index: number) {
    if (index < 0) return [(left + right) / 2, (top + bottom) / 2, mobile ? 0.5 : 0.54, mobile ? 0.57 : 0.55];
    const [x, y] = pos(stops[index]);
    return [x * cos - y * sin, x * sin + y * cos, 0.5, mobile ? 0.57 : 0.49];
  }
  const start = centre(flight?.from ?? active);
  const [mx, my, fx, fy] = centre(active).map((v, i) => blend(start[i], v));
  const dx = width * fx,
    dy = height * fy;
  const rise = Math.min(width * 0.12, height * 0.17, 85) * Math.sqrt(magnification);
  const lift = (v: number) => (v <= 2 ? 0 : Math.round(4 + rise * (v / 255) ** 2));
  const points = stops.map((s) => {
    const [x, y] = pos(s);
    return {
      x: dx + (x * cos - y * sin - mx) * scale,
      y: dy + (x * sin + y * cos - my) * scale * tilt - lift(value(x, y)),
    };
  });
  function draw(ctx: CanvasRenderingContext2D) {
    const img = ctx.createImageData(width, height),
      pixels = new Uint32Array(img.data.buffer);
    let seed = 144;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let y = 0; y < height + rise + 8; y++) {
      const v = (y - dy) / (scale * tilt) + my;
      for (let x = 0; x < width; x++) {
        const u = (x - dx) / scale + mx,
          i = u * cos + v * sin,
          j = v * cos - u * sin,
          a = value(i, j);
        if (!a) continue;
        if (a < 3) {
          if (y < height) pixels[y * width + x] = 0xff8a8670;
          continue;
        }
        const peak = y - lift(a);
        const bright = 0.96 + (value(i - 0.22, j - 0.27) - value(i + 0.22, j + 0.27)) * 0.009 + rand() * 0.08;
        const base = palette[Math.min(11, Math.floor(a / 21))];
        const light = tint(base, bright),
          edge = tint(base, 0.68 * bright);
        for (let k = Math.min(height - 1, y + 7); k >= Math.max(0, peak); k--)
          pixels[k * width + x] =
            k <= peak + 1
              ? light
              : k <= peak + 4
                ? edge
                : k === y
                  ? 0xff99b7d1
                  : k > y
                    ? 0xff463529
                    : 0xff362f27;
        if (a > 38 && a < 165 && rand() < 0.036 && peak > 6) {
          const h = 2 + Math.floor(rand() * 5);
          for (let k = 0; k < h; k++) pixels[(peak - k) * width + x] = 0xff414d33;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    if (active >= 0 && points.length > 1) {
      ctx.beginPath();
      for (const p of points) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = "#173e46";
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = "#ffc08d";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  return { draw, points };
}
