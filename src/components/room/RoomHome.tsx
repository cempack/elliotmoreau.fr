"use client";

import { Waiting } from "./Waiting";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { useSound } from "@/lib/sound";
import { useSiteData } from "../os/SiteData";
import { SKY_PHASES, useSky } from "../os/sky";
import { appDef, type AppId } from "../os/apps";
import type { Lamp, Spot } from "./room";
import { useRoom } from "./stage";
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
const SWITCHES: { spot: Extract<Spot, "lantern" | "neon">; lamp: Lamp; text: "lamp" | "neon" }[] = [
  { spot: "lantern", lamp: "lantern", text: "lamp" },
  { spot: "neon", lamp: "neon", text: "neon" },
];

/** a phone's four views of the room (room.ts, STOPS), and the one it opens on */
const LAST = 3;
const FIRST = 2;

/** where it stands on the photo, until the live room says so itself */
function seat(spot: keyof typeof seats.wide) {
  const names = ["x", "y", "w", "h"];
  return Object.fromEntries([
    ...seats.wide[spot].map((v, i) => [`--${names[i]}`, v]),
    ...seats.tall[spot].map((v, i) => [`--t${names[i]}`, v]),
  ]) as React.CSSProperties;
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

  // the links follow what they cover
  useEffect(() => {
    if (!r || !root.current) return;
    const spots = Array.from(root.current.querySelectorAll<HTMLElement>("[data-spot]"), (el) => [el.dataset.spot as Spot, el] as const);
    const place = () => {
      for (const [s, el] of spots) {
        const b = r.rect(s);
        if (!b || r.at !== "home") {
          el.style.visibility = "hidden";
          continue;
        }
        el.style.visibility = "visible";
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
    if (!r || window.innerWidth / window.innerHeight >= 1.15 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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
    const narrow = () => window.innerWidth / window.innerHeight < 1.15;
    const down = (e: PointerEvent) => {
      moved = false;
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

  const point = (s: Spot) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setOver(s),
    onPointerLeave: () => setOver((v) => (v === s ? null : v)),
    onFocus: (e: React.FocusEvent) => {
      if (!e.currentTarget.matches(":focus-visible")) return;
      setOver(s);
      // bring it into view on a narrow screen
      if (r && window.innerWidth / window.innerHeight < 1.15) {
        const at = { work: 2, contact: 2, atlas: 3, blog: 0, now: 0 }[s as string];
        if (at != null) look(at);
      }
    },
    onBlur: () => setOver((v) => (v === s ? null : v)),
  });

  return (
    <section ref={root} className="app-home-scene room-home" aria-label={w.label} data-live={r ? "" : undefined}>
      <h1 className="sr-only">{t.home.name}</h1>
      <Waiting />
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
              style={seat(spot)}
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
      {SWITCHES.map(({ spot, lamp, text }) => (
        <button
          key={spot}
          type="button"
          className="room-spot room-switch"
          data-spot={spot}
          style={seat(spot)}
          aria-label={w[text]}
          onClick={(e) => {
            if (!r) return;
            e.currentTarget.setAttribute("aria-pressed", String(r.toggle(lamp)));
            blip("toggle");
          }}
        />
      ))}
      <button
        type="button"
        className="room-spot room-switch"
        data-spot="window"
        style={seat("window")}
        aria-label={w.window}
        onClick={() => {
          // on through the day from the light there is now, then back to the real hour
          const from = SKY_PHASES.indexOf(phase);
          const next = SKY_PHASES[(from + 1) % 4];
          setMode(mode !== "auto" && next === live ? "auto" : next);
          blip("toggle");
        }}
      />
      <button type="button" className="room-spot room-switch" data-spot="poupie" style={seat("poupie")} aria-label={w.dog} onClick={() => r?.pet()} onPointerEnter={() => r?.pet()} />
    </section>
  );
}
