"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Which project a visitor is at (`?repo=`). Kept in the address, so a link
 * leads straight there and the browser's Back works.
 */
export type Where = { repo: string };

const EVENT = "em:pc";

function parse(search: string): Where {
  return { repo: new URLSearchParams(search).get("repo") ?? "" };
}
let seen = "";
let was = parse("");
/** a stable object for as long as the address doesn't change */
function read() {
  if (location.search !== seen) was = parse((seen = location.search));
  return was;
}
const nothing = parse("");
function subscribe(f: () => void) {
  window.addEventListener("popstate", f);
  window.addEventListener(EVENT, f);
  return () => {
    window.removeEventListener("popstate", f);
    window.removeEventListener(EVENT, f);
  };
}
export const useWhere = () => useSyncExternalStore(subscribe, read, () => nothing);

/** The router changes the address without a word to anyone: this passes it on.
    Mounted once, in a Suspense of its own so pages stay static. */
export function Whereabouts() {
  const q = useSearchParams();
  useEffect(() => void window.dispatchEvent(new Event(EVENT)), [q]);
  return null;
}

/** go there; `replace` leaves no step behind for Back */
export function visit(to: Partial<Where>, replace = false) {
  const url = new URL(location.href);
  if (to.repo) url.searchParams.set("repo", to.repo);
  else url.searchParams.delete("repo");
  if (url.href === location.href) return;
  if (replace) history.replaceState(history.state, "", url);
  else history.pushState(history.state, "", url);
  window.dispatchEvent(new Event(EVENT));
}
