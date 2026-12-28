"use client";

import "@/components/room/scene.css";
import "@/components/room/sign.css";
import "./journey.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MirroredRepeatWrapping, NearestFilter, SRGBColorSpace, TextureLoader } from "three";
import { Chevron } from "@/components/Out";
import { useSky } from "@/components/os/sky";
import { overRug } from "@/components/room/rug";
import { useRoom, useRoomStatus } from "@/components/room/stage";
import { coat, inkWith } from "@/components/room/tint";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import type { Country } from "./country";
import { FlatMap } from "./FlatMap";
import { loadRelief } from "./relief/load";
import { tripStops } from "./terrain";
import { useAtlas } from "./useAtlas";

/** the colour a country paints the room in, and which of the site's pixel views hangs in the window */
const LOOK: Record<string, { h: number; s: number; view: number }> = {
  canada: { h: 0.022, s: 0.68, view: 1 },
  ireland: { h: 0.4, s: 0.46, view: 7 },
  "northern-ireland": { h: 0.47, s: 0.46, view: 7 },
  canaries: { h: 0.115, s: 0.7, view: 2 },
  japan: { h: 0.955, s: 0.66, view: 8 },
  usa: { h: 0.7, s: 0.55, view: 3 },
  "south-africa": { h: 0.07, s: 0.66, view: 2 },
  norway: { h: 0.52, s: 0.5, view: 0 },
  russia: { h: 0.6, s: 0.34, view: 0 },
};
const hue = (id: string) => LOOK[id] ?? { h: ([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 97) / 97, s: 0.5, view: 0 };

/** ms without another press before a land rises */
const SETTLE = 170;

const asked = () => {
  try {
    return decodeURIComponent(window.location.hash.slice(1)).split("/")[0];
  } catch {
    return "";
  }
};

/**
 * Atlas: the room goes there. The rug rises into the country, the walls take
 * its colour, its sky hangs in the window, and Poupie drives Elliot's trip
 * again. Touch a stop and she goes there.
 */
export function Journey() {
  const { ordered, home, byId } = useAtlas();
  const { t, lang } = useI18n();
  const a = t.atlas;
  const { blip } = useSound();
  const room = useRoom();
  const flat = useRoomStatus() === "off";
  const phase = useSky().phase;
  const [id, setId] = useState(() => byId("canada")?.id ?? ordered[0]?.id ?? home.id);
  const place = byId(id) ?? home;
  const at = ordered.indexOf(place);
  const stops = useMemo(() => tripStops(place, lang === "fr"), [place, lang]);
  /** the last stop of which trip she came to, and whether she is still there */
  const [trip, setTrip] = useState({ of: "", leg: -1, here: false });
  const { leg, here } = trip.of === place.id ? trip : { leg: -1, here: false };
  const [land, setLand] = useState<Country | null>(null);

  /* ── the address ── */
  useEffect(() => {
    const read = () => {
      const to = asked();
      if (byId(to)) setId(to);
    };
    queueMicrotask(read);
    window.addEventListener("hashchange", read);
    window.addEventListener("popstate", read);
    // Search changes the address through the router, which tells nobody
    let last = window.location.hash;
    const watch = window.setInterval(() => {
      if (window.location.hash === last) return;
      last = window.location.hash;
      read();
    }, 250);
    return () => {
      window.clearInterval(watch);
      window.removeEventListener("hashchange", read);
      window.removeEventListener("popstate", read);
    };
  }, [byId]);
  const go = useCallback(
    (to: string) => {
      if (to === id) return;
      blip("whirl");
      setId(to);
      try {
        window.history.replaceState(window.history.state, "", `#${to}`);
      } catch {}
    },
    [id, blip]
  );
  // (a line with two ends, not a circle)
  const [first, last] = [at <= 0, at === ordered.length - 1];
  const step = useCallback(
    (by: number) => {
      const to = ordered[at + by];
      if (to) go(to.id);
    },
    [go, ordered, at]
  );

  /* ── the room ── */
  useEffect(() => {
    if (!room) return;
    let gone = false;
    let c: Country | null = null;
    room.bare(true);
    const give = room.seat("atlas", overRug, 0.9);
    void import("./country").then(({ Country }) => {
      if (gone) return;
      c = room.fix("country", (host) => new Country(host, room));
      setLand(c);
    });
    return () => {
      gone = true;
      c?.whenThere(null);
      c?.become(null, { lat: 0, lon: 0 }, []);
      room.bare(false);
      room.dye(null);
      room.visit(null);
      give();
      setLand(null);
    };
  }, [room]);
  useEffect(() => {
    if (!room) return;
    const here = room.gather("rug");
    if (!land) return here;
    let dead = false;
    // the trip before is over the moment another is asked for, and only the last one asked for begins
    land.whenThere(null);
    land.leave();
    const quiet = new Promise((f) => window.setTimeout(f, SETTLE));
    void Promise.all([loadRelief(place, false), quiet]).then(([d]) => {
      here();
      if (dead) return;
      land.whenThere((leg, here) => setTrip({ of: place.id, leg, here }));
      land.become(d, place, stops);
    });
    return () => {
      here();
      dead = true;
    };
  }, [room, land, place, stops]);
  useEffect(() => {
    // home is home: the sky's own colour, and Toulouse in the window
    const c = place.home ? null : coat(hue(place.id), phase);
    if (!room) inkWith(c);
    room?.dye(c?.wall ?? null);
    if (!room || !c) return void room?.visit(null);
    let dead = false;
    new TextureLoader().load(`/studio/scene-${hue(place.id).view}-${phase === "night" ? 1 : phase === "day" ? 2 : 0}.png`, (v) => {
      if (dead) return v.dispose();
      v.colorSpace = SRGBColorSpace;
      v.magFilter = NearestFilter;
      v.wrapT = v.wrapS = MirroredRepeatWrapping;
      room.visit(v);
    });
    return () => {
      dead = true;
    };
  }, [room, place, phase]);
  useEffect(() => (room ? undefined : () => inkWith(null)), [room]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey || (e.target as Element | null)?.closest?.("input, textarea, [role=dialog], [contenteditable]")) return;
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [step]);
  const swipe = useRef<number | null>(null);

  const drive = (n: number) => {
    blip("whirl");
    land?.drive(n);
  };
  const stop = here && leg >= 0 ? stops[leg] : undefined;
  return (
    <section className="scene journey" data-flat={flat || undefined} aria-label={t.shell.apps.atlas}>
      <h1 className="sr-only">{t.shell.apps.atlas}</h1>
      <div
        className="scene-ground"
        aria-hidden
        onPointerDown={(e) => {
          swipe.current = e.clientX;
        }}
        onPointerUp={(e) => {
          const d = e.clientX - (swipe.current ?? e.clientX);
          swipe.current = null;
          if (Math.abs(d) > 40) return step(d < 0 ? 1 : -1);
          // the stop under the finger, or the nearest one within its reach
          let best = -1;
          let reach = 34;
          land?.stops.forEach((p, n) => {
            const b = room?.rect([p.x, p.y, p.z, p.x, p.y, p.z]);
            const far = b ? Math.hypot(b.x + b.w / 2 - e.clientX, b.y + b.h / 2 - e.clientY) : 99;
            if (far < reach) [best, reach] = [n, far];
          });
          if (best >= 0) drive(best);
        }}
      />
      {flat && <FlatMap place={place} stops={stops} name={place.name[lang]} />}
      <Whereabouts name={stop?.[0]} />
      <article className="sign" aria-live="polite">
        <header key={`${place.id} words`}>
          <h2>{place.name[lang]}</h2>
          {place.note && <p>{place.note[lang]}</p>}
        </header>
        {land && stops.length > 1 && (
          <ol className="journey-way" key={`${place.id} way`}>
            {stops.map(([name], n) => (
              <li key={n} data-been={n <= leg || undefined}>
                <button type="button" onClick={() => drive(n)} aria-label={name} aria-current={here && n === leg ? "step" : undefined} />
              </li>
            ))}
          </ol>
        )}
        <div>
          <button type="button" data-round aria-disabled={first || undefined} onClick={() => step(-1)} aria-label={a.card.prev}>
            <Chevron back />
          </button>
          <button type="button" data-round aria-disabled={last || undefined} onClick={() => step(1)} aria-label={a.card.next}>
            <Chevron />
          </button>
        </div>
      </article>
    </section>
  );
}

/** the stop Poupie has just come to, over her head */
function Whereabouts({ name }: { name?: string }) {
  const room = useRoom();
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!room) return;
    return room.onFrame(() => {
      const p = room.stands;
      const b = el.current && room.rect([p.x - 0.12, p.y, p.z - 0.05, p.x + 0.12, p.y + 0.62 * p.size, p.z + 0.05]);
      if (!b) return;
      // whole, also when Poupie stands near the edge
      const half = el.current!.firstElementChild ? (el.current!.firstElementChild as HTMLElement).offsetWidth / 2 + 10 : 0;
      const x = Math.max(half, Math.min(window.innerWidth - half, b.x + b.w / 2));
      el.current!.style.transform = `translate(${x.toFixed(1)}px, ${b.y.toFixed(1)}px)`;
    });
  }, [room]);
  return (
    <span ref={el} className="journey-stop" aria-live="polite">
      {name && <b key={name}>{name}</b>}
    </span>
  );
}
