import type { Object3D } from "three";
import type { Cubes } from "@/components/room/cubes";

/** a part that moves about its own middle (in cubes) */
export type Moving = { cubes: Cubes; at: [number, number, number]; move: (o: Object3D, t: number) => void };
export type Landmark = { still: Cubes; moving: Moving[] };

export const TAU = Math.PI * 2;
export const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** stones or boards that aren't all the same */
export const mottled =
  (inks: string[], w = 3, h = 2) =>
  (x: number, y: number, z: number) => {
    const row = Math.floor(y / h);
    return inks[Math.floor(noise(Math.floor((x + z + (row % 2) * Math.ceil(w / 2)) / w) * 7.3 + row * 31.7) * inks.length)];
  };
