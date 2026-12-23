import type { Vector3 } from "three";

/**
 * Where the old computer's glass lands in a window, and where the camera has
 * to stand for that. console.css does the same sums for the page's own part, so
 * that the two meet to the pixel.
 */

/** the glass, in metres */
export const GLASS = { w: 0.335, h: 0.25 };

/** a window with room for the real computer; anything smaller gets a flat screen */
export const roomy = (W: number, H: number) => W >= 1024 && H >= 560;
export type Frame = { x: number; y: number; w: number; h: number; /** pixels in a metre, at the glass */ ppm: number };

export function frame(W: number, H: number): Frame {
  const h = Math.min(H - 190, (W - 160) / 1.34);
  const w = h * 1.34;
  return { x: (W - w) / 2, y: 56 + (H - 190 - h) / 2, w, h, ppm: h / GLASS.h };
}

/** the middle of the glass and which way it faces (room.ts measures both) */
export type Tube = { at: Vector3; out: Vector3 };
type Shot = { eye: [number, number, number]; look: [number, number, number]; fov: number; lean: number };
const FOV = 30;
/** how far the camera stands from the glass */
export const distance = (H: number, f: Frame) => H / f.ppm / (2 * Math.tan((FOV * Math.PI) / 360));

/** to the visitor's right, and up, along the glass */
export function axes(t: Tube) {
  const right = t.out.clone().set(t.out.z, 0, -t.out.x).normalize();
  return { right, up: t.out.clone().cross(right) };
}

/** square to the glass, at the distance where it fills its place exactly */
export function facing(t: Tube, W: number, H: number): Shot {
  const { right, up } = axes(t);
  const f = roomy(W, H) ? frame(W, H) : { x: 0, y: H * 0.62, w: W, h: W / 1.34, ppm: W / GLASS.w };
  const look = t.at
    .clone()
    .addScaledVector(right, (W / 2 - f.x - f.w / 2) / f.ppm)
    .addScaledVector(up, (f.y + f.h / 2 - H / 2) / f.ppm);
  const eye = look.clone().addScaledVector(t.out, distance(H, f));
  return { eye: eye.toArray(), look: look.toArray(), fov: FOV, lean: 0 };
}
