"use client";

import { released } from "../press";
import Link, { useLinkStatus } from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { APPS, appForPath, nowhere, type AppId } from "../apps";
import type { DeskApp } from "./objects";
import { DockModel } from "./DockModel";
import { useTerminal } from "../Terminal";
import { useContextMenu, type MenuItem } from "../context/ContextMenu";
import { lastIn, trail } from "../trail";
import { bounce, isPlainClick, pressHandlers, scrollToTop } from "./launch";
import { useShelfLow } from "./low";

/** fields that bring up the on-screen keyboard */
const KBD_FIELDS =
  'input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="reset"], [type="color"], [type="file"]), textarea, [contenteditable="true"]';

/** an icon standing on the shelf, and its name on the front edge under it */
function Standing({ app, name }: { app: DeskApp; name: string }) {
  return (
    <>
      <span className="shelf-icon" data-dock-icon>
        <span className="shelf-shadow" aria-hidden />
        <span className="shelf-hop" data-dock-bounce>
          <DockModel app={app} />
        </span>
      </span>
      <span className="shelf-name">{name}</span>
    </>
  );
}

/** the same inside a link: it keeps hopping while its app is still on its way */
function Bound(p: { app: DeskApp; name: string }) {
  const { pending } = useLinkStatus();
  return (
    <span className="shelf-bound" data-going={pending || undefined}>
      <Standing {...p} />
    </span>
  );
}

/**
 * The Dock: an oak shelf along the foot of the screen, the same one on a
 * phone and on a desktop. The pixel icons stand on it, their names are on
 * its front edge, and the open app's name is on a card in a brass holder.
 *
 * Where the picture needs its foot (an app that asked with `useLowShelf`,
 * or any app on a phone held sideways) the shelf goes down to its top
 * edge. It comes back under the pointer, with keyboard focus, or from the
 * brass tab standing on it. dock.css decides at which sizes.
 */
export function Shelf() {
  const { t, path } = useI18n();
  const names = t.dock.names;
  const router = useRouter();
  const pathname = usePathname();
  const active = appForPath(pathname);
  const here = nowhere(pathname) ? null : active.id;
  const term = useTerminal();
  const { blip } = useSound();
  const home = active.id === "home";
  const low = useShelfLow();
  const nav = useRef<HTMLElement>(null);

  // raised by its tab; put back by a tap elsewhere, Escape or a change of app
  const [raised, setRaised] = useState<string | null>(null);
  const up = raised === pathname;
  useEffect(() => {
    if (!up) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !nav.current?.contains(e.target as Node)) setRaised(null);
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", away);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", away);
    };
  }, [up]);

  // typing on a phone: the shelf leaves the room to the keyboard
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const is = (el: EventTarget | null) => el instanceof HTMLElement && el.matches(KBD_FIELDS);
    const on = (e: FocusEvent) => setTyping(is(e.target));
    let un = () => {};
    // (it comes back once the button that took the focus has been pressed, not under the finger)
    const off = () => {
      un();
      un = released(() => setTyping(is(document.activeElement)));
    };
    document.addEventListener("focusin", on);
    document.addEventListener("focusout", off);
    return () => {
      un();
      document.removeEventListener("focusin", on);
      document.removeEventListener("focusout", off);
    };
  }, []);

  // right-click: open it, open it apart, or go back to what was last open in it
  const c = t.shell.context;
  useContextMenu(nav, ({ target }) => {
    const item = target.closest<HTMLElement>("[data-dock-launch]");
    const id = item?.dataset.dockLaunch;
    if (id === "terminal") return { final: true, items: [{ label: term.open ? c.closeTerminal : c.terminal, onSelect: term.toggle }] };
    const app = APPS.find((a) => a.id === id);
    if (!item || !app) return null;
    const href = path(app.path);
    const items: MenuItem[] = [];
    if (app.id !== here) items.push({ label: c.open, onSelect: () => item.querySelector("a")?.click() });
    items.push({ label: c.newTab, onSelect: () => window.open(href, "_blank", "noopener,noreferrer") });
    const back = lastIn(trail.get(), app.id, window.location);
    if (back) items.push({ label: c.lastThere, onSelect: () => router.push(back.href, { transitionTypes: ["app-open"] }) });
    return { final: true, coversLink: true, items };
  });

  // one tab stop, arrows between the icons
  const [at, setAt] = useState<number | null>(null);
  const stop = at ?? Math.max(0, APPS.findIndex((a) => a.id === active.id));
  const onKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const els = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("a, button")).filter((el) => el.getClientRects().length);
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const n = els.length;
    const next =
      e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    setAt(next);
    els[next].focus();
  };

  const launch = (e: React.MouseEvent<HTMLElement>, id: AppId) => {
    if (!isPlainClick(e)) return;
    if (id === here) {
      // already here: back to the top of it
      e.preventDefault();
      blip("tap");
      return scrollToTop();
    }
    bounce(e.currentTarget.querySelector("[data-dock-bounce]"), 7);
    blip("launch", { variant: id });
  };

  return (
    <nav
      ref={nav}
      aria-label={t.dock.label}
      className="shelf"
      data-os-dock=""
      data-low={home ? undefined : low ? "foot" : "app"}
      data-up={up || undefined}
      data-typing={typing || undefined}
    >
      <ul className="shelf-list" onKeyDown={onKeyDown}>
        {APPS.map((app, i) => (
          <li key={app.id} className="shelf-item" data-dock-launch={app.id}>
            <Link
              // warmed on hover or press (and on idle by IdlePrefetch), not all at once on load
              prefetch={false}
              onPointerEnter={() => router.prefetch(path(app.path))}
              href={path(app.path)}
              scroll={false}
              transitionTypes={["app-open"]}
              className="shelf-link"
              aria-current={app.id === here ? "page" : undefined}
              aria-keyshortcuts={app.key}
              tabIndex={i === stop ? 0 : -1}
              onFocus={() => setAt(i)}
              onClick={(e) => launch(e, app.id)}
              {...pressHandlers}
            >
              <Bound app={app.id as DeskApp} name={names[app.id as keyof typeof names]} />
            </Link>
          </li>
        ))}
        {/* on a phone the Terminal is in the emOS leaflet */}
        <li className="shelf-item shelf-item--terminal" data-dock-launch="terminal">
          <button
            type="button"
            className="shelf-link"
            aria-pressed={term.open}
            aria-keyshortcuts="`"
            tabIndex={stop === APPS.length ? 0 : -1}
            onFocus={() => setAt(APPS.length)}
            onClick={(e) => {
              if (!term.open) bounce(e.currentTarget.querySelector("[data-dock-bounce]"), 7);
              term.toggle();
            }}
            {...pressHandlers}
          >
            <Standing app="terminal" name={names.terminal} />
          </button>
        </li>
      </ul>
      {!home && (
        <button
          type="button"
          className="shelf-pull"
          aria-label={t.dock.raise}
          aria-expanded={up}
          onClick={() => {
            blip("tap");
            setRaised(up ? null : pathname);
          }}
        >
          <span aria-hidden />
        </button>
      )}
    </nav>
  );
}
