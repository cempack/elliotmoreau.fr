"use client";

import "./tv.css";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { Out } from "@/components/Out";
import { useSound } from "@/lib/sound";
import { cover, inSight, seat, stop, toggle } from "./player";
import { tvSeat, type TvSeat } from "./tvSeat";
import { useListening, useOffline } from "./useListening";

const SIDE = "em-tv-side";

/**
 * The little television. Its screen is YouTube's own player, whole and with
 * nothing in front of it; the case goes around it. In Now it stands by the
 * hi-fi: the case is the 3D room's and the picture is laid in its hole. Leave
 * Now while it plays and it comes along, in a corner, because a player has to
 * stay in sight.
 *
 * The frame's place is always in the page: moving a frame in the document
 * would start the song again, so only its position changes.
 */
export function Television() {
  const { t, path } = useI18n();
  const l = t.shell.listen;
  const { blip } = useSound();
  const { song, state, hint, by } = useListening();
  const on = !!song;
  const offline = useOffline();
  const place = useSyncExternalStore(tvSeat.subscribe, tvSeat.get, () => null);
  const root = useRef<HTMLElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(false);

  // where it stands: a page's place for it, or the corner; on its way it stays where it was
  const [stood, setStood] = useState<TvSeat | "corner" | null>(null);
  const [was, setWas] = useState(place);
  const [wasOn, setWasOn] = useState(on);
  if (place !== was || on !== wasOn) {
    setWas(place);
    setWasOn(on);
    if (!on) setStood(null);
    else if (place === null) setStood("corner");
    else if (place !== "wait") setStood(place);
  }
  const corner = stood === "corner";
  const inPlace = stood && stood !== "corner" ? stood : null;

  // from one place to the other it slides, picture and all
  const before = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const from = before.current;
    const to = el.getBoundingClientRect();
    before.current = to.width ? to : null;
    if (!from || !to.width || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (Math.abs(from.x - to.x) + Math.abs(from.y - to.y) < 4) return;
    const run = el.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width})` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
    return () => run.cancel();
  }, [stood, left]);

  const visible = on && !!stood;
  useEffect(() => {
    inSight(visible);
    return () => inSight(false);
  }, [visible]);

  // a menu or a dialog over the picture: the music waits until it's gone
  useEffect(() => {
    if (!visible) return;
    const look = () => {
      const b = screen.current?.getBoundingClientRect();
      if (!b?.width) return;
      const over = [0.12, 0.5, 0.88].some((u) =>
        [0.12, 0.5, 0.88].some((v) => {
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
  }, [visible]);

  // the case can be carried to the other side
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
    before.current = el.getBoundingClientRect();
    el.style.translate = "";
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 24) return;
    const to = before.current.x + before.current.width / 2 < window.innerWidth / 2;
    if (to === left) {
      // back where it was
      const now = el.getBoundingClientRect();
      el.animate([{ translate: `${before.current.x - now.x}px ${before.current.y - now.y}px` }, { translate: "none" }], { duration: 260, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
      before.current = now;
      return;
    }
    setLeft(to);
    try {
      localStorage.setItem(SIDE, to ? "left" : "right");
    } catch {}
  };

  const quiet = hint === "missing" || state === "blocked";
  const line =
    hint === "tap" ? l.tap
    : hint === "slow" ? l.slow
    : hint === "stall" ? l.stall
    : hint === "elliot" ? l.elliot
    : hint === "gone" ? l.gone
    : hint === "soon" ? l.soon
    : by === "clip" ? l.clip
    : l.source;
  const box = inPlace && {
    left: inPlace.shell.x,
    top: inPlace.shell.y,
    width: inPlace.shell.w,
    height: inPlace.shell.h,
    "--px": `${inPlace.hole.x - inPlace.shell.x}px`,
    "--py": `${inPlace.hole.y - inPlace.shell.y}px`,
    "--pw": `${inPlace.hole.w}px`,
    "--ph": `${inPlace.hole.h}px`,
  };

  return (
    <section
      ref={root}
      className="tv"
      aria-label={l.player}
      hidden={!visible}
      data-corner={corner || undefined}
      data-real={inPlace?.real || undefined}
      data-left={left || undefined}
      data-by={by ?? undefined}
      style={(box || undefined) as React.CSSProperties | undefined}
      onPointerDown={(e) => {
        if (!corner || e.button || (e.target as Element).closest("button, a, .tv-screen")) return;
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
      <div className="tv-case" aria-hidden />
      <div ref={screen} className="tv-screen">
        <div className="tv-card" data-out={quiet || undefined}>
          {quiet ? (
            <div className="tv-out" role="status">
              <p>{state === "blocked" ? (offline ? l.offline : l.blocked) : l.missing}</p>
              <a className="k-key" href={song?.url} target="_blank" rel="noopener noreferrer">
                {t.shell.player.openSpotify} <Out />
              </a>
            </div>
          ) : (
            <p>{by === "clip" ? l.clipOnly : l.looking}</p>
          )}
        </div>
        <div ref={seat} className="tv-seat" hidden={quiet} />
      </div>
      {corner && (
        <p className="tv-line" aria-hidden>
          {line}
        </p>
      )}
      <div className="tv-side">
        <button
          type="button"
          className="tv-knob"
          aria-label={l.off}
          title={l.off}
          onClick={() => {
            blip("toggle");
            stop();
          }}
        />
        {corner && (
          <>
            <button type="button" className="k-key" data-tone="dark" aria-label={state === "playing" ? l.pause : state === "blocked" ? l.retry : l.resume} disabled={hint === "missing"} onClick={toggle}>
              <svg viewBox="0 0 12 12" width="14" height="14" shapeRendering="crispEdges" fill="currentColor" aria-hidden>
                {state === "playing" ? <path d="M2 1h3v10H2zM7 1h3v10H7z" /> : <path d="M2 0h2v1h2v1h2v1h2v2h1v2h-1v2H8v1H6v1H4v1H2z" />}
              </svg>
            </button>
            <Link className="k-key" href={path("/now")} aria-label={l.records} title={l.records} scroll={false} transitionTypes={["app-open"]}>
              <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                <circle cx="8" cy="8" r="6.6" />
                <circle cx="8" cy="8" r="2.2" />
              </svg>
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
