"use client";

import "@/components/room/sign.css";
import "./journey.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MirroredRepeatWrapping, NearestFilter, SRGBColorSpace, TextureLoader } from "three";
import { Chevron } from "@/components/Out";
import { useSky } from "@/components/os/sky";
import { useRoom, useRoomStatus } from "@/components/room/stage";
import { coat, inkWith } from "@/components/room/tint";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import type { Country } from "./country";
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

function above(W: number, H: number) {
  const a = W / H;
  if (a >= 1.15) return { eye: [-0.4, 2.5, 6.6] as [number, number, number], look: [-0.46, 0.22, 2.3] as [number, number, number], fov: a > 1.5 ? 37 : 42, lean: 0.5, gain: 1.08 };
  const fov = Math.min(64, (Math.atan(1.32 / a / 4.2) * 360) / Math.PI);
  return { eye: [0.2, 2.7, 6.4] as [number, number, number], look: [0.2, 0.05, 2.45] as [number, number, number], fov, lean: 0.2, gain: 1.08 };
}
const asked = () => {
  try {
    return decodeURIComponent(window.location.hash.slice(1)).split("/")[0];
  } catch {
    return "";
  }
};

/**
 * Atlas: the room goes there. The rug rises into the country, the walls take
 * its colour, its sky hangs in the window, and Poupie does Elliot's trip
 * again from stop to stop.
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
  const [leg, setLeg] = useState(-1);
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
  const step = useCallback((by: number) => go(ordered[(at + by + ordered.length) % ordered.length].id), [go, ordered, at]);

  /* ── the room ── */
  useEffect(() => {
    if (!room) return;
    let gone = false;
    let c: Country | null = null;
    room.bare(true);
    const give = room.seat("atlas", above, 0.9);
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
    if (!land) return;
    let dead = false;
    land.whenThere(setLeg);
    void loadRelief(place, false).then((d) => {
      if (dead) return;
      setLeg(-1);
      land.become(d, place, stops);
    });
    return () => {
      dead = true;
    };
  }, [land, place, stops]);
  useEffect(() => {
    // home is home: the sky's own colour, and Toulouse in the window
    const c = place.home ? null : coat(hue(place.id), phase === "night");
    inkWith(c);
    room?.dye(c?.paint ?? null);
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
  useEffect(() => () => inkWith(null), []);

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

  const stop = leg >= 0 ? stops[leg] : undefined;
  return (
    <section className="journey" data-flat={flat || undefined} aria-label={t.shell.apps.atlas}>
      <h1 className="sr-only">{t.shell.apps.atlas}</h1>
      <div
        className="journey-ground"
        aria-hidden
        onPointerDown={(e) => {
          swipe.current = e.clientX;
        }}
        onPointerUp={(e) => {
          const d = e.clientX - (swipe.current ?? e.clientX);
          swipe.current = null;
          if (Math.abs(d) > 40) step(d < 0 ? 1 : -1);
        }}
      />
      <Whereabouts name={stop?.[0]} />
      <article className="sign" key={place.id} aria-live="polite">
        <h2>{place.name[lang]}</h2>
        {place.note && <p>{place.note[lang]}</p>}
        <div>
          <button type="button" data-round onClick={() => step(-1)} aria-label={a.card.prev}>
            <Chevron back />
          </button>
          <button type="button" data-round onClick={() => step(1)} aria-label={a.card.next}>
            <Chevron />
          </button>
        </div>
      </article>
    </section>
  );
}

/** the stop Poupie has just come to, over their head */
function Whereabouts({ name }: { name?: string }) {
  const room = useRoom();
  const el = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!room) return;
    return room.onFrame(() => {
      const p = room.perch;
      const b = p && el.current && room.rect([p.x - 0.12, p.y, p.z - 0.05, p.x + 0.12, p.y + 0.62, p.z + 0.05]);
      if (!b) return;
      el.current!.style.transform = `translate(${(b.x + b.w / 2).toFixed(1)}px, ${b.y.toFixed(1)}px)`;
    });
  }, [room]);
  return (
    <span ref={el} className="journey-stop" aria-live="polite">
      {name && <b key={name}>{name}</b>}
    </span>
  );
}
