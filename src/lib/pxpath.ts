/** Pixel runs as one SVG path per fill instead of one <rect> per run. */
export type PxRun = { x: number; y: number; w?: number; h?: number };
export function pxPath(runs: readonly PxRun[], pad = 0): string {
  let d = "";
  for (const r of runs) {
    const w = (r.w ?? 1) + pad;
    const h = (r.h ?? 1) + pad;
    d += `M${r.x} ${r.y}h${w}v${h}h${-w}z`;
  }
  return d;
}

