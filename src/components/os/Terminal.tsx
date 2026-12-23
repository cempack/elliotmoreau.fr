"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { appForPath } from "./apps";

/**
 * The Terminal is a place like the others (`/terminal`,
 * apps/terminal/TerminalApp.tsx): the room, written in its own code. Search,
 * the Dock and the ` key lead there, and closing it goes back to where the
 * visitor was.
 */
type TerminalCtx = { open: boolean; setOpen: (v: boolean) => void; toggle: () => void };
const Ctx = createContext<TerminalCtx>({ open: false, setOpen: () => {}, toggle: () => {} });
export const useTerminal = () => useContext(Ctx);

const isEditable = (el: Element | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export function TerminalProvider({ children }: { children: React.ReactNode }) {
  const { path } = useI18n();
  const { blip } = useSound();
  const router = useRouter();
  const pathname = usePathname();
  const open = appForPath(pathname).id === "terminal";
  const from = useRef<string | null>(null);
  useEffect(() => {
    if (!open) from.current = null;
  }, [open]);

  const setOpen = useCallback(
    (v: boolean) => {
      if (v === open) return;
      blip(v ? "launch" : "close", { variant: "terminal" });
      if (v) {
        const here = `${location.pathname}${location.search}`;
        router.push(path("/terminal"), { scroll: false, transitionTypes: ["app-open"] });
        // (after the effect above has run for the page being left)
        queueMicrotask(() => (from.current = here));
      } else router.push(from.current ?? path("/"), { scroll: false, transitionTypes: ["app-close"] });
    },
    [blip, open, path, router]
  );
  const toggle = useCallback(() => setOpen(!open), [open, setOpen]);

  // ` (the key under Esc, whatever the layout) opens and closes it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Backquote" && e.key !== "`") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (!open && isEditable(e.target as Element | null)) return;
      if (document.querySelector("dialog[open], .em-intro")) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, toggle]);

  return <Ctx.Provider value={useMemo(() => ({ open, setOpen, toggle }), [open, setOpen, toggle])}>{children}</Ctx.Provider>;
}
