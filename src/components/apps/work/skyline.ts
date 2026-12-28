import type { RepoInfo } from "@/lib/github";
const cols: Record<string, string> = {
  Go: "#6fcfc4",
  JavaScript: "#f0c251",
  TypeScript: "#5f9be0",
  Python: "#f2dc8c",
  CSS: "#e8805f",
  QML: "#3f9d84",
  Lua: "#9a7fd6",
  Shell: "#9ccb6a",
  Rust: "#a9583c",
  "C++": "#e79bb8",
  C: "#8896a8",
};
const others = "#b9bbc6";

export const colour = (language: string) => (Object.hasOwn(cols, language) ? cols[language] : others);
/** what a project's building looks like: small ones are houses, workshops and domes, big ones go up */
type Style = "tower" | "block" | "house" | "glass" | "dome" | "works" | "belfry";
const LOW: Style[] = ["house", "works", "dome"];
const HIGH: Style[] = ["glass", "block", "belfry"];
/** how wide it stands on its plot, and what its roof adds; the walls' height is the code's alone */
const SHAPE: Record<Style, { w: number; roof: number; wall?: string[] }> = {
  tower: { w: 0.39, roof: 70 },
  block: { w: 0.54, roof: 22 },
  house: { w: 0.52, roof: 40, wall: ["#d79078", "#cf7f69", "#e2ab8c"] },
  glass: { w: 0.36, roof: 30, wall: ["#8db4c4", "#9cc2c8", "#a7b6cf"] },
  dome: { w: 0.5, roof: 58, wall: ["#ead2ab", "#e9cba6", "#f0dcc0"] },
  works: { w: 0.58, roof: 62, wall: ["#b9706c", "#c67f6c", "#a8615c"] },
  belfry: { w: 0.31, roof: 66, wall: ["#d08a6f", "#c67f6c"] },
};
type Lot = { repo: RepoInfo; x: number; y: number; h: number; n: number; main: boolean; style: Style };
function pt(x: number, y: number, z: number) {
  return [Math.round(640 + (x - y) * 117), Math.round(128 + (x + y) * 58 - z)];
}
// Fill a diamond from its centre. Render back to front so taller buildings occlude the street behind them.
export function layout(repos: RepoInfo[]) {
  const lots: Lot[] = [];
  const dim = Math.max(5, Math.ceil(Math.sqrt(repos.length + 3)));
  const mid = Math.floor(dim / 2);
  const cells = Array.from({ length: dim * dim }, (_, i) => ({ x: i % dim, y: Math.floor(i / dim) }));
  const dist = ({ x, y }: (typeof cells)[number]) => (x - mid) ** 2 + (y - mid) ** 2;
  cells.sort((a, b) => dist(a) - dist(b));
  const tall = (r: RepoInfo) => Math.round(Math.min(116, 12 + Math.log(1 + (r.size ?? (r.stars + 1) * 200) / 35) * 17));
  const middle = repos.map(tall).sort((a, b) => a - b)[Math.floor(repos.length / 2)];
  repos.forEach((repo, n) => {
    const { x, y } = cells[n],
      main = !n;
    const h = main ? 150 : tall(repo);
    const kinds = h < middle ? LOW : HIGH;
    const style: Style = main ? "tower" : kinds[n % kinds.length];
    lots.push({ x, y, repo, h, main, n, style });
  });
  const scale = 5 / dim;
  return lots
    .sort((a, b) => a.x + a.y - b.x - b.y)
    .map((l) => {
      const [x, y] = pt(l.x + 0.5, l.y + 0.5, l.h + 30 + SHAPE[l.style].roof);
      return { ...l, left: (640 + (x - 640) * scale) / 12.8, top: (128 + (y - 128) * scale) / 7.6, scale };
    });
}
