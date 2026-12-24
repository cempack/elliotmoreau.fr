/**
 * The map on the wall: a sheet of 1.4 by 0.88 m, Mercator, with a margin
 * and a strip for its title. Shared by the one in the room (print.ts), the
 * picture that takes its place without the room (scripts/atlas/map.py) and
 * whoever has to find a place on either.
 */
export const SHEET = { w: 1.4, h: 0.88, left: 0.045, low: 0.105, right: 1.355, top: 0.845, middle: 11, south: -1.2 };
/** metres to a radian */
export const SCALE = (SHEET.right - SHEET.left) / (2 * Math.PI);
/** where a place is on the sheet, in metres from its lower left corner */
export function onSheet(lat: number, lon: number): [number, number] {
  const turn = ((((lon - SHEET.middle + 180) % 360) + 360) % 360) - 180;
  const y = Math.asinh(Math.tan((Math.max(-84, Math.min(84, lat)) * Math.PI) / 180));
  return [(SHEET.left + SHEET.right) / 2 + (turn * Math.PI * SCALE) / 180, SHEET.low + (y - SHEET.south) * SCALE];
}

export type View = "globe" | "map" | "land";
/** something with a name on it, where it is in the window */
export type Spot = { id: string; x: number; y: number; on: boolean };
/** the part of the window that's free, in CSS px */
export type Zone = { x: number; y: number; w: number; h: number };

/** what a hand can do to whatever Atlas shows: the room's own things (world.ts), or their pictures (flat.ts) */
export type Stage = {
  open(view: View, zone: Zone): void;
  close(): void;
  choose(id: string, o?: { plane?: boolean; now?: boolean }): void;
  grab(): void;
  drag(dx: number, dy: number): void;
  toss(vx: number, vy: number): void;
  nearer(by: number, held?: boolean): void;
  whole(): void;
  zoomed(v: View): number;
  spots(): Spot[];
  card(x: number, y: number): string | null;
  /** another view that can be seen from this one, under a finger */
  behind(x: number, y: number): View | null;
  /** the trip is followed: called at each stop, then with null */
  whenPassed(run: (i: number | null) => void): () => void;
  stop(i: number | null): void;
  follow(): void;
  readonly reached: number;
};
