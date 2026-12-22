"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { useSound } from "@/lib/sound";
import { useSiteData } from "../os/SiteData";
import { appDef, type AppId } from "../os/apps";
import type { Lamp, Spot } from "./room";
import { useRoom } from "./stage";
import seats from "./seats.json";
import "./room-home.css";

/**
 * `/`: the room itself. Its objects are real links and buttons laid over
 * the picture and moved with it, so they work with a mouse, a finger, a
 * keyboard or a screen reader, and open in a new tab like any link.
 * Hovering one warms its light, swings its luggage tag and reads the tag.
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
  const root = useRef<HTMLElement>(null);
  const spots = useRef(new Map<Spot, HTMLElement>());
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
    if (!r) return;
    const place = () => {
      for (const [s, el] of spots.current) {
        const b = r.rect(s);
        if (!b || r.at !== "home") {
          el.style.visibility = "hidden";
          continue;
        }
        el.style.visibility = "";
        el.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px)`;
        el.style.width = `${b.w.toFixed(1)}px`;
        el.style.height = `${b.h.toFixed(1)}px`;
      }
    };
    r.after = place;
    place();
    return () => {
      if (r.after === place) r.after = null;
    };
  }, [r]);

  useEffect(() => {
    r?.hover(over);
    return () => r?.hover(null);
  }, [r, over]);

  // hello: the five tags swing one after the other
  useEffect(() => {
    if (!r) return;
    const timers = DOORS.map((d, i) => window.setTimeout(() => r.nudge(d.spot, 4), 1100 + i * 170));
    return () => timers.forEach((n) => window.clearTimeout(n));
  }, [r]);

  // held upright, a phone sees part of the room: a swipe looks along it
  useEffect(() => {
    const el = root.current;
    if (!el || !r) return;
    let from: { x: number; pan: number; id: number } | null = null;
    let moved = false;
    const narrow = () => window.innerWidth / window.innerHeight < 1.15;
    const down = (e: PointerEvent) => {
      moved = false;
      if (narrow() && e.isPrimary) from = { x: e.clientX, pan: r.pan, id: e.pointerId };
    };
    const move = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const d = e.clientX - from.x;
      if (Math.abs(d) > 8) moved = true;
      r.pan = Math.max(-1, Math.min(1, from.pan - (d / window.innerWidth) * 1.15));
      r.stale = true;
    };
    const up = () => (from = null);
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
  }, [r]);

  const hold = (s: Spot) => (el: HTMLElement | null) => {
    if (el) spots.current.set(s, el);
    else spots.current.delete(s);
  };
  const point = (s: Spot) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setOver(s),
    onPointerLeave: () => setOver((v) => (v === s ? null : v)),
    onFocus: (e: React.FocusEvent) => {
      if (!e.currentTarget.matches(":focus-visible")) return;
      setOver(s);
      // bring it into view on a narrow screen
      if (r && window.innerWidth / window.innerHeight < 1.15) {
        const at = { work: 1, contact: 0.6, atlas: 1, blog: -1, now: -1 }[s as string];
        if (at != null) r.pan = at;
        r.stale = true;
      }
    },
    onBlur: () => setOver((v) => (v === s ? null : v)),
  });

  return (
    <section ref={root} className="app-home-scene room-home" aria-label={w.label} data-live={r ? "" : undefined}>
      <h1 className="sr-only">{t.home.name}</h1>
      <p className="room-role">{t.home.role}</p>
      <nav aria-label={w.hint}>
        {DOORS.map(({ spot, app }) => {
          const name = t.shell.apps[appDef(app).label];
          return (
            <Link
              key={spot}
              ref={hold(spot)}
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
              <span className="room-tag" aria-hidden>
                <b>{name}</b>
                <i>{lines[spot]}</i>
              </span>
            </Link>
          );
        })}
      </nav>
      {SWITCHES.map(({ spot, lamp, text }) => (
        <button
          key={spot}
          type="button"
          ref={hold(spot)}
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
      <button type="button" ref={hold("poupie")} className="room-spot room-switch" data-spot="poupie" style={seat("poupie")} aria-label={w.dog} onClick={() => r?.pet()} onPointerEnter={() => r?.pet()} />
    </section>
  );
}
