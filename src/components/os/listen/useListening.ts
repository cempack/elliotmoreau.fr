"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { listening } from "./player";
import { SLOW, live, watchLive } from "./live";
import { inBook, readBook } from "./tube";

/** What the visitor is hearing on the site, if anything. */
export function useListening() {
  const { queue, at, state, along, hint } = useSyncExternalStore(listening.subscribe, listening.get, listening.server);
  return { song: state === "off" ? null : (queue[at] ?? null), following: queue[at + 1] ?? null, state, along, hint };
}

/** What Elliot is playing this second, asked for while this is on the page; null until it's known, or when nothing is on. */
export function useLive() {
  useEffect(() => watchLive(SLOW), []);
  return useSyncExternalStore(live.subscribe, live.get, live.server);
}

/** Whether a song can be heard here: true or false once our server's list has been read, undefined until then. */
export function useHeard(url: string | undefined) {
  const [, read] = useState(0);
  useEffect(() => {
    let gone = false;
    void readBook().then(() => !gone && read((n) => n + 1));
    return () => {
      gone = true;
    };
  }, [url]);
  return inBook(url);
}

const net = (l: () => void) => {
  window.addEventListener("online", l);
  window.addEventListener("offline", l);
  return () => {
    window.removeEventListener("online", l);
    window.removeEventListener("offline", l);
  };
};
/** the visitor's connection is gone, which explains any silence better than anything else */
export const useOffline = () =>
  useSyncExternalStore(
    net,
    () => !navigator.onLine,
    () => false
  );
