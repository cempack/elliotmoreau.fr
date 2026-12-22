"use client";

import { useEffect, useSyncExternalStore } from "react";
import { store } from "../os/wallpaper/sunClock";
import type { City } from "./city";

/**
 * How the apps reach the 3D city behind them, without loading any of it:
 * `status` says whether there is one (no WebGL, or a machine too slow for
 * it, and the painted wallpaper stays), `city` is the handle once it runs.
 */

export const status = store<"wait" | "on" | "off">("wait");
export const city = store<City | null>(null);

export const useCity = () =>
  useSyncExternalStore(
    city.subscribe,
    city.get,
    () => null
  );

/** run something against the city, now and whenever `deps` change */
export function useCityEffect(run: (c: City) => void | (() => void), deps: React.DependencyList) {
  const c = useCity();
  useEffect(() => {
    if (c) return run(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, ...deps]);
}
