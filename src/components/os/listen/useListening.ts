"use client";

import { useSyncExternalStore } from "react";
import { listening } from "./player";

/** What the visitor is hearing on the site, if anything. */
export function useListening() {
  const { queue, at, state } = useSyncExternalStore(listening.subscribe, listening.get, listening.server);
  return { song: state === "off" ? null : (queue[at] ?? null), following: queue[at + 1] ?? null, state };
}
