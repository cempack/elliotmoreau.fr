"use client";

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
 * The luggage label: what is known about the place that's open, and the way
 * to the next one. On the relief it tells about the land instead, with the
 * stops of the trip when there was one.
 */
export function Tag({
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
  const meta = [`${a.status[tone]}${place.visited ? ` ${place.visited}` : ""}`, region].filter(Boolean).join(" · ");
  const facts = [
    isHome ? "" : fill(a.card.far, { km: fmt(km), dir: a.compass[compassIndex(bearingDeg(home, place))] }),
    fill(a.card.clock, { time: clockIn(tzForPlace(place)) }),
  ].filter(Boolean);
  const trip = view === "land" && stops.length > 1 && land.state === "ready";
  const note = place.note?.[lang];

  return (
    <section className="at-tag" data-view={view} data-tone={tone} data-place={place.id} aria-label={a.card.label}>
      <span className="at-card k-paper" aria-hidden />
      <span className="at-eye" aria-hidden />
      <span key={place.id} className="at-stamp at-swap" data-struck={cancelled || undefined}>
        <Stamp place={place} name={name} postmark={cancelled} lang={lang} value={isHome ? a.stampHome : `${groupDigits(km)} KM`} />
      </span>
      <div className="at-words" aria-live="polite">
        <div key={`${place.id}${view === "land"}`} className="at-swap">
        <p className="at-meta">{meta}</p>
        <h2>{name}</h2>
        {view === "land" ? (
          <p className="at-facts" role={land.state === "failed" ? "alert" : undefined}>
            {land.state === "ready" ? fill(a.relief.high, { m: fmt(land.top) }) : land.state === "failed" ? a.relief.failed : a.relief.loading}
          </p>
        ) : (
          // (the time there is the reader's clock: the server doesn't know it)
          <p className="at-facts" suppressHydrationWarning>
            {facts.map((f) => (
              <span key={f} suppressHydrationWarning>
                {f}
              </span>
            ))}
          </p>
        )}
        </div>
      </div>
      {trip ? (
        <p className="at-more at-rough">{a.relief.route}</p>
      ) : (
        (note || (place.tripFrom && place.tripTo)) && (
          <div key={`${place.id}-note`} className="at-more at-swap" data-lenis-prevent>
            {place.tripFrom && place.tripTo && <p>{fill(a.card.trip, { from: day(place.tripFrom), to: day(place.tripTo) })}</p>}
            {note && <p>{note}</p>}
          </div>
        )
      )}
      {trip && (
        <div className="at-route" role="group" aria-label={a.relief.stops}>
          {stops.map(([city], k) => (
            <button key={k} type="button" className="k-key" aria-pressed={stop === k} onClick={() => onStop(stop === k ? null : k)}>
              <small aria-hidden>{k + 1}</small> {city}
            </button>
          ))}
        </div>
      )}
      <div className="at-steps">
        <button type="button" className="k-key" data-round aria-label={a.card.prev} onClick={() => onStep(-1)} disabled={n < 2}>
          <Chevron back />
        </button>
        {trip ? (
          <button type="button" className="k-key" onClick={onFollow}>
            <Thread /> {a.relief.follow}
          </button>
        ) : view === "land" && land.state === "failed" ? (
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
