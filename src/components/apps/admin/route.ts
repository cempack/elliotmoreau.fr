"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";

/**
 * Where you are in the admin, kept in the URL's hash: `#mail`,
 * `#mail/<letter>`, `#places/canada`. Each step is a history entry, so the
 * browser's (and the phone's) Back goes from a letter to the list, not out
 * of the admin. A section with unsaved changes asks before it is left.
 */

export const PANES = ["overview", "mail", "blog", "stats", "projects", "texts", "places", "now", "settings", "system"] as const;
export type Pane = (typeof PANES)[number];
/** a section, or the phone's page of all sections */
export type View = Pane | "menu";
export type Route = { pane: View; id?: string };

/** links from before the redesigns still land somewhere sensible */
const OLD: Record<string, Pane> = { status: "overview", travels: "places", live: "settings" };

function parse(hash: string): Route {
  const [head, ...rest] = hash.replace(/^#/, "").split("/");
  const pane = head === "menu" || (PANES as readonly string[]).includes(head) ? (head as View) : (OLD[head] ?? "overview");
  let id: string | undefined;
  try {
    id = rest.length ? decodeURIComponent(rest.join("/")) || undefined : undefined;
  } catch {}
  return { pane, id };
}
const format = (r: Route) => `#${r.pane}${r.id ? `/${encodeURIComponent(r.id)}` : ""}`;

let here: string | null = null;
/** "ask": leaving would lose something; "kept": it saves itself on the way out (the blog), but not if the page is closed */
let unsaved: false | "ask" | "kept" = false;
/** somewhere to go once the unsaved changes are dealt with */
let waiting: Route | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

const read = () => {
  if (here === null) {
    // a letter's link in Elliot's notification email: /admin?thread=<id>
    const letter = new URLSearchParams(window.location.search).get("thread");
    here = letter ? format({ pane: "mail", id: letter }) : window.location.hash;
    if (letter) history.replaceState(history.state, "", window.location.pathname + here);
  }
  return here;
};

/** for what's worth fetching before the page is there */
export const opensOnToday = () => parse(read()).pane === "overview";

function moved() {
  const to = window.location.hash;
  if (to === here) return;
  if (unsaved === "ask" && parse(to).pane + (parse(to).id ?? "") !== parse(here ?? "").pane + (parse(here ?? "").id ?? "")) {
    // Back was pressed over unsaved changes: stay, and ask
    waiting = parse(to);
    history.pushState(null, "", here || format({ pane: "overview" }));
  } else here = to;
  tell();
}

function subscribe(cb: () => void) {
  if (!listeners.size) {
    window.addEventListener("popstate", moved);
    window.addEventListener("hashchange", moved);
  }
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
    if (listeners.size) return;
    window.removeEventListener("popstate", moved);
    window.removeEventListener("hashchange", moved);
    here = null;
  };
}

export function go(to: Route, { replace = false, force = false } = {}) {
  const hash = format(to);
  if (hash === here) return;
  if (unsaved === "ask" && !force) waiting = to;
  else {
    here = hash;
    history[replace ? "replaceState" : "pushState"](null, "", hash);
  }
  tell();
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, read, () => "");
  return useMemo(() => parse(hash), [hash]);
}

/** the step that's held back until the unsaved changes are dealt with */
export const useWaiting = () =>
  useSyncExternalStore(
    subscribe,
    () => waiting,
    () => null,
  );

/** answer for it: leave (dropping the changes), or stay */
export function settle(leave: boolean) {
  const to = waiting;
  waiting = null;
  if (leave && to) {
    unsaved = false;
    go(to, { force: true });
  }
  tell();
}

export const hasUnsaved = () => !!unsaved;

/** a section says whether it holds unsaved changes */
export function useUnsaved(dirty: boolean, kept = false) {
  useEffect(() => {
    unsaved = dirty && (kept ? "kept" : "ask");
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => {
      unsaved = false;
      window.removeEventListener("beforeunload", stop);
    };
  }, [dirty, kept]);
}
