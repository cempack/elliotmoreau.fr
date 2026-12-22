"use client";

import { useEffect, useSyncExternalStore } from "react";
import { listening } from "./player";
import { SLOW, live, watchLive } from "./live";

/** What the visitor is hearing on the site, if anything. */
export function useListening() {
  const { queue, at, state, along, hint, by } = useSyncExternalStore(listening.subscribe, listening.get, listening.server);
  return { song: state === "off" ? null : (queue[at] ?? null), following: queue[at + 1] ?? null, state, along, hint, by };
}

/** What Elliot is playing this second, asked for while this is on the page; null until it's known, or when nothing is on. */
export function useLive() {
  useEffect(() => watchLive(SLOW), []);
  return useSyncExternalStore(live.subscribe, live.get, live.server);
}
