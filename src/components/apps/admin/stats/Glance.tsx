"use client";

import "./stats.css";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import { rpc, type Stats } from "../api";
import { useReason } from "../useSave";
import { Btn, Waiting, fill } from "../ui";
import { formats } from "./data";

/** Today's visitors, who's here now, and the last seven days as bars. */
export function StatsGlance({ onOpen }: { onOpen: () => void }) {
  const { t, lang } = useI18n();
  const s = t.admin.stats;
  const reason = useReason();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [again, setAgain] = useState(0);
  const locale = lang === "fr" ? "fr-FR" : "en-GB";
  const f = useMemo(() => formats(locale), [locale]);
  const weekday = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }), [locale]);

  useEffect(() => {
    let dead = false;
    const load = () => {
      if (document.visibilityState === "hidden") return;
      rpc<{ stats: Stats }>("stats", { range: 7 }).then((r) => {
        if (dead) return;
        if (!r.ok) return setError(reason(r));
        setError("");
        setStats(r.stats);
      });
    };
    load();
    const id = window.setInterval(load, 60_000);
    return () => {
      dead = true;
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `reason` is only words
  }, [again]);

  const today = stats?.days[stats.days.length - 1];
  const peak = Math.max(1, ...(stats?.days.map((d) => d.visitors) ?? []));
  return (
    <section className="st-glance" aria-labelledby="st-glance-t">
      <header className="adm-part-head">
        <h2 id="st-glance-t" className="adm-h2">
          {s.glance}
        </h2>
        <Btn onClick={onOpen}>{s.open}</Btn>
      </header>
      {!stats || !today ? (
        <Waiting error={error} onRetry={() => setAgain((n) => n + 1)}>
          {s.loading}
        </Waiting>
      ) : (
        <>
          <p className="st-glance-value">
            <strong>{f.count(today.visitors)}</strong> {s.glanceToday}
            <span>{stats.live ? (stats.live === 1 ? s.liveOne : fill(s.liveCount, { n: stats.live })) : s.liveNone}</span>
          </p>
          <ol className="st-glance-week" aria-label={s.ranges["7"]}>
            {stats.days.map(({ day, visitors }) => (
              <li key={day}>
                <span className="st-glance-n">{f.count(visitors)}</span>
                <i style={{ "--v": visitors / peak } as React.CSSProperties} />
                <span>{weekday.format(new Date(`${day}T12:00:00Z`))}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
