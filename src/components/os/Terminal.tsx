"use client";

import { Suspense, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useClassic } from "../apps/home/deskMode";
import { Whereabouts, useWhere, visit, type Where } from "../apps/work/place";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { appForPath } from "./apps";
import { claimSurface, useSurfaceYield } from "./surface";

const Welcome = dynamic(() => import("./terminal/Session").then((m) => m.Welcome), { ssr: false });
const LangHello = dynamic(() => import("./terminal/Session").then((m) => m.LangHello), { ssr: false });
const TerminalView = dynamic(() => import("./terminal/View"), { ssr: false });

/**
 * The Terminal is a program of the old computer in Projects
 * (`/work?run=terminal`). Opened from the room (the shelf, Spotlight, the
 * ` key) it takes the visitor to that computer, and closing it brings them
 * back. Someone in the middle of something else, a letter or a post, keeps
 * their place: a small screen comes down over it instead (terminal/View).
 *
 * `useTerminal()` → { open, setOpen, toggle }. The session (what was printed
 * and typed) outlives both; `exit` starts it afresh.
 */
type TerminalCtx = { open: boolean; /** as the small screen over another app */ over: boolean; setOpen: (v: boolean) => void; toggle: () => void };
const Ctx = createContext<TerminalCtx>({ open: false, over: false, setOpen: () => {}, toggle: () => {} });
export const useTerminal = () => useContext(Ctx);

export type Entry = {
  id: number;
  cwd: string;
  /** what was typed (null for system lines like the welcome) */
  input: string | null;
  node: React.ReactNode;
  interrupted?: boolean;
};

type SessionCtx = {
  entries: Entry[];
  history: string[];
  append: (e: Omit<Entry, "id">) => void;
  clear: () => void;
  /** `exit`: log out, close; the next open starts a fresh session */
  reset: () => void;
  remember: (cmd: string) => void;
  /** reopen with a hello after `lang` reloads emOS in the other language */
  resumeAfterLangSwitch: () => void;
};
const SessionContext = createContext<SessionCtx | null>(null);
export function useTerminalSession() {
  const v = useContext(SessionContext);
  if (!v) throw new Error("useTerminalSession outside TerminalProvider");
  return v;
}

const HISTORY_KEY = "em-term-history";
const LOGIN_KEY = "em-term-login";
const RESUME_KEY = "em-term-resume";

/** Previous login time (for "Last login: …"), then stamp this one. */
function stampLogin() {
  let last: string | null = null;
  try {
    last = localStorage.getItem(LOGIN_KEY);
    localStorage.setItem(LOGIN_KEY, new Date().toISOString());
  } catch {}
  return last;
}

function isEditable(el: Element | null) {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

export function TerminalProvider({ children }: { children: React.ReactNode }) {
  const { lang, path } = useI18n();
  const { blip } = useSound();
  const router = useRouter();
  const app = appForPath(usePathname()).id;
  const classic = useClassic();
  const where = useWhere();
  /** the small screen over another app */
  const [over, setOver] = useState(false);
  const running = app === "work" && where.run === "terminal" && !where.repo;
  const open = over || running;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const openRef = useRef(false);
  /** the visitor came to the computer for this alone: closing it takes them back */
  const fromHome = useRef(false);
  /** what else the computer showed last: closing the Terminal there goes back to it */
  const before = useRef<Partial<Where>>({});
  const opener = useRef<HTMLElement | null>(null);
  const started = useRef(false);
  const nextId = useRef(0);

  const append = useCallback((e: Omit<Entry, "id">) => {
    const id = ++nextId.current;
    setEntries((es) => [...es.slice(-199), { ...e, id }]);
  }, []);

  const begin = useCallback(() => {
    if (started.current) return;
    started.current = true;
    const id = ++nextId.current;
    const last = stampLogin();
    setEntries([{ id, cwd: "~", input: null, node: <Welcome last={last} /> }]);
  }, []);

  useEffect(() => {
    openRef.current = open;
    if (open) queueMicrotask(begin);
  }, [open, begin]);
  useEffect(() => {
    if (app !== "work") before.current = {};
    else if (!running && location.pathname.endsWith("/work")) {
      // (on the way in from the room the page is there a moment before its address is)
      if (new URLSearchParams(location.search).get("run") === "terminal") return;
      fromHome.current = false;
      before.current = where;
    }
  }, [app, running, where]);

  const setOpen = useCallback(
    (v: boolean) => {
      if (v === openRef.current) return;
      blip(v ? "open" : "close");
      if (!v && !over) {
        const back = fromHome.current;
        fromHome.current = false;
        if (back) router.push(path("/"), { scroll: false });
        else visit(before.current);
        return;
      }
      if (v && app === "work") return visit({ run: "terminal" });
      if (v && app === "home" && !classic) {
        fromHome.current = true;
        router.push(`${path("/work")}?run=terminal`, { scroll: false, transitionTypes: ["app-open"] });
        return;
      }
      if (v) {
        const a = document.activeElement;
        opener.current = a instanceof HTMLElement && a !== document.body ? a : null;
        claimSurface("terminal");
      } else {
        // hand focus back to whatever opened us, if focus is still ours
        const back = opener.current;
        opener.current = null;
        const here = document.activeElement;
        const ours = !here || here === document.body || !!here.closest(".os-term");
        if (back?.isConnected && ours) requestAnimationFrame(() => back.focus({ preventScroll: true }));
      }
      setOver(v);
    },
    [app, blip, classic, over, path, router]
  );

  const toggle = useCallback(() => setOpen(!openRef.current), [setOpen]);

  // the small screen never shares the window with a menu
  useSurfaceYield("terminal", (id) => {
    if (over && id === "menu") setOpen(false);
  });

  const clear = useCallback(() => setEntries([]), []);
  const reset = useCallback(() => {
    started.current = false;
    setEntries([]);
    setOpen(false);
  }, [setOpen]);
  const remember = useCallback((cmd: string) => {
    setHistory((h) => (h[h.length - 1] === cmd ? h : [...h.slice(-99), cmd]));
  }, []);
  const resumeAfterLangSwitch = useCallback(() => {
    try {
      sessionStorage.setItem(RESUME_KEY, String(Date.now()));
    } catch {}
  }, []);

  // history survives reloads for the tab's lifetime
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(HISTORY_KEY) ?? "[]");
        if (Array.isArray(saved) && saved.length) setHistory((h) => (h.length ? h : saved.slice(-100)));
      } catch {}
    }, 0);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => {
    if (!history.length) return;
    try {
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {}
  }, [history]);

  // back from a `lang` switch: reopen where we were, in the new language
  // (the flag is consumed inside the timeout, so a dev double-run of this
  // effect, which clears the first timeout, can't lose it)
  useEffect(() => {
    let at = 0;
    try {
      at = Number(sessionStorage.getItem(RESUME_KEY) ?? 0);
    } catch {}
    if (!at) return;
    const id = window.setTimeout(() => {
      try {
        sessionStorage.removeItem(RESUME_KEY);
      } catch {}
      if (Date.now() - at > 30_000) return;
      setOpen(true);
      append({ cwd: "~", input: null, node: <LangHello /> });
    }, 0);
    return () => window.clearTimeout(id);
  }, [lang, setOpen, append]);

  // ` (the key under Esc, whatever the layout) opens and closes it
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Backquote" && e.key !== "`") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const target = e.target as Element | null;
      const inTerm = !!target?.closest?.(".os-term");
      if (inTerm) {
        if ((target as HTMLInputElement).value) return; // typing a ` in a command
      } else if (isEditable(target)) return;
      if (document.querySelector("dialog[open], .em-intro")) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const value = useMemo(() => ({ open, over, setOpen, toggle }), [open, over, setOpen, toggle]);
  const session = useMemo(
    () => ({ entries, history, append, clear, reset, remember, resumeAfterLangSwitch }),
    [entries, history, append, clear, reset, remember, resumeAfterLangSwitch]
  );

  return (
    <Ctx.Provider value={value}>
      <SessionContext.Provider value={session}>
        <Suspense>
          <Whereabouts />
        </Suspense>
        {children}
      </SessionContext.Provider>
    </Ctx.Provider>
  );
}

export function Terminal() {
  const { over } = useTerminal();
  const [mounted, setMounted] = useState(false);
  if (over && !mounted) setMounted(true);
  return mounted ? <TerminalView /> : null;
}
