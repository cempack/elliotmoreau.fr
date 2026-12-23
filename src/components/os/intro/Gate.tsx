"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { room } from "@/components/room/stage";
import { rememberArrival } from "../intro-script";
import { playStartupChord } from "./chime";
import { Unroll } from "./Unroll";

/** no longer than this for the room to arrive, in ms: its photo is there */
const LONGEST = 9000;

/**
 * Coming in: the painted floor seen from above, and Poupie unrolling the
 * rug on it as the room loads. Once it lies flat it is the real rug, in the
 * same place, and you come down into the room around it.
 */
export default function Gate({ onDone }: { onDone: () => void }) {
  const { t, lang } = useI18n();
  const { muted } = useSound();
  const root = useRef<HTMLDivElement>(null);
  const [leaving, leave] = useState(false);
  const closing = useRef(false);
  const timer = useRef(0);
  const release = useRef(() => {});
  const latest = useRef({ onDone, muted });
  useEffect(() => {
    latest.current = { onDone, muted };
  }, [onDone, muted]);

  const finish = useCallback((gesture = false) => {
    const el = root.current;
    if (closing.current || !el) return;
    closing.current = true;
    // skipped before the rug lies flat: straight to the room, there's nothing to match
    const rug = el.querySelector<HTMLElement>(".unroll");
    if (!gesture && rug) room.get()?.arrive(rug.offsetWidth / window.innerWidth);
    leave(true);
    release.current();
    rememberArrival();
    window.dispatchEvent(new CustomEvent("em:intro-done", { detail: { delay: gesture ? 60 : 900 } }));
    if (!latest.current.muted) playStartupChord({ onlyIfAllowed: !gesture });
    timer.current = window.setTimeout(() => {
      document.documentElement.dataset.intro = "done";
      latest.current.onDone();
    }, 260);
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    const el = root.current;
    window.dispatchEvent(new Event("em:gate-ready"));
    if (!el || html.dataset.intro === "done" || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      delete html.dataset.introUp;
      queueMicrotask(() => latest.current.onDone());
      return;
    }
    const siblings = Array.from(el.parentElement?.children ?? []).filter((n) => n !== el && !n.hasAttribute("inert"));
    siblings.forEach((n) => n.setAttribute("inert", ""));
    html.dataset.introUp = "first";
    release.current = () => {
      delete html.dataset.introUp;
      siblings.forEach((n) => n.removeAttribute("inert"));
    };
    const skip = (event: Event) => {
      if (closing.current || (event instanceof KeyboardEvent && (event.repeat || event.ctrlKey || event.metaKey || event.altKey))) return;
      event.preventDefault();
      event.stopPropagation();
      finish(true);
    };
    window.addEventListener("keydown", skip, true);
    window.addEventListener("pointerdown", skip, true);
    return () => {
      clearTimeout(timer.current);
      release.current();
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener("pointerdown", skip, true);
    };
  }, [finish]);

  return (
    <div ref={root} className="em-intro arrival" data-leaving={leaving || undefined} role="status">
      <span className="sr-only">
        {lang === "fr" ? "Chargement de la pièce." : "Loading the room."} {t.system.intro.skip}
      </span>
      <Unroll onOpen={finish} slowest={LONGEST} />
    </div>
  );
}
