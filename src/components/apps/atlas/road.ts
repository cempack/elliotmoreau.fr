import { PX, RUG, TOP } from "@/components/room/rug";

/**
 * The way from stop to stop, found on the ground itself: around the water
 * and the steep places, the way a road goes. The curves are drawn, not
 * surveyed; the stops are where they are.
 */
export type Road = {
  /** a point every so often: where, how high, and how far from the start */
  x: number[];
  y: number[];
  z: number[];
  far: number[];
  /** how far each stop is */
  stops: number[];
};
type Cell = readonly [number, number];
const [W, H] = [RUG.px, RUG.py];
const wobble = (i: number, j: number) => 0.5 + 0.5 * Math.sin(i * 0.55 + Math.sin(j * 0.41) * 2) * Math.cos(j * 0.6 + Math.sin(i * 0.33) * 2);

/** the cheapest way over the pixels */
function find(from: Cell, to: Cell, high: Float32Array, land: Uint8Array): Cell[] {
  const cost = new Float32Array(W * H).fill(Infinity);
  const back = new Int32Array(W * H).fill(-1);
  const done = new Uint8Array(W * H);
  const start = from[1] * W + from[0];
  const end = to[1] * W + to[0];
  cost[start] = 0;
  const open = new Set([start]);
  while (open.size) {
    let at = -1;
    let least = Infinity;
    for (const n of open) {
      const guess = cost[n] + Math.hypot((n % W) - to[0], Math.floor(n / W) - to[1]);
      if (guess < least) [least, at] = [guess, n];
    }
    if (at === end) break;
    open.delete(at);
    done[at] = 1;
    const [i, j] = [at % W, Math.floor(at / W)];
    for (let y = -1; y <= 1; y++)
      for (let x = -1; x <= 1; x++) {
        const [a, b] = [i + x, j + y];
        if ((!x && !y) || a < 1 || b < 1 || a >= W - 1 || b >= H - 1) continue;
        const n = b * W + a;
        if (done[n]) continue;
        const step = Math.hypot(x, y) * (1 + wobble(a, b) * 0.9 + (Math.abs(high[n] - high[at]) / PX) * 1.6 + (land[n] ? 0 : 40));
        if (cost[at] + step >= cost[n]) continue;
        cost[n] = cost[at] + step;
        back[n] = at;
        open.add(n);
      }
  }
  const way: Cell[] = [];
  for (let n = end; n >= 0; n = back[n]) way.unshift([n % W, Math.floor(n / W)]);
  return way;
}

export function build(stops: Cell[], via: (Cell | undefined)[], high: Float32Array, land: Uint8Array): Road {
  const road: Road = { x: [], y: [], z: [], far: [], stops: [0] };
  let far = 0;
  for (let s = 1; s < stops.length; s++) {
    const by = via[s];
    const way = by ? [...find(stops[s - 1], by, high, land), ...find(by, stops[s], high, land).slice(1)] : find(stops[s - 1], stops[s], high, land);
    // corners cut round, the two ends left where they are
    let line = way.map(([i, j]) => [i, j]);
    for (let pass = 0; pass < 5; pass++) line = line.map((p, n) => (n && n < line.length - 1 ? [(line[n - 1][0] + p[0] * 2 + line[n + 1][0]) / 4, (line[n - 1][1] + p[1] * 2 + line[n + 1][1]) / 4] : p));
    line.forEach(([i, j], n) => {
      if (s > 1 && n === 0) return;
      const x = RUG.x + (i + 0.5 - W / 2) * PX;
      const z = RUG.z + (j + 0.5 - H / 2) * PX;
      const last = road.x.length - 1;
      if (last >= 0) far += Math.hypot(x - road.x[last], z - road.z[last]);
      road.x.push(x);
      road.z.push(z);
      road.far.push(far);
      // as high as the ground around it
      let top = 0;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) top = Math.max(top, high[Math.max(0, Math.min(H - 1, Math.round(j) + b)) * W + Math.max(0, Math.min(W - 1, Math.round(i) + a))] || 0);
      road.y.push(top);
    });
    road.stops.push(far);
  }
  // and no steps in it
  for (let pass = 0; pass < 6; pass++) road.y = road.y.map((v, n, all) => (all[Math.max(0, n - 1)] + v * 2 + all[Math.min(all.length - 1, n + 1)]) / 4);
  road.y = road.y.map((v) => v + TOP);
  return road;
}

/** the point so far along it */
export function along(road: Road, far: number) {
  const f = Math.max(0, Math.min(road.far[road.far.length - 1], far));
  let n = 1;
  while (n < road.far.length - 1 && road.far[n] < f) n++;
  const k = (f - road.far[n - 1]) / Math.max(1e-6, road.far[n] - road.far[n - 1]);
  const mix = (v: number[]) => v[n - 1] + (v[n] - v[n - 1]) * k;
  return { x: mix(road.x), y: mix(road.y), z: mix(road.z) };
}
