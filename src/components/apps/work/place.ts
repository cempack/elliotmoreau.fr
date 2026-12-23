"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

/**
 * What the old computer is running: a disk (`?repo=`) or one of its programs
 * (`?run=`), kept in the address so a link leads straight to it and the
 * browser's Back works. With neither, it shows what suits the window.
 */
export type Program = "disks" | "city" | "terminal";
export type Where = { repo: string; run: Program | "" };

const EVENT = "em:pc";
const PROGRAMS = ["disks", "city", "terminal"];

function parse(search: string): Where {
  const p = new URLSearchParams(search);
  const run = p.get("run") ?? "";
  return { repo: p.get("repo") ?? "", run: PROGRAMS.includes(run) ? (run as Program) : "" };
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
  for (const k of ["repo", "run"] as const) {
    if (to[k]) url.searchParams.set(k, to[k]);
    else url.searchParams.delete(k);
  }
  if (url.href === location.href) return;
  if (replace) history.replaceState(history.state, "", url);
  else history.pushState(history.state, "", url);
  window.dispatchEvent(new Event(EVENT));
}
