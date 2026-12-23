import { pxPath } from "@/lib/pxpath";

/** The machine's own pictures: one bit a pixel, drawn at whole multiples. */
const ART = {
  disk: ["111111110", "101111011", "101111011", "101111011", "111111111", "110000011", "110000011", "110000011", "111111111"],
  city: ["000010000", "000111000", "000101000", "110111011", "110101011", "100111001", "110101011", "100111001", "111111111"],
  terminal: ["100000000", "110000000", "011000000", "001100000", "011000000", "110000000", "100011111", "000011111", "000000000"],
  left: ["0001", "0011", "0111", "1111", "0111", "0011", "0001"],
  right: ["1000", "1100", "1110", "1111", "1110", "1100", "1000"],
  up: ["0001000", "0011100", "0111110", "1111111"],
  down: ["1111111", "0111110", "0011100", "0001000"],
  eject: ["0001000", "0011100", "0111110", "1111111", "0000000", "1111111", "1111111"],
  out: ["0011111", "0000011", "0000101", "1101001", "1010000", "1000000", "1111100"],
  find: ["0111000", "1000100", "1000100", "1000100", "0111100", "0000110", "0000011"],
  close: ["1000001", "1100011", "0110110", "0011100", "0110110", "1100011", "1000001"],
  folder: ["111100000", "111111111", "100000001", "100000001", "100000001", "100000001", "111111111"],
  file: ["1111100", "1000110", "1000111", "1000001", "1000001", "1000001", "1111111"],
  grow: ["1110111", "1000001", "1000001", "0000000", "1000001", "1000001", "1110111"],
} as const;
export type IconName = keyof typeof ART;

const paths = new Map<IconName, string>();
export function Icon({ name, px = 2 }: { name: IconName; /** how big one of its pixels is */ px?: number }) {
  const rows = ART[name];
  let d = paths.get(name);
  if (d === undefined) {
    d = pxPath(rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === "1" ? [{ x, y, w: 1 }] : []))));
    paths.set(name, d);
  }
  const [w, h] = [rows[0].length, rows.length];
  return (
    <svg className="pc-icon" viewBox={`0 0 ${w} ${h}`} width={w * px} height={h * px} shapeRendering="crispEdges" aria-hidden focusable="false">
      <path d={d} fill="currentColor" />
    </svg>
  );
}
