import { store } from "../wallpaper/sunClock";
import type { Box } from "@/components/apps/now/places";

/**
 * Where the television stands, said by the page that has a place for it:
 * its picture and its case, in CSS px. `real`: the case is the 3D room's, so
 * only the picture is laid over it. "wait": it's on its way there. Null: no
 * such place on this page, so it stands in the corner while it plays.
 */
export type TvSeat = { hole: Box; shell: Box; real: boolean };
export const tvSeat = store<TvSeat | "wait" | null>(null);
