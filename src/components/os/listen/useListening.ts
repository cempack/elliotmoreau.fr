"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { listening } from "./player";
import { SLOW, live, watchLive } from "./live";
import { inBook, lookUp, readBook } from "./book";

/** What the visitor is hearing on the site, if anything. */
export function useListening() {
  const { queue, at, state } = useSyncExternalStore(listening.subscribe, listening.get, listening.server);
  return { song: state === "off" ? null : (queue[at] ?? null), state };
}

/** What Elliot is playing this second, asked for while this is on the page; null until it's known, or when nothing is on. */
export function useLive() {
  useEffect(() => watchLive(SLOW), []);
  return useSyncExternalStore(live.subscribe, live.get, live.server);
}

/** The song's extract; null when it can't be heard here, undefined until that's known. */
export function useExtract(url: string | undefined) {
  const [, read] = useState(0);
  useEffect(() => {
    let gone = false;
    const seen = () => void (gone || read((n) => n + 1));
    void readBook().then(async () => {
      seen();
      if (!url || inBook(url) !== undefined) return;
      await lookUp(url);
      seen();
    });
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
