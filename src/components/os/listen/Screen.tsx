"use client";

import "./screen.css";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { Out } from "@/components/Out";
import { useSound } from "@/lib/sound";
import { cover, inSight, seat, stop, toggle } from "./player";
import { screenSeat } from "./screenSeat";
import { useListening, useOffline } from "./useListening";

const SIDE = "em-tv-side";

/**
 * Home cinema: when a song starts, a white screen comes down on its cords in
 * front of the window and the song's own film plays on it. It is YouTube's
 * player, whole and with nothing in front of it. Leave Now while it plays and
 * the picture comes along in a corner, because a player has to stay in sight.
 *
 * The frame's place is always in the page, with its size: moving a frame in
 * the document would start the song again, and a player that gets ready ahead
 * of time (player.ts, prepare) needs somewhere to be.
 */
export function Screen() {
  const { t } = useI18n();
  const l = t.shell.listen;
  const { blip } = useSound();
  const { song, state, hint } = useListening();
  const on = !!song;
  const offline = useOffline();
  const place = useSyncExternalStore(screenSeat.subscribe, screenSeat.get, () => null);
  const corner = !place;
  const root = useRef<HTMLElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(false);

  // from one place to the other it slides, picture and all
  const before = useRef<{ box: DOMRect; corner: boolean } | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !on) return void (before.current = null);
    const was = before.current;
    const box = el.getBoundingClientRect();
    before.current = { box, corner };
    if (!was || was.corner === corner || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const run = el.animate([{ transform: `translate(${was.box.x - box.x}px, ${was.box.y - box.y}px) scale(${was.box.width / box.width})` }, { transform: "none" }], { duration: 460, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
    return () => run.cancel();
  }, [corner, on, place]);

  useEffect(() => {
    inSight(on);
    return () => inSight(false);
  }, [on]);

  // a menu or a dialog over the picture: the music waits until it's gone
  useEffect(() => {
    if (!on) return;
    const look = () => {
      const b = picture.current?.getBoundingClientRect();
      if (!b?.width) return;
      const at = [0.12, 0.5, 0.88];
      const over = at.some((u) =>
        at.some((v) => {
          const e = document.elementFromPoint(b.x + b.width * u, b.y + b.height * v);
          return !!e && !root.current?.contains(e);
        })
      );
      cover(over);
    };
    const id = window.setInterval(look, 600);
    return () => {
      window.clearInterval(id);
      cover(false);
    };
  }, [on]);

  // in the corner it can be carried to the other side
  useEffect(() => {
    try {
      if (localStorage.getItem(SIDE) === "left") queueMicrotask(() => setLeft(true));
    } catch {}
  }, []);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const drop = (e: React.PointerEvent) => {
    const d = drag.current;
    const el = root.current;
    drag.current = null;
    if (!d || !el) return;
    const from = el.getBoundingClientRect();
    el.style.translate = "";
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 24) return;
    const to = from.x + from.width / 2 < window.innerWidth / 2;
    setLeft(to);
    try {
      localStorage.setItem(SIDE, to ? "left" : "right");
    } catch {}
    requestAnimationFrame(() => {
      const now = el.getBoundingClientRect();
      el.animate([{ translate: `${from.x - now.x}px ${from.y - now.y}px` }, { translate: "none" }], { duration: 260, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
    });
  };

  const quiet = hint === "missing" || state === "blocked";
  return (
    <section
      ref={root}
      className="screen"
      aria-label={l.player}
      inert={!on}
      data-on={on || undefined}
      data-corner={corner || undefined}
      data-left={left || undefined}
      style={place ? { left: place.x, top: place.y, width: place.w, height: place.h } : undefined}
      onPointerDown={(e) => {
        if (!corner || e.button || (e.target as Element).closest("button, a")) return;
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (d?.id === e.pointerId) e.currentTarget.style.translate = `${e.clientX - d.x}px ${e.clientY - d.y}px`;
      }}
      onPointerUp={drop}
      onPointerCancel={drop}
    >
      <i className="screen-cloth" aria-hidden />
      <div ref={picture} className="screen-picture">
        <div ref={seat} className="screen-seat" hidden={quiet} />
        {quiet && (
          <div className="screen-out" role="status">
            <p>{state === "blocked" ? (offline ? l.offline : l.blocked) : l.missing}</p>
            <a href={song?.url} target="_blank" rel="noopener noreferrer">
              Spotify <Out />
            </a>
          </div>
        )}
      </div>
      <div className="screen-keys">
        {corner && !quiet && (
          <button type="button" aria-label={state === "playing" ? l.pause : l.resume} onClick={toggle}>
            <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden>
              {state === "playing" ? <path d="M3 2h3.4v12H3zM9.6 2H13v12H9.6z" /> : <path d="M4 1.6v12.8L14 8z" />}
            </svg>
          </button>
        )}
        <button
          type="button"
          aria-label={l.off}
          title={l.off}
          onClick={() => {
            blip("toggle");
            stop();
          }}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M3 3l10 10M13 3L3 13" />
          </svg>
        </button>
      </div>
    </section>
  );
}
