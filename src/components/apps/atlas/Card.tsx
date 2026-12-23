"use client";

import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n/client";
import { useQuarterHour } from "@/hooks/useQuarterHour";
import { clockIn, tzForPlace } from "@/lib/tz";
import { Chevron } from "@/components/Out";
import type { PlaceRow } from "@/lib/content";
import { bearingDeg, compassIndex, distanceKm } from "./geo";
import { capitalize, fill, useKm } from "./fmt";
import { List, Thread } from "./marks";
import { Stamp } from "./Stamp";
import { groupDigits } from "./stampArt";
import type { Stop } from "./terrain";
import type { View } from "./world/sheet";

export type Land = { state: "loading" | "failed" } | { state: "ready"; top: number };

/**
 * The card about the place that's open, with its stamp, and the way to the
 * next one. On the relief it tells about the land instead, and where there
 * was a trip through it, its stops on their thread.
 */
export function Card({
  place,
  home,
  i,
  n,
  view,
  land,
  stops,
  stop,
  cancelled,
  onStep,
  onList,
  onStop,
  onFollow,
  onRetry,
}: {
  place: PlaceRow;
  home: PlaceRow;
  i: number;
  n: number;
  view: View;
  land: Land;
  stops: Stop[];
  stop: number | null;
  /** the plane has landed: the postmark comes down on the stamp */
  cancelled: boolean;
  onStep: (by: number) => void;
  onList: () => void;
  onStop: (i: number | null) => void;
  onFollow: () => void;
  onRetry: () => void;
}) {
  const { t, lang } = useI18n();
  const a = t.atlas;
  const fmt = useKm();
  useQuarterHour();
  const name = place.name[lang];
  const region = a.regions[place.region.en] ?? capitalize(place.region[lang]);
  const km = Math.round(distanceKm(home, place));
  const isHome = place.home || place.id === home.id;
  const tone = isHome ? "home" : place.status;
  const day = (d: string) => new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  const ground = view === "land";
  const trip = ground && stops.length > 1 && land.state === "ready";
  const [from, to] = [stops[0], stops[stops.length - 1]];
  const loop = trip && from[1] === to[1] && from[2] === to[2];
  const dates = place.tripFrom && place.tripTo ? fill(a.card.trip, { from: day(place.tripFrom), to: day(place.tripTo) }) : "";
  const note = place.note?.[lang];

  // the stop one has got to stays in sight on the strip
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    const key = stop == null ? null : (el?.children[stop] as HTMLElement | undefined);
    if (el && key) el.scrollTo({ left: key.offsetLeft - (el.clientWidth - key.offsetWidth) / 2, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [stop]);

  return (
    <section className="at-card k-paper" data-tone={tone} data-place={place.id} aria-label={a.card.label}>
      <span key={place.id} className="at-stamp at-swap" data-struck={cancelled || undefined}>
        <Stamp place={place} name={name} postmark={cancelled} lang={lang} value={isHome ? a.stampHome : `${groupDigits(km)} KM`} />
      </span>
      <div className="at-words" aria-live="polite">
        <div key={`${place.id}${ground}`} className="at-swap">
          {/* (the time there is the reader's clock: the server doesn't know it) */}
          <p className="at-meta" suppressHydrationWarning>
            {ground ? (trip ? a.relief.trip : a.relief.land) : `${a.status[tone]}${place.visited ? ` ${place.visited}` : ""} · ${fill(isHome ? a.card.here : a.card.clock, { time: clockIn(tzForPlace(place)) })}`}
          </p>
          <h2 data-long={name.length > 11 || undefined}>{name}</h2>
          <p className="at-facts" role={ground && land.state === "failed" ? "alert" : undefined}>
            {ground
              ? land.state !== "ready"
                ? a.relief[land.state]
                : trip
                  ? fill(loop ? a.relief.loop : a.relief.way, { from: from[0], to: to[0] })
                  : fill(a.relief.high, { m: fmt(land.top) })
              : isHome
                ? region
                : fill(a.card.far, { km: fmt(km), dir: a.compass[compassIndex(bearingDeg(home, place))] })}
            {!ground && !isHome && region && <span>{region}</span>}
          </p>
        </div>
      </div>
      {trip ? (
        <div ref={strip} className="at-route" role="group" aria-label={a.relief.stops}>
          {stops.map(([city], k) => (
            <button key={k} type="button" className="at-stop" aria-pressed={stop === k} data-past={stop != null && k <= stop ? "" : undefined} onClick={() => onStop(stop === k ? null : k)}>
              <b aria-hidden>{k + 1}</b> <span>{city}</span>
            </button>
          ))}
        </div>
      ) : ground ? (
        <p className="at-note" data-small>{a.relief.what}</p>
      ) : (
        (note || dates) && (
          <div key={`${place.id}-note`} className="at-note at-swap" data-lenis-prevent>
            {dates && <p>{dates}</p>}
            {note && <p>{note}</p>}
          </div>
        )
      )}
      <div className="at-steps">
        <button type="button" className="k-key" data-round aria-label={a.card.prev} onClick={() => onStep(-1)} disabled={n < 2}>
          <Chevron back />
        </button>
        {trip ? (
          <button type="button" className="k-key" onClick={onFollow}>
            <Thread /> {a.relief.follow}
          </button>
        ) : ground && land.state === "failed" ? (
          <button type="button" className="k-key" onClick={onRetry}>
            {a.relief.again}
          </button>
        ) : (
          <button type="button" className="k-key" aria-label={fill(a.card.list, { i, n })} onClick={onList} data-list>
            <List /> {fill(a.card.count, { i, n })}
          </button>
        )}
        <button type="button" className="k-key" data-round aria-label={a.card.next} onClick={() => onStep(1)} disabled={n < 2}>
          <Chevron />
        </button>
      </div>
    </section>
  );
}
