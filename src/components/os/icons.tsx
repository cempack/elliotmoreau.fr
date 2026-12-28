"use client";

import type { AppId } from "./apps";

/**
 * CONTRACT (owner: dock agent)
 * Pixel app icons: hand-drawn 16×16 cell maps rendered as crisp SVG rects
 * (shapeRendering crispEdges), on a dark tile lit from above by the app
 * accent, with a hairline rim and a top highlight. `size` in CSS px. Decorative
 * (aria-hidden): labels live on the button/link.
 *
 * The cell size snaps to whole or half CSS px for the tile size you ask
 * for, so the pixels stay square and even at 28 (Search) and up.
 */

export type IconId = AppId | "terminal" | "spotlight";




/* Each map is 16×16. "." is empty; every other character is a palette key.
   Shapes are centred on the 16 grid (even widths) and keep a one-cell
   margin so the drop shadow never clips. */







/* The icons that show their app's state (liveIcons.ts): each reads only
   its own source. */

