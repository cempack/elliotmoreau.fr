"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { useSound } from "@/lib/sound";
import { clockIn } from "@/lib/tz";
import { useSiteData } from "../os/SiteData";
import { SKY_PHASES, useSky } from "../os/sky";
import { appDef, type AppId } from "../os/apps";
import { useWeather } from "../os/weather";
import type { Spot } from "./room";
import type { Ball } from "./ball";
import { hold, useRoom } from "./stage";
import seats from "./seats.json";
import "./room-home.css";

/**
 * `/`: the room itself. Its objects are real links and buttons laid over
 * the picture and moved with it, so they work with a mouse, a finger, a
 * keyboard or a screen reader, and open in a new tab like any link.
 * Hovering one warms its light and says its name.
 */
type Door = { spot: Extract<Spot, "work" | "blog" | "contact" | "now" | "atlas">; app: AppId };
const DOORS: Door[] = [
  { spot: "work", app: "work" },
  { spot: "blog", app: "writing" },
  { spot: "contact", app: "contact" },
  { spot: "now", app: "now" },
  { spot: "atlas", app: "atlas" },
];

/** a phone's four views of the room (room.ts, STOPS), and the one it opens on */
const LAST = 3;
const FIRST = 2;

/** which of the four each thing is in */
const SIDE: Partial<Record<string, number>> = { blog: 0, now: 0, window: 1, lantern: 1, work: 2, contact: 2, board: 2, ball: 2, poupie: 2, atlas: 3 };
const narrow = () => window.innerWidth / window.innerHeight < 1.15;

/** where it stands on the photo, until the live room says so itself */
function seat(spot: keyof typeof seats.wide) {
  const names = ["x", "y", "w", "h"];
  const style = Object.fromEntries([
    ...seats.wide[spot].map((v, i) => [`--${names[i]}`, v]),
    ...seats.tall[spot].map((v, i) => [`--t${names[i]}`, v]),
  ]) as React.CSSProperties;
  // (an upright photo doesn't show everything)
  return { style, "data-beside": seats.tall[spot][2] ? undefined : "" };
}

export function RoomHome() {
  const { t, path } = useI18n();
  const r = useRoom();
  const w = t.home.room;
  const data = useSiteData();
  const { track, playing } = useSpotifyStatus(data.spotify);
  const { blip } = useSound();
  const router = useRouter();
  const { mode, phase, live, setMode } = useSky();
  const root = useRef<HTMLElement>(null);
  const [over, setOver] = useState<Spot | null>(null);

  const lines = useMemo(() => {
    const l = w.lines;
    const n = data.posts.length;
    return {
      work: l.repos.replace("{n}", String(data.repos.length)),
      blog: n > 1 ? l.posts.replace("{n}", String(n)) : n ? l.post : l.noPosts,
      contact: l.mail,
      now: track ? (playing ? l.playing : l.played).replace("{title}", track.title) : l.quiet,
      atlas: l.places,
    };
  }, [w, data, track, playing]);

  // what the board over the desk can say, besides the name
  const { weather, kind } = useWeather();
  const temp = weather?.temp ?? null;
  const { title, artist } = track ?? {};
  useEffect(() => {
    if (!r) return;
    r.board.tell({
      time: () => clockIn("Europe/Paris"),
      city: "Toulouse",
      sky: kind,
      temp,
      song: playing && title && artist ? { title, artist } : null,
    });
    return () => r.board.tell(null);
  }, [r, kind, temp, playing, title, artist]);
  /** where on the board a pointer is */
  const facing = (e: React.PointerEvent | React.MouseEvent) => r?.board.under(r.camera, (e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2) ?? null;

  // Poupie's ball
  const ball = useRef<Ball | null>(null);
  useEffect(() => {
    if (!r) return;
    let dead = false;
    void hold(import("./ball").then(({ Ball }) => !dead && (ball.current = r.fix("ball", (h) => new Ball(h, r)))));
    return () => {
      dead = true;
      ball.current = null;
    };
  }, [r]);
  const thrown = useRef<{ x: number; y: number; far: number; at: number } | null>(null);
  const aim = (e: React.PointerEvent) => [(e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2] as const;

  // the links follow what they cover
  useEffect(() => {
    if (!r || !root.current) return;
    const spots = Array.from(root.current.querySelectorAll<HTMLElement>("[data-spot]"), (el) => [el.dataset.spot as Spot, el] as const);
    const place = () => {
      for (const [s, el] of spots) {
        const own = (s as string) === "ball" ? ball.current?.box : s;
        const b = own && r.rect(own);
        // out of a phone's view it can still be reached with the keyboard, which then looks that way (`bring`)
        const beside = !b && !!own && r.at === "home" && narrow();
        el.style.visibility = (b && r.at === "home") || beside ? "visible" : "hidden";
        el.style.pointerEvents = beside ? "none" : "";
        if (beside) {
          el.style.transform = `translate(${s in SIDE && SIDE[s]! < r.pan ? 0 : window.innerWidth - 1}px, ${window.innerHeight >> 1}px)`;
          el.style.width = el.style.height = "1px";
        }
        if (!b || r.at !== "home") continue;
        el.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px)`;
        el.style.width = `${b.w.toFixed(1)}px`;
        el.style.height = `${b.h.toFixed(1)}px`;
      }
    };
    return r.onFrame(place);
  }, [r]);

  useEffect(() => {
    r?.hover(over);
    return () => r?.hover(null);
  }, [r, over]);

  // nothing says "press me": each thing lights up in turn, and Poupie looks at it
  const busy = over !== null;
  useEffect(() => {
    if (!r || busy) return;
    const timers: number[] = [];
    const show = (s: Spot, at: number, lasts: number) => {
      timers.push(window.setTimeout(() => r.hover(s), at), window.setTimeout(() => r.hover(null), at + lasts));
    };
    DOORS.forEach((d, i) => show(d.spot, 1600 + i * 620, 540));
    let n = 0;
    const again = window.setInterval(() => !document.hidden && show(DOORS[n++ % DOORS.length].spot, 0, 1100), 9000);
    return () => {
      window.clearInterval(again);
      timers.forEach((t) => window.clearTimeout(t));
      r.hover(null);
    };
  }, [r, busy]);

  // held upright, a phone sees a quarter of the room at a time
  const [stop, setStop] = useState(FIRST);
  const look = useCallback(
    (n: number) => {
      const to = Math.max(0, Math.min(LAST, n));
      setStop(to);
      if (!r) return;
      r.swing(to);
    },
    [r]
  );
  // it glances aside once, to show there is more
  useEffect(() => {
    if (!r || !narrow() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = window.setTimeout(() => r.pan === FIRST && r.swing(FIRST - 0.34), 1500);
    const b = window.setTimeout(() => Math.abs(r.pan - FIRST + 0.34) < 0.01 && r.swing(FIRST), 2150);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [r]);

  // a swipe looks along the room
  useEffect(() => {
    const el = root.current;
    if (!el || !r) return;
    let from: { x: number; pan: number; id: number; at: number } | null = null;
    let moved = false;
    const down = (e: PointerEvent) => {
      moved = false;
      // (the ball goes along with the finger, not the room)
      if ((e.target as Element).closest?.("[data-spot='ball']")) return;
      if (narrow() && e.isPrimary) from = { x: e.clientX, pan: r.pan, id: e.pointerId, at: performance.now() };
    };
    const move = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const d = e.clientX - from.x;
      if (Math.abs(d) > 8) moved = true;
      // past the last view it gives a little, then comes back
      const to = from.pan - d / (window.innerWidth * 0.82);
      r.swing(to < 0 ? to * 0.25 : to > LAST ? LAST + (to - LAST) * 0.25 : to);
    };
    const up = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const d = e.clientX - from.x;
      const flick = Math.abs(d) > 24 && performance.now() - from.at < 320 ? -Math.sign(d) : 0;
      look(flick ? Math.round(from.pan) + flick : Math.round(r.pan));
      from = null;
    };
    const click = (e: MouseEvent) => {
      if (!moved) return;
      e.preventDefault();
      e.stopPropagation();
      moved = false;
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
    };
  }, [r, look]);

  /** brings what the keyboard is on into view on a narrow screen */
  const bring = (e: React.FocusEvent<HTMLElement>) => {
    const at = SIDE[e.currentTarget.dataset.spot ?? ""];
    if (r && at != null && narrow() && e.currentTarget.matches(":focus-visible")) look(at);
  };
  const point = (s: Spot) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setOver(s),
    onPointerLeave: () => setOver((v) => (v === s ? null : v)),
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      if (!e.currentTarget.matches(":focus-visible")) return;
      setOver(s);
      bring(e);
    },
    onBlur: () => setOver((v) => (v === s ? null : v)),
  });

  return (
    <section ref={root} className="app-home-scene room-home" aria-label={w.label} data-live={r ? "" : undefined}>
      <h1 className="sr-only">{t.home.name}</h1>
      <div className="room-stops" role="group" aria-label={w.look}>
        {w.stops.map((name, i) => (
          <button key={name} type="button" aria-label={name} aria-current={stop === i ? "true" : undefined} onClick={() => look(i)} />
        ))}
      </div>
      <nav aria-label={w.hint}>
        {DOORS.map(({ spot, app }) => {
          const name = t.shell.apps[appDef(app).label];
          return (
            <Link
              key={spot}
              href={path(appDef(app).path)}
              transitionTypes={["app-open"]}
              className="room-spot room-door"
              data-spot={spot}
              {...seat(spot)}
              data-over={over === spot ? "" : undefined}
              aria-label={w.open.replace("{app}", name).replace("{thing}", w.things[spot]).replace("{line}", lines[spot])}
              onPointerDown={() => router.prefetch(path(appDef(app).path))}
              onClick={() => blip("open")}
              {...point(spot)}
            >
              <b className="room-name" aria-hidden>
                {name}
              </b>
            </Link>
          );
        })}
      </nav>
      <button
        type="button"
        className="room-spot room-switch"
        data-spot="lantern"
        {...seat("lantern")}
        aria-label={w.lamp}
        onFocus={bring}
        onClick={(e) => {
          if (!r) return;
          e.currentTarget.setAttribute("aria-pressed", String(r.toggle("lantern")));
          blip("toggle");
        }}
      />
      <button
        type="button"
        className="room-spot room-switch"
        data-spot="board"
        {...seat("board")}
        aria-label={w.board}
        onFocus={bring}
        onPointerMove={(e) => {
          const at = e.pointerType === "mouse" ? facing(e) : null;
          if (at) r?.board.brush(...at);
        }}
        onClick={(e) => {
          // (a key has no place on it)
          const at = e.detail ? facing(e) : null;
          if (r?.board.press(...(at ?? []))) blip("clatter", { x: e.detail ? e.clientX : undefined });
        }}
      />
      <button
        type="button"
        className="room-spot room-switch"
        data-spot="window"
        {...seat("window")}
        aria-label={w.window}
        onFocus={bring}
        onClick={() => {
          // on through the day from the light there is now, then back to the real hour
          const from = SKY_PHASES.indexOf(phase);
          const next = SKY_PHASES[(from + 1) % 4];
          setMode(mode !== "auto" && next === live ? "auto" : next);
          blip("toggle");
        }}
      />
      <button
        type="button"
        className="room-spot room-switch room-ball"
        data-spot="ball"
        aria-label={w.ball}
        onFocus={bring}
        onPointerDown={(e) => {
          if (e.button || !ball.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          thrown.current = { x: e.clientX, y: e.clientY, far: 0, at: performance.now() };
          ball.current.take(...aim(e));
        }}
        onPointerMove={(e) => {
          const from = thrown.current;
          if (!from) return;
          from.far = Math.max(from.far, Math.hypot(e.clientX - from.x, e.clientY - from.y));
          ball.current?.drag(...aim(e));
        }}
        onPointerUp={() => {
          const from = thrown.current;
          thrown.current = null;
          if (from) ball.current?.drop(from.far < 9 && performance.now() - from.at < 500);
        }}
        onPointerCancel={() => {
          thrown.current = null;
          ball.current?.drop(false);
        }}
        // (a key: no pointer took it first)
        onClick={(e) => e.detail === 0 && ball.current?.toss()}
      />
      <button type="button" className="room-spot room-switch" data-spot="poupie" {...seat("poupie")} aria-label={w.dog} onFocus={bring} onClick={() => r?.pet()} onPointerEnter={() => r?.pet()} />
    </section>
  );
}
