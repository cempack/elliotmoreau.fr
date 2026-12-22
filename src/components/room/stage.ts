"use client";

import { useEffect, useSyncExternalStore } from "react";
import { store } from "../os/wallpaper/sunClock";
import type { Clear, Room } from "./room";

/**
 * How the rest of the site reaches the room, without loading any of it:
 * `status` says whether there is one (no WebGL, or a machine too slow for
 * it, and a photo of the same room takes its place), `room` is the handle
 * once it runs, `loaded` how much of it has arrived.
 */
export const status = store<"wait" | "on" | "off">("wait");
export const room = store<Room | null>(null);
if (typeof window !== "undefined") (window as unknown as { __room: unknown }).__room = room; // DEBUG
export const loaded = store(0);
/** the letter being written in Mail: the typewriter in the room types it too */
export const draft = store({ subject: "", body: "" });

/** Mail is open and prints its own sheet: the desk's copy keeps out of the way */
export const writing = store(false);

/** the part of the window Atlas leaves free for the globe, the map or the chest */
export const share = store<Clear | null>(null);

export const useRoom = () => useSyncExternalStore(room.subscribe, room.get, () => null);
export const useRoomStatus = () => useSyncExternalStore(status.subscribe, status.get, () => "wait" as const);

/** run something against the room, now and whenever `deps` change */
export function useRoomEffect(run: (r: Room) => void | (() => void), deps: React.DependencyList) {
  const r = useRoom();
  useEffect(() => {
    if (r) return run(r);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, ...deps]);
}
