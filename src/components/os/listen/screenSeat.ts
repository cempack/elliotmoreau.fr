import { store } from "../wallpaper/sunClock";

/**
 * Where the screen hangs, said by the page that has a place for it: its
 * picture, in CSS px. Null: no such place on this page, so while a song plays
 * the picture stays in the corner.
 */
export type Seat = { x: number; y: number; w: number; h: number };
export const screenSeat = store<Seat | null>(null);

/** YouTube asks for 200 px each way at least */
const LEAST = 204;

/** In Now it comes down in front of the window, over the record. */
export function overRecord(W: number, H: number): Seat {
  if (W / H < 1.15) {
    const w = Math.min(560, W - 32);
    return { x: Math.round((W - w) / 2), y: 78, w, h: Math.round(Math.max(LEAST, (w * 9) / 16)) };
  }
  const h = Math.round(Math.max(LEAST, Math.min(460, H * 0.36)));
  const w = Math.round(Math.min((h * 16) / 9, W * 0.62));
  // clear of the words on the left (sign.css)
  const words = Math.min(64, Math.max(22, W * 0.04)) + Math.min(400, W * 0.3) + 24;
  return { x: Math.round(Math.max(H < 620 ? words : 0, Math.min(W * 0.52 - w / 2, W - w - 80))), y: Math.round(Math.max(38, H * 0.075)), w, h };
}
