"use client";

import { useRoomEffect } from "@/components/room/stage";
import type { Room } from "@/components/room/room";
import { seat } from "./shelf";

/** rooms that know where to stand for the Blog */
const seated = new WeakSet<Room>();

/**
 * The camera's place in front of the posts' shelf. Given once and never taken
 * back: the shelf and an open book share it, so going from one to the other
 * moves nothing and the room has nothing to draw meanwhile.
 */
export function useShelfSeat() {
  useRoomEffect((r) => {
    if (seated.has(r)) return;
    seated.add(r);
    r.seat("blog", (W, H) => seat(W, H, r.clear));
  }, []);
}

/** the last book that was open, when it was closed, and how far down the list it had been picked */
export const last = { slug: "", when: 0, list: 0 };
/** that book, if it was closed just now to come back here */
export const justClosed = () => (last.slug && performance.now() - last.when < 1500 ? last.slug : null);
