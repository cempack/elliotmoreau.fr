"use client";

import { useEffect, useMemo, useState } from "react";
import { plan, sleeveBox, spots, type Box, type Free, type Plan, type Spots } from "./places";

/**
 * Where Now's things are on this window: in the live room, or on the photo
 * that stands in for it. The photos are taken in a window of a known size
 * (scripts/room/stills.mjs) with nothing on the shelves, so the same sums say
 * where to lay the records, the display and the keys.
 */
const FREE = {
  row: { top: 40, bottom: 96, side: 0 },
  near: { top: 46, bottom: 20, side: 0 },
  // a short phone shows only the middle of the photo: everything stands there
  stack: { top: 130, bottom: 164, side: 0 },
};
const PHOTO = { row: plan(2064, 960, FREE.row), near: plan(740, 360, FREE.near), stack: plan(399, 840, FREE.stack) };

export type Stage = Spots & {
  /** the television on the screen is the room's or the photo's own, so only the picture is laid over it */
  real: boolean;
  plan: Plan;
  free: Free;
  /** a sleeve's outline, `d` places behind the front one */
  sleeve: (d: number, watching: number) => Box;
};

function live(W: number, H: number, free: Free): Stage {
  const p = plan(W, H, free);
  return { ...spots(p), real: true, plan: p, free, sleeve: (d, w) => sleeveBox(p, d, w) };
}
function photo(W: number, H: number, free: Free): Stage {
  const p = plan(W, H, free);
  const of = PHOTO[p.kind];
  const there = spots(of);
  const k = Math.max(W / of.W, H / of.H);
  // hifi.css: a phone on its side sees the photo from its lower left corner, the others from the middle
  const [x, y] = p.kind === "near" ? [0, H - of.H * k] : [(W - of.W * k) / 2, (H - of.H * k) / 2];
  const on = (b: Box): Box => ({ x: x + b.x * k, y: y + b.y * k, w: b.w * k, h: b.h * k });
  let [tv, shell] = [on(there.tv), on(there.shell)];
  // YouTube's player may not be smaller than this, however small the photo is
  const more = 204 / tv.h;
  let real = of.rests;
  if (tv.h < 200.5) {
    real = false;
    const [cx, foot] = [shell.x + shell.w / 2, shell.y + shell.h];
    const grow = (b: Box): Box => ({ x: cx + (b.x - cx) * more, y: foot + (b.y - foot) * more, w: b.w * more, h: b.h * more });
    [tv, shell] = [grow(tv), grow(shell)];
  }
  const over = Math.max(0, shell.x + shell.w + 4 - W);
  // nor may the menu bar lie over it
  const under = Math.max(0, free.top + 2 - shell.y);
  if (over || under) real = false;
  [tv, shell] = [tv, shell].map((b) => ({ ...b, x: b.x - over, y: b.y + under }));
  return { amp: on(there.amp), tv, shell, real, note: on(there.note), ledge: y + there.ledge * k, plan: { ...p, rests: of.rests }, free, sleeve: (d, w) => on(sleeveBox(of, d, w)) };
}

/** the stock photographs are being taken: the page lays its own things over them (scripts/room/stills.mjs) */
export const still = () => {
  try {
    return sessionStorage.getItem("em-still") !== null;
  } catch {
    return false;
  }
};

/** null until the page knows its size */
export function useStage(room: boolean): Stage | null {
  const [win, setWin] = useState<{ W: number; H: number; free: Free } | null>(null);
  useEffect(() => {
    // the bars' heights are in CSS, notches and all: ask an element that lies between them
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;width:1px;top:var(--menubar-bottom);bottom:calc(var(--dock-h) + env(safe-area-inset-bottom, 0px));left:max(env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px))";
    document.body.append(probe);
    // a floating Dock stands a little off the bottom edge
    const read = () => {
      const [W, H] = [window.innerWidth, window.innerHeight];
      const b = probe.getBoundingClientRect();
      if (still()) return setWin({ W, H, free: FREE[plan(W, H, FREE.row).kind] });
      const upright = W / H < 1.15;
      setWin({ W, H, free: { top: Math.round(b.top) + (upright ? 6 : 2), bottom: Math.round(H - b.bottom) + (H >= 560 && W >= 768 ? 16 : 0), side: Math.round(b.left) } });
    };
    read();
    window.addEventListener("resize", read);
    return () => {
      window.removeEventListener("resize", read);
      probe.remove();
    };
  }, []);
  return useMemo(() => win && (room ? live : photo)(win.W, win.H, win.free), [win, room]);
}
