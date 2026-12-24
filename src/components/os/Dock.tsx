"use client";

import "./dock.css";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { appForPath } from "./apps";
import { Shelf } from "./dock/Shelf";
import { useAppShortcuts, visibleIcon } from "./dock/launch";
import { takeKeyboardClose } from "./window/dock";

/**
 * The Dock: the shelf along the foot of the screen (dock/Shelf.tsx), and
 * what goes with it: keys 1 to 6, its rise once the boot clears, and focus
 * coming back to an app's icon when its window is closed from the keyboard.
 *
 * `var(--dock-h)` is the room it takes at the foot of the viewport; pad
 * with it. Every icon carries `[data-dock-launch="<app id>"]`, so a window
 * can measure the icon it grows out of (window/dock.ts). A view that needs
 * the foot of a wide screen asks for it with `useLowShelf` (dock/low.ts).
 */
export function Dock() {
  const pathname = usePathname();
  const active = appForPath(pathname);
  useAppShortcuts(active.id);
  useRiseAfterIntro();
  useFocusAfterKeyboardClose(pathname);
  return <Shelf />;
}

/**
 * A window closed from the keyboard: once the Desktop is in, focus lands
 * on that app's Dock icon (as on macOS), not on <body>.
 */
function useFocusAfterKeyboardClose(pathname: string) {
  useEffect(() => {
    const app = takeKeyboardClose();
    if (!app) return;
    const raf = requestAnimationFrame(() => {
      const at = document.activeElement;
      if (at && at !== document.body) return;
      visibleIcon(app)?.querySelector<HTMLElement>("a, button")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [pathname]);
}

/**
 * When the boot clears into the Desktop, the dock rises into place. Only
 * if the intro actually covered the screen (first visit, or after a
 * Restart reload), never for returning visitors who skip it before paint.
 */
function useRiseAfterIntro() {
  useEffect(() => {
    // the boot overlay is server-rendered and hidden before paint for
    // returning visitors, so "visible at mount" means it really covers us
    const intro = document.querySelector(".em-intro");
    let covered = !!intro && intro.getClientRects().length > 0;
    const onDone = (e: Event) => {
      if (!covered) return;
      covered = false;
      // a long wait has brought it out already
      if ((e as CustomEvent<{ out?: boolean }>).detail?.out) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      for (const el of document.querySelectorAll<HTMLElement>("[data-os-dock]")) {
        if (!el.getClientRects().length) continue;
        el.animate([{ transform: "translateY(calc(100% + 24px))" }, { transform: "translateY(0)" }], {
          duration: 900,
          // the gate says when its cover lifts (intro/Opening.tsx); after the menu bar
          delay: ((e as CustomEvent<{ delay?: number }>).detail?.delay ?? 0) + 380,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "backwards",
        });
      }
    };
    window.addEventListener("em:intro-done", onDone);
    return () => window.removeEventListener("em:intro-done", onDone);
  }, []);
}
