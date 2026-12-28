"use client";

import { useSyncExternalStore } from "react";

// Keep the draggable desktop available in Control Center.
const key = "em-classic-desktop";
const listeners = new Set<() => void>();
let classic = false;
if (typeof window !== "undefined") {
  try {
    classic = localStorage.getItem(key) === "1";
  } catch {}
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export const useClassic = () =>
  useSyncExternalStore(
    subscribe,
    () => classic,
    () => false,
  );
