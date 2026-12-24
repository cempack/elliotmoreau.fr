import type { BufferGeometry, Mesh, MeshStandardMaterial } from "three";
import type { Host } from "./fixture";
import type { Unpacked } from "./load";
import { printed } from "./surface";
import { c01, smooth } from "./ease";

/** The rug on the floor (scripts/room/room.py), in metres, and how many pixels it was drawn with. Apps turn it into something else. */
export const RUG = { x: 0.2, z: 2.75, w: 2.55, d: 1.76, px: 104, py: 72 } as const;
/** one of its pixels, in metres */
export const PX = RUG.w / RUG.px;
/** where its wool ends */
export const TOP = 0.012;
/** where Poupie stands on it when nothing goes on */
export const HOME = { x: RUG.x - 0.1, y: TOP, z: RUG.z - 0.05 };

export const wool = (host: Host): Mesh<BufferGeometry, MeshStandardMaterial> | undefined =>
  host.part("rug").find((m) => m.geometry.hasAttribute("uv1") && printed(m.material as MeshStandardMaterial)) as Mesh<BufferGeometry, MeshStandardMaterial> | undefined;

let known: { of: unknown; data: Uint8ClampedArray } | null = null;

/** its colours, pixel by pixel */
export function pixels(rug: Mesh<BufferGeometry, MeshStandardMaterial> | undefined) {
  const of = rug?.material.map?.image;
  if (!known || !of || known.of !== of) known = { of, data: read(rug) };
  return known.data;
}
function read(rug: Mesh<BufferGeometry, MeshStandardMaterial> | undefined) {
  const pen = Object.assign(document.createElement("canvas"), { width: RUG.px, height: RUG.py }).getContext("2d", { willReadFrequently: true })!;
  pen.imageSmoothingEnabled = false;
  const image = rug?.material.map?.image as Unpacked | undefined;
  if (image && "data" in image) {
    // (upside down, as the graphics card has it)
    const own = new OffscreenCanvas(image.width, image.height);
    own.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
    pen.setTransform(1, 0, 0, -1, 0, RUG.py);
    pen.drawImage(own, 0, 0, RUG.px, RUG.py);
    pen.resetTransform();
  } else if (image) pen.drawImage(image, 0, 0, RUG.px, RUG.py);
  return pen.getImageData(0, 0, RUG.px, RUG.py).data;
}

/**
 * Where a point of the rug finds its light on the room's light picture:
 * u = m[0]x + m[1]z + m[2], v = m[3]x + m[4]z + m[5].
 */
export function lay(rug: Mesh<BufferGeometry> | undefined): readonly [number, number, number, number, number, number] {
  if (!rug) return [0, 0, 0.5, 0, 0, 0.5];
  const [p, uv] = [rug.geometry.getAttribute("position"), rug.geometry.getAttribute("uv1")];
  // the three corners that are furthest apart say how the whole sheet lies
  const far = (f: (i: number) => number) => {
    let best = 0;
    for (let i = 1; i < p.count; i++) if (f(i) > f(best)) best = i;
    return best;
  };
  const [a, b, c] = [far((i) => -p.getX(i) - p.getZ(i)), far((i) => p.getX(i) - p.getZ(i)), far((i) => p.getZ(i) - p.getX(i))];
  const [bx, bz, cx, cz] = [p.getX(b) - p.getX(a), p.getZ(b) - p.getZ(a), p.getX(c) - p.getX(a), p.getZ(c) - p.getZ(a)];
  const d = bx * cz - cx * bz;
  const row = (at: (i: number) => number) => {
    const [o, u, v] = [at(a), at(b) - at(a), at(c) - at(a)];
    const x = (u * cz - v * bz) / d;
    const z = (v * bx - u * cx) / d;
    return [x, z, o - x * p.getX(a) - z * p.getZ(a)] as const;
  };
  return [...row((i) => uv.getX(i)), ...row((i) => uv.getY(i))] as const as readonly [number, number, number, number, number, number];
}

/** where the eye stands to see what the rug has become; `x`: what a phone, which sees less of it, looks at */
export function overRug(W: number, H: number, x: number = RUG.x) {
  const a = W / H;
  type P = [number, number, number];
  if (a >= 1.15) {
    const fov = 37.5 + 6 * smooth(c01((1.6 - a) / 0.45));
    // the picture stops just under the letters: half a name along the top, or behind the bar, reads as a mistake
    const down = Math.tan(((fov / 2 + 0.4) * Math.PI) / 180);
    return { eye: [-0.42, 2.02, 7] as P, look: [-0.48, 2.02 - 4.7 * down, 2.3] as P, fov, lean: 0.5, gain: 1.08 };
  }
  const to = RUG.x + Math.max(-0.42, Math.min(0.42, (x - RUG.x) * 0.62));
  return { eye: [to, 2.45, 6.4] as P, look: [to, 0.04, 3.02] as P, fov: Math.min(60, (Math.atan(1.06 / a / 4.2) * 360) / Math.PI), lean: 0.2, gain: 1.08 };
}
