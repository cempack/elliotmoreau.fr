"use client";

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import { loc, type Status } from "@/lib/content";
import { rpc, type Overview, type Stats, type Thread } from "../api";
import { Icon } from "../icons";
import { go } from "../route";
import { Day } from "../sky/Day";
import { useDayGradient } from "../sky/gradient";
import { toulouse } from "../sky/toulouse";
import { useNow } from "../sky/useNow";
import { useDraft, useReason, useSave } from "../useSave";
import { Btn, Page, SaveBar, Select, Text, Waiting, Warning } from "../ui";
import { LetterRow } from "./MailPane";
import { shortStatus, zones } from "./status";

const OTHER = "__other";
const SHOWN = 6;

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
          <header className="adm-part-head">
            <h2 id="adm-letters" className="adm-h2">
              {o.letters}
            </h2>
            <button type="button" className="adm-link" onClick={() => go({ pane: "mail" })}>
              {o.openMail}
            </button>
          </header>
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
          {!data.mail.health.smtp && (
            <p className="adm-flag">
              <Warning />
              {t.admin.mail.noSmtp}
            </p>
          )}
        </section>

        <section aria-labelledby="adm-week">
          <header className="adm-part-head">
            <h2 id="adm-week" className="adm-h2">
              {o.visitors}
            </h2>
            <button type="button" className="adm-link" onClick={() => go({ pane: "stats" })}>
              {t.admin.stats.open}
            </button>
          </header>
          {week ? <Week days={week} /> : <Waiting error={uncounted} onRetry={loadVisitors} />}
        </section>

        <Where data={data} now={now} onSaved={onSaved} />
      </div>
    </Page>
  );
}

/** the last seven days: a bar each, filled with that day's sky */
function Week({ days }: { days: Stats["days"] }) {
  const { t, lang } = useI18n();
  const sky = useDayGradient(days[days.length - 1].day);
  const weekday = new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { weekday: "short", timeZone: "UTC" });
  const count = new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-GB");
  const peak = Math.max(1, ...days.map((d) => d.visitors));
  return (
    <ol className="adm-week" style={{ "--sky": sky } as React.CSSProperties}>
      {days.map(({ day, visitors }, i) => (
        <li key={day} style={{ "--v": visitors / peak } as React.CSSProperties}>
          <span>{i === days.length - 1 ? t.admin.nav.overview : weekday.format(new Date(`${day}T12:00:00Z`))}</span>
          <i />
          <span>{count.format(visitors)}</span>
        </li>
      ))}
    </ol>
  );
}

/** home or away: what visitors are told, and the switch */
function Where({ data, now, onSaved }: { data: Overview; now: number; onSaved: () => Promise<unknown> }) {
  const { t, lang } = useI18n();
  const o = t.admin.overview;
  const s = t.admin.status;
  const saved = data.status.away ?? null;
  const { draft: away, setDraft, dirty, revert, commit } = useDraft<Status["away"] | null>(saved);
  const save = useSave(onSaved);
  const places = data.places.filter((p) => !p.home);
  const choice = away ? (away.placeId ?? OTHER) : "";
  const tzOptions = useMemo(() => zones().map((z) => ({ value: z, label: z.replace(/_/g, " ") })), []);
  const setAway = (patch: Partial<NonNullable<Status["away"]>>) => setDraft((a) => ({ ...(a ?? {}), ...patch }));
  // a dated trip from Places can put Elliot away on its own
  const trip = !away && data.away ? (data.away.place ? loc(data.away.place.name, lang) : (data.away.city ?? "")) : "";
  const gone = !!away || !!trip;

  return (
    <section className="adm-where" aria-labelledby="adm-where">
      <div className="adm-where-now">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/desk/${gone ? "globe" : "house"}.png`} alt="" width={66} height={66} />
        <div>
          <h2 id="adm-where" className="adm-h2">
            {trip || (away ? o.away : o.home)}
          </h2>
          <p aria-live="polite">{shortStatus({ ...data.status, away: away ?? (trip ? data.away : null) }, o, lang, new Date(now))}</p>
        </div>
      </div>
      {away && (
        <div className="adm-where-form">
          <Select
            label={s.place}
            value={choice}
            onChange={(v) =>
              v === OTHER ? setAway({ placeId: undefined, city: away.city ?? "" }) : setAway({ placeId: v, city: undefined, tz: undefined })
            }
            options={[...places.map((p) => ({ value: p.id, label: loc(p.name, lang) })), { value: OTHER, label: s.otherCity }]}
            error={save.fieldError("away.placeId")}
          />
          {choice === OTHER && (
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
        </div>
      )}
      {!trip && (
        <Btn onClick={() => setDraft(away ? null : (saved ?? { placeId: places[0]?.id, city: places[0] ? undefined : "" }))}>{away ? o.goHome : o.goAway}</Btn>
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
