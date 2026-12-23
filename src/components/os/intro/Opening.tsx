"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { stripLocale } from "@/i18n/config";
import { useSound } from "@/lib/sound";
import { InlineScript } from "@/components/InlineScript";
import { loaded, status } from "@/components/room/stage";
import { useClassic } from "@/components/apps/home/deskMode";
import { rememberArrival } from "../intro-script";
import { playStartupChord } from "./chime";
import { openingScript, PAGE_PART, SHARP, type Said } from "./opening-script";

/** nothing new for this long, in ms: the photo of the room will do, and the room comes when it comes */
const QUIET = 12000;
/** a wait that lasts gets the bar and the Dock, to go somewhere else in the meantime */
const LONG = 6000;
const SCRIPT = openingScript(process.env.ROOM_FILES ?? "/room/");

/**
 * Coming in, for as long as the room takes to arrive. The picture is drawn
 * elsewhere (opening-script.ts, already running when this hydrates); this
 * tells it what has arrived, and opens the site when it is over: at the
 * end, on a key or a tap, or when the line has gone quiet.
 */
export function Opening({ onDone }: { onDone: () => void }) {
  const { t, lang } = useI18n();
  const { muted } = useSound();
  const classic = useClassic();
  const home = stripLocale(usePathname()) === "/";
  const root = useRef<HTMLDivElement>(null);
  const [leaving, leave] = useState(false);
  const latest = useRef({ onDone, muted });
  const finish = useRef<(gesture: boolean) => void>(() => {});
  useEffect(() => {
    latest.current = { onDone, muted };
  }, [onDone, muted]);

  useEffect(() => {
    const html = document.documentElement;
    const el = root.current;
    const show = window.emShow;
    window.dispatchEvent(new Event("em:gate-ready"));
    if (!el || !show || html.dataset.intro === "done") {
      delete html.dataset.introUp;
      show?.tell({ stop: true });
      queueMicrotask(() => latest.current.onDone());
      return;
    }

    const others = Array.from(el.parentElement?.children ?? []).filter((n) => n !== el && !n.hasAttribute("inert"));
    others.forEach((n) => n.setAttribute("inert", ""));
    html.dataset.introUp = "first";
    const free = () => {
      delete html.dataset.introUp;
      delete html.dataset.introBar;
      others.forEach((n) => n.removeAttribute("inert"));
    };
    const off: (() => void)[] = [];
    let open = false;
    let gone = 0;
    /** the site is there: what stands in front of the room comes in */
    const enter = (gesture: boolean) => {
      if (open) return;
      open = true;
      const out = html.dataset.introBar != null;
      free();
      rememberArrival();
      window.dispatchEvent(new CustomEvent("em:intro-done", { detail: { delay: gesture ? 60 : 350, out } }));
      if (!latest.current.muted) playStartupChord({ onlyIfAllowed: !gesture });
    };
    const close = () => {
      html.dataset.intro = "done";
      show.tell({ stop: true });
      latest.current.onDone();
    };
    finish.current = (gesture) => {
      if (gone) return;
      enter(gesture);
      leave(true);
      gone = window.setTimeout(close, 300);
    };

    show.hear = (m: Said) => {
      if (m === "landing") enter(false);
      if (m === "done" && !gone) {
        enter(false);
        close();
      }
      if (m === "lost") finish.current(false);
    };
    if (show.said) show.hear(show.said);

    let quiet = 0;
    const ready = () => {
      window.clearTimeout(quiet);
      show.tell({ photo: true, ready: true });
    };
    const heard = () => {
      show.tell({ load: PAGE_PART + loaded.get() * (1 - PAGE_PART) });
      window.clearTimeout(quiet);
      quiet = window.setTimeout(ready, QUIET);
    };
    heard();
    off.push(loaded.subscribe(heard));
    const arrived = () => status.get() !== "wait" && ready();
    arrived();
    off.push(status.subscribe(arrived));

    const long = window.setTimeout(() => {
      if (open) return;
      html.dataset.introBar = "";
      others.filter((n) => n.querySelector("[data-os-dock]") || n.matches("[data-os-dock], .beam, .shelf")).forEach((n) => n.removeAttribute("inert"));
    }, LONG);

    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      // with the Dock there, the keyboard has somewhere to go
      if (html.dataset.introBar != null && e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      finish.current(true);
    };
    const tap = (e: Event) => {
      if (!el.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
      finish.current(true);
    };
    const resized = () => show.tell({ w: window.innerWidth, h: window.innerHeight, ratio: Math.min(window.devicePixelRatio || 1, SHARP) });
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", tap, true);
    window.addEventListener("resize", resized);
    return () => {
      window.clearTimeout(quiet);
      window.clearTimeout(long);
      window.clearTimeout(gone);
      off.forEach((f) => f());
      free();
      show.hear = undefined;
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", tap, true);
      window.removeEventListener("resize", resized);
    };
  }, []);

  // gone to another app through the Dock, or to the classic desktop: nothing left to open onto
  useEffect(() => {
    if (!home || classic) finish.current(true);
  }, [home, classic]);

  return (
    <div ref={root} className="em-intro opening" data-leaving={leaving || undefined} role="status" suppressHydrationWarning>
      <span className="sr-only">
        {lang === "fr" ? "Chargement de la pièce." : "Loading the room."} {t.system.intro.skip}
      </span>
      <canvas suppressHydrationWarning />
      <InlineScript html={SCRIPT} />
    </div>
  );
}
