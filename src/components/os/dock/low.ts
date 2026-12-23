"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { appForPath, type AppId } from "../apps";

/** apps whose object stands at the foot of a wide screen: the typewriter, the computer */
const FOOT: ReadonlySet<AppId> = new Set<AppId>(["contact", "work"]);

let asked = 0;
const listeners = new Set<() => void>();
const ask = (n: number) => {
  asked += n;
  listeners.forEach((l) => l());
};
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

/**
 * Any view can have the shelf wait at the edge of a wide screen while it is
 * up: `useLowShelf(true)`. (Phones keep it, but for one held sideways.)
 */
export function useLowShelf(on = true) {
  useEffect(() => {
    if (!on) return;
    ask(1);
    return () => ask(-1);
  }, [on]);
}

/** whether it should, now */
export function useShelfLow() {
  const n = useSyncExternalStore(subscribe, () => asked, () => 0);
  return FOOT.has(appForPath(usePathname()).id) || n > 0;
}
