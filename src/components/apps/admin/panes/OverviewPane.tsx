"use client";

import { useEffect, useMemo, useState } from "react";
import { Chevron } from "@/components/Out";
import { useI18n } from "@/i18n/client";
import { dateIn, loc, type Status } from "@/lib/content";
import { rpc, type Overview, type Stats, type Thread } from "../api";
import { Icon } from "../icons";
import { go } from "../route";
import { Day } from "../sky/Day";
import { Ponds } from "../sky/Tide";
import { steady, toulouse } from "../sky/toulouse";
import { useNow } from "../sky/useNow";
import { useDraft, useReason, useSave } from "../useSave";
import { Page, SaveBar, Segmented, Select, Text, Waiting } from "../ui";
import { LetterRow } from "./MailPane";
import { shortStatus, zones } from "./status";

const OTHER = "__other";
const SHOWN = 5;

/**
 * Where the admin opens. Today is the picture: the river over its 24
 * hours, with the letters and the visitors at the hour they came. Under
 * it, the last letters, the week's visitors, and whether visitors are told
 * Elliot is home or away, with the switch that changes it.
 */
export function OverviewPane({ data, onSaved }: { data: Overview; onSaved: () => Promise<unknown> }) {
  const { t } = useI18n();
  const o = t.admin.overview;
  const reason = useReason();
  const now = useNow();
  const [letters, setLetters] = useState<Thread[] | null>(null);
  const [error, setError] = useState("");
  const [week, setWeek] = useState<Stats["days"] | null>(null);
  const [today, setToday] = useState<Stats | null>(null);
  const [uncounted, setUncounted] = useState("");

  const loadLetters = () =>
    rpc<{ threads: Thread[] }>("mail.list", { status: "inbox" }).then((r) => {
      if (!r.ok) return setError(reason(r));
      setError("");
      setLetters(r.threads);
    });
  const loadVisitors = () =>
    Promise.all([rpc<{ stats: Stats }>("stats", { range: 7 }), rpc<{ stats: Stats }>("stats", { range: 1 })]).then(([w, d]) => {
      if (!w.ok || !d.ok) return setUncounted(reason(w.ok ? (d as Exclude<typeof d, { ok: true }>) : w));
      setUncounted("");
      setWeek(w.stats.days);
      setToday(d.stats);
    });
  // now, each minute, and on coming back to the page
  useEffect(() => {
    const load = () => {
      if (document.visibilityState === "hidden") return;
      loadLetters();
      loadVisitors();
    };
    load();
    const timer = window.setInterval(load, 60_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the loaders only close over words
  }, []);

  const day = toulouse(now).day;
  const fresh = (letters ?? []).filter((x) => x.status === "open" && toulouse(Date.parse(x.lastAt)).day === day);

  return (
    <Page
      sky={
        <Day
          now={now}
          letters={fresh.map((x) => ({ id: x.id, name: x.name || x.email, at: Date.parse(x.lastAt), onOpen: () => go({ pane: "mail", id: x.id }) }))}
          arrivals={today?.arrivals}
          visitors={today?.totals.visitors}
          onVisitors={() => go({ pane: "stats" })}
        />
      }
    >
      <div className="adm-today">
        <section aria-labelledby="adm-letters">
          <h2 className="adm-h2">
            <button type="button" id="adm-letters" className="adm-to" onClick={() => go({ pane: "mail" })}>
              {o.letters}
              <Chevron />
            </button>
          </h2>
          {!letters ? (
            <Waiting error={error} onRetry={loadLetters} />
          ) : letters.length ? (
            <ol className="adm-list adm-letters">
              {letters.slice(0, SHOWN).map((x) => (
                <LetterRow key={x.id} letter={x} onOpen={() => go({ pane: "mail", id: x.id })} />
              ))}
            </ol>
          ) : (
            <p className="adm-quiet">{o.lettersNone}</p>
          )}
        </section>

        <section aria-labelledby="adm-week">
          <h2 className="adm-h2">
            <button type="button" id="adm-week" className="adm-to" onClick={() => go({ pane: "stats" })}>
              {o.visitors}
              <Chevron />
            </button>
          </h2>
          {week ? <Week days={week} now={now} /> : <Waiting error={uncounted} onRetry={loadVisitors} />}
        </section>

        <Where data={data} now={now} onSaved={onSaved} />
      </div>
    </Page>
  );
}

/** the last seven days, as the river's height */
function Week({ days, now }: { days: Stats["days"]; now: number }) {
  const { t, lang } = useI18n();
  const locale = lang === "fr" ? "fr-FR" : "en-GB";
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const count = new Intl.NumberFormat(locale);
  return (
    <Ponds
      light={steady(now)}
      moments={days.map(({ day, visitors }, i) => ({
        key: day,
        value: visitors,
        said: count.format(visitors),
        when: i === days.length - 1 ? t.admin.stats.shortRanges["1"] : weekday.format(new Date(`${day}T12:00:00Z`)),
      }))}
    />
  );
}

/** the Sunday that ends the week of `day` (YYYY-MM-DD): when a weekend in the countryside is over */
const sunday = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
  return d.toISOString().slice(0, 10);
};

/** in Toulouse, in the countryside or travelling: what visitors are told, and the switch */
function Where({ data, now, onSaved }: { data: Overview; now: number; onSaved: () => Promise<unknown> }) {
  const { t, lang } = useI18n();
  const o = t.admin.overview;
  const s = t.admin.status;
  const today = dateIn(data.status.workHours.tz, new Date(now));
  // once its last day is over, visitors read "in Toulouse" again, and so does the switch
  const kept = data.status.away ?? null;
  const saved = kept?.to && kept.to < today ? null : kept;
  const { draft: away, setDraft, dirty, revert, commit } = useDraft<Status["away"] | null>(saved);
  const save = useSave(onSaved);
  const places = data.places.filter((p) => !p.home);
  const at = !away ? "home" : away.countryside ? "countryside" : "away";
  const choice = away ? (away.placeId ?? OTHER) : "";
  const tzOptions = useMemo(() => zones().map((z) => ({ value: z, label: z.replace(/_/g, " ") })), []);
  const setAway = (patch: Partial<NonNullable<Status["away"]>>) => setDraft((a) => ({ ...(a ?? {}), ...patch }));
  // a dated trip from Places can put Elliot away on its own
  const trip = !saved && !away && data.away ? (data.away.place ? loc(data.away.place.name, lang) : (data.away.city ?? "")) : "";

  return (
    <section className="adm-where" aria-labelledby="adm-where">
      <h2 id="adm-where" className="sr-only">
        {o.visitorsSee}
      </h2>
      {trip ? (
        <div className="adm-where-now">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/desk/globe.png" alt="" width={66} height={66} />
          <p className="adm-h2">{trip}</p>
        </div>
      ) : (
        <Segmented
          label={o.visitorsSee}
          value={at}
          onChange={(v) =>
            setDraft(
              v === "home"
                ? null
                : v === "countryside"
                  ? saved?.countryside
                    ? saved
                    : { countryside: true, to: sunday(today) }
                  : saved && !saved.countryside
                    ? saved
                    : { placeId: places[0]?.id, city: places[0] ? undefined : "" },
            )
          }
          options={[
            { value: "home", label: o.home, art: "/desk/house.png" },
            { value: "countryside", label: o.countryside, art: "/desk/admin-countryside.png" },
            { value: "away", label: o.away, art: "/desk/globe.png" },
          ]}
        />
      )}
      <p className="adm-where-said" aria-live="polite">
        {shortStatus({ ...data.status, away: away ?? (trip ? data.away : null) }, o, lang, new Date(now))}
      </p>
      {away && (
        <div className="adm-where-form">
          {at === "away" && (
            <Select
              label={s.place}
              value={choice}
              onChange={(v) =>
                v === OTHER ? setAway({ placeId: undefined, city: away.city ?? "" }) : setAway({ placeId: v, city: undefined, tz: undefined })
              }
              options={[...places.map((p) => ({ value: p.id, label: loc(p.name, lang) })), { value: OTHER, label: s.otherCity }]}
              error={save.fieldError("away.placeId")}
            />
          )}
          {at === "away" && choice === OTHER && (
            <>
              <Text label={s.city} value={away.city ?? ""} onChange={(v) => setAway({ city: v })} error={save.fieldError("away.city")} />
              <Select
                label={s.tz}
                value={away.tz ?? data.status.workHours.tz}
                onChange={(v) => setAway({ tz: v })}
                options={tzOptions}
                error={save.fieldError("away.tz")}
              />
            </>
          )}
          <Text label={o.until} type="date" value={away.to ?? ""} onChange={(v) => setAway({ to: v || undefined })} error={save.fieldError("away.to")} />
          {at === "countryside" && <p className="adm-hint">{o.countrysideSaid}</p>}
        </div>
      )}
      <ul className="adm-do">
        <li>
          <button type="button" onClick={() => go({ pane: "texts" })}>
            <Icon of="pencil" />
            {o.editText}
          </button>
        </li>
        <li>
          <button type="button" onClick={() => go({ pane: "places", id: "+" })}>
            <Icon of="pin" />
            {o.addPlace}
          </button>
        </li>
      </ul>
      <SaveBar
        dirty={dirty}
        saving={save.saving}
        error={save.error}
        onRevert={() => (revert(), save.clear())}
        onSave={() => commit(() => save.run("away.set", { away }))}
      />
    </section>
  );
}
