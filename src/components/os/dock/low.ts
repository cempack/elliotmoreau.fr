"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { appForPath, type AppId } from "../apps";

/** apps whose object stands at the foot of a wide screen: the typewriter, the computer */
const FOOT: ReadonlySet<AppId> = new Set<AppId>(["contact", "work"]);

const asked = 0;
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

/** whether it should, now */
export function useShelfLow() {
  const n = useSyncExternalStore(subscribe, () => asked, () => 0);
  return FOOT.has(appForPath(usePathname()).id) || n > 0;
}
