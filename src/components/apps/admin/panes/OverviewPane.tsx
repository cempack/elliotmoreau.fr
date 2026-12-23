"use client";

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import { loc, type Status } from "@/lib/content";
import { rpc, type Overview, type Thread } from "../api";
import { go } from "../route";
import { useDraft, useReason, useSave } from "../useSave";
import { Btn, Notice, Page, SaveBar, Segmented, Select, Text, Waiting, fill } from "../ui";
import { StatsGlance } from "../stats/Glance";
import { LetterRow } from "./MailPane";
import { visitorLine, zones } from "./status";

const OTHER = "__other";
const SHOWN = 4;

/**
 * Where the admin opens: Toulouse right now and what visitors are told,
 * with the one switch that changes it (home, or away somewhere until a
 * date); then the letters still waiting for an answer, and today's
 * visitors.
 */
export function OverviewPane({ data, onSaved }: { data: Overview; onSaved: () => Promise<unknown> }) {
  const { t, lang } = useI18n();
  const o = t.admin.overview;
  const s = t.admin.status;
  const reason = useReason();
  const saved = data.status.away ?? null;
  const { draft: away, setDraft, dirty, revert, commit } = useDraft<Status["away"] | null>(saved);
  const save = useSave(onSaved);
  const [letters, setLetters] = useState<Thread[] | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const load = () =>
    rpc<{ threads: Thread[] }>("mail.list", { status: "inbox" }).then((r) => {
      if (!r.ok) return setError(reason(r));
      setError("");
      setLetters(r.threads.filter((x) => x.status === "open" || x.adminUnread));
    });
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, and again on Try again
  }, []);

  const { line } = visitorLine({ ...data.status, away: away ?? null }, s, lang, now);
  const time = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
  const places = data.places.filter((p) => !p.home);
  const placeChoice = away ? (away.placeId ?? OTHER) : "";
  const tzOptions = useMemo(() => zones().map((z) => ({ value: z, label: z.replace(/_/g, " ") })), []);
  const setAway = (patch: Partial<NonNullable<Status["away"]>>) => setDraft((a) => ({ ...(a ?? {}), ...patch }));
  // a dated trip from Places can put Elliot away on its own
  const trip = !saved && data.away ? (data.away.place ? loc(data.away.place.name, lang) : (data.away.city ?? "")) : "";

  return (
    <Page title={o.title} wide>
      <section className="adm-now" aria-label={o.where}>
        <div className="adm-view" aria-hidden />
        <div className="adm-now-card">
          <p className="adm-clock">
            Toulouse <time>{time}</time>
          </p>
          <div className="adm-told">
            <h2 className="adm-label">{o.visitorsSee}</h2>
            <p aria-live="polite">{line}</p>
          </div>
          <Segmented
            label={o.where}
            value={away ? "away" : "home"}
            onChange={(v) => setDraft(v === "home" ? null : (saved ?? { placeId: places[0]?.id, city: places[0] ? undefined : "" }))}
            options={[
              { value: "home", label: o.home },
              { value: "away", label: o.away },
            ]}
          />
        </div>
        {trip && <p className="adm-hint adm-now-trip">{fill(o.trip, { place: trip })}</p>}
        {away && (
          <div className="adm-grid adm-now-away">
            <Select
              label={s.place}
              value={placeChoice}
              onChange={(v) =>
                v === OTHER
                  ? setAway({ placeId: undefined, city: away.city ?? "" })
                  : setAway({ placeId: v, city: undefined, tz: undefined })
              }
              options={[...places.map((p) => ({ value: p.id, label: loc(p.name, lang) })), { value: OTHER, label: s.otherCity }]}
              error={save.fieldError("away.placeId")}
            />
            {placeChoice === OTHER && (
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
            <Text
              label={o.until}
              hint={away.to ? undefined : o.untilOpen}
              type="date"
              value={away.to ?? ""}
              onChange={(v) => setAway({ to: v || undefined })}
              error={save.fieldError("away.to")}
            />
          </div>
        )}
      </section>

      {!data.mail.health.smtp && <Notice>{t.admin.mail.noSmtp}</Notice>}

      <div className="adm-duo">
        <section aria-labelledby="adm-letters">
          <header className="adm-part-head">
            <h2 id="adm-letters" className="adm-h2">
              {o.letters}
            </h2>
            <Btn onClick={() => go({ pane: "mail" })}>{o.openMail}</Btn>
          </header>
          {!letters ? (
            <Waiting error={error} onRetry={load} />
          ) : letters.length ? (
            <ol className="adm-list">
              {letters.slice(0, SHOWN).map((x) => (
                <LetterRow key={x.id} letter={x} onOpen={() => go({ pane: "mail", id: x.id })} />
              ))}
            </ol>
          ) : (
            <p className="adm-quiet">{o.lettersNone}</p>
          )}
          {letters && letters.length > SHOWN && <p className="adm-hint">{fill(o.lettersMore, { n: letters.length - SHOWN })}</p>}
        </section>
        <StatsGlance onOpen={() => go({ pane: "stats" })} />
      </div>

      <SaveBar
        dirty={dirty}
        saving={save.saving}
        error={save.error}
        onRevert={() => (revert(), save.clear())}
        onSave={() => commit(() => save.run("away.set", { away }))}
      />
    </Page>
  );
}
