import type { PlaceRow } from "@/lib/content";
import type { ReliefData } from "./relief/load";

// City centres anchor the illustration. The curves between them are schematic; the last pair is a town the road to a stop goes through.
export type Stop = [name: string, lon: number, lat: number, via?: [number, number]];
export function tripStops(place: Pick<PlaceRow, "home" | "id" | "status">, fr = false): Stop[] {
  if (place.home || place.status !== "been") return [];
  switch (place.id) {
    case "canada":
      return [
        ["Toronto", -79.38, 43.65],
        [fr ? "Chutes du Niagara" : "Niagara Falls", -79.08, 43.09],
        ["Kingston", -76.48, 44.23, [-79.38, 43.65]],
        ["Ottawa", -75.7, 45.42],
        ["Montréal", -73.57, 45.5],
        [fr ? "Québec" : "Québec City", -71.21, 46.81],
      ];
    case "ireland":
    case "northern-ireland":
      return [
        ["Dublin", -6.26, 53.35],
        ["Newcastle", -5.89, 54.21],
        ["Belfast", -5.93, 54.6],
        [fr ? "Retour à Dublin" : "Back to Dublin", -6.26, 53.35],
      ];
    default:
      return [];
  }
}

const cache = new WeakMap<ReliefData, Uint8Array>();
function decode(data: ReliefData) {
  let heights = cache.get(data);
  if (!heights) {
    heights = Uint8Array.from(atob(data.d), (v) => v.charCodeAt(0));
    cache.set(data, heights);
  }
  return heights;
}

// The left and right extremes of each row are sufficient to frame the
// rotated map. Scan the tile once, not on every frame of a flight.
const edges = new WeakMap<ReliefData, number[]>();
function outline(data: ReliefData) {
  const cached = edges.get(data);
  if (cached) return cached;
  const heights = decode(data);
  const rows: number[] = [];
  for (let i = 0; i < heights.length; i += data.W) {
    let left = i,
      right = i + data.W - 1;
    while (left <= right && !heights[left]) left++;
    if (left > right) continue;
    while (!heights[right]) right--;
    rows.push(left, right);
  }
  edges.set(data, rows);
  return rows;
}

export type Camera = { zoom: number; stop: number; focus: number };
export const overview: Camera = { zoom: 1, stop: 0, focus: 0 };
export function interpolate(start: Camera, end: Camera, progress: number): Camera {
  if (progress <= 0) return start;
  if (progress >= 1) return end;
  const t = progress * progress * (3 - 2 * progress);
  const mix = (a: number, b: number) => a + (b - a) * t;
  const pullBack = start.focus * end.focus * Math.min(0.42, Math.abs(start.stop - end.stop) * 0.15);
  return {
    zoom: Math.exp(mix(Math.log(start.zoom), Math.log(end.zoom))) * (1 - pullBack * 4 * t * (1 - t)),
    stop: start.focus === 0 ? end.stop : mix(start.stop, end.stop),
    focus: mix(start.focus, end.focus),
  };
}

const palette = [
  0xf4dca6, 0xd3dc96, 0xaed385, 0x86c078, 0x67a96e, 0x529268, 0x417c62, 0x44705f, 0x7a8a7a, 0xb2b8ac,
  0xe4e6dc, 0xffffff,
];
const DAYLIGHT = [1, 1, 1];
function tint(c: number, f: number, wash: number[]) {
  const channel = (shift: number, i: number) => Math.min(255, Math.max(0, ((c >> shift) & 255) * f * wash[i])) | 0;
  return 0xff000000 | (channel(0, 2) << 16) | (channel(8, 1) << 8) | channel(16, 0);
}
/** The coast: shallows two shades deep and a line of foam, cut from the land's own outline. */
function shallows(ctx: CanvasRenderingContext2D, img: ImageData, ratio: number, wash: number[]) {
  const make = (paint: (c: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    paint(c.getContext("2d")!);
    return c;
  };
  const land = make((c) => c.putImageData(img, 0, 0));
  const ink = (rgb: number[]) =>
    make((c) => {
      c.drawImage(land, 0, 0);
      c.globalCompositeOperation = "source-in";
      c.fillStyle = `rgb(${rgb.map((v, i) => Math.round(v * wash[i])).join(" ")})`;
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    });
  const ring = (rgb: number[], r: number, alpha: number, steps: number) => {
    const from = ink(rgb);
    const spread = make((c) => {
      for (let k = 0; k < steps; k++) {
        const t = (k / steps) * Math.PI * 2;
        c.drawImage(from, Math.round(Math.cos(t) * r), Math.round(Math.sin(t) * r * 0.72 + 3 * ratio));
      }
    });
    ctx.globalAlpha = alpha;
    ctx.drawImage(spread, 0, 0);
  };
  ctx.clearRect(0, 0, img.width, img.height);
  ring([96, 196, 208], 15 * ratio, 0.34, 20);
  ring([132, 222, 220], 8 * ratio, 0.5, 14);
  ring([246, 255, 250], 2.4 * ratio, 0.8, 8);
  ctx.globalAlpha = 1;
  ctx.drawImage(land, 0, 0);
}
// Orthographic height field. Sample the sea plane back to front and raise
// each pixel by its elevation. The same projection anchors the stops.
export function terrain(
  data: ReliefData,
  stops: Stop[],
  width: number,
  height: number,
  angle: number,
  camera: Camera,
  ratio = 1,
  wash = DAYLIGHT,
  /** nothing else on the picture: the land may have the middle of it */
  alone = false,
) {
  const { W, H, b } = data;
  const heights = decode(data);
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
  outline(data).forEach((n) => {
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
  const { zoom: magnification, focus, stop } = camera;
  const blend = (a: number, b: number) => a + (b - a) * focus;
  const scale =
    Math.min(
      (width * (alone ? 0.92 : mobile ? 0.94 : 0.64)) / Math.max(1, right - left),
      (height * (alone ? 0.74 : mobile ? 0.49 : 0.76)) / Math.max(1, (bottom - top) * tilt),
    ) * magnification;
  const index = Math.floor(stop);
  const midX = (left + right) / 2,
    midY = (top + bottom) / 2;
  const centre = (n: number) => {
    if (!stops[n]) return [midX, midY];
    const [x, y] = pos(stops[n]);
    return [x * cos - y * sin, x * sin + y * cos];
  };
  const [x0, y0] = centre(index),
    [x1, y1] = centre(index + 1);
  const mx = blend(midX, x0 + (x1 - x0) * (stop - index));
  const my = blend(midY, y0 + (y1 - y0) * (stop - index));
  const dx = width * blend(mobile || alone ? 0.5 : 0.645, 0.5);
  const dy = height * blend(mobile && !alone ? 0.6 : 0.53, mobile ? 0.48 : 0.45);
  const rise = Math.min(width * 0.12, height * 0.17, 85 * ratio) * Math.sqrt(magnification);
  const lift = (v: number) => (v <= 2 ? 0 : Math.round(4 * ratio + rise * (v / 255) ** 2));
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

    for (let y = 0; y < height + rise + 8; y++) {
      const v = (y - dy) / (scale * tilt) + my;
      for (let x = 0; x < width; x++) {
        const u = (x - dx) / scale + mx,
          i = u * cos + v * sin,
          j = v * cos - u * sin,
          a = value(i, j);
        if (!a) continue;
        if (a < 3) {
          if (y < height) pixels[y * width + x] = 0xffb8b08a;
          continue;
        }
        const peak = y - lift(a);
        // Grain and trees are tied to the terrain, so panning doesn't make them sparkle.
        const hash = Math.imul(Math.floor(i * 10), 374761393) + Math.imul(Math.floor(j * 10), 668265263);
        const noise = (Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0) / 4294967296;
        const bright = 0.96 + (value(i - 0.22, j - 0.27) - value(i + 0.22, j + 0.27)) * 0.009 + noise * 0.08;
        const base = palette[Math.min(11, Math.floor(a / 21))];
        const light = tint(base, bright, wash),
          edge = tint(base, 0.68 * bright, wash);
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
        if (a > 38 && a < 165 && noise < 0.024 && peak > 6) {
          const h = 2 + Math.floor(noise * 200);
          for (let k = 0; k < h; k++) pixels[(peak - k) * width + x] = 0xff414d33;
        }
      }
    }
    shallows(ctx, img, ratio, wash);
    if (!focus || points.length < 2) return;
    ctx.save();
    ctx.globalAlpha = focus;
    ctx.lineCap = "round";
    for (let n = 1; n < points.length; n++) {
      const a = points[n - 1],
        b = points[n];
      // Bow inland around Lake Ontario. The Irish return leg naturally
      // bends away from the outbound leg as its direction reverses.
      const bend = stops[0][0] === "Toronto" && n > 1 ? -0.29 : 0.25;
      const cx = (a.x + b.x) / 2 - (b.y - a.y) * bend;
      const cy = (a.y + b.y) / 2 + (b.x - a.x) * bend;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(cx, cy, b.x, b.y);
      ctx.strokeStyle = "#172432bb";
      ctx.lineWidth = 5 * ratio;
      ctx.stroke();
      ctx.setLineDash([5 * ratio, 6 * ratio]);
      ctx.strokeStyle = n <= stop ? "#ffc08d" : "#f5f2dd";
      ctx.lineWidth = 2 * ratio;
      ctx.stroke();
      ctx.setLineDash([]);
      if (stop > n - 1 && stop < n) {
        const t = stop - n + 1,
          r = 1 - t;
        const x = r * r * a.x + 2 * t * r * cx + t * t * b.x;
        const y = r * r * a.y + 2 * t * r * cy + t * t * b.y;
        // The travelled portion shares the curve and dash phase of the base path.
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(r * a.x + t * cx, r * a.y + t * cy, x, y);
        ctx.setLineDash([5 * ratio, 6 * ratio]);
        ctx.strokeStyle = "#ffc08d";
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(x, y, 6 * ratio, 0, Math.PI * 2);
        ctx.strokeStyle = "#1c1c23";
        ctx.stroke();
        ctx.fillStyle = "#ffc08d";
        ctx.fill();
      }
    }
    ctx.restore();
  }
  return { draw, points };
}
