"use client";

import "./stats.css";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import { rpc, type Stats, type StatsDim, type StatsFilter, type StatsRange } from "../api";
import { Notice, Page, Segmented, Waiting, fill } from "../ui";
import { useReason } from "../useSave";
import { River } from "../sky/River";
import { Tide } from "../sky/Tide";
import { TZ, steady, toulouse } from "../sky/toulouse";
import { useNow } from "../sky/useNow";
import { METRICS, formats, pointsOf, sourceName, valueOf, type Metric } from "./data";
import { Figures, Live, Ranked, When } from "./Parts";
import { WorldMap } from "./WorldMap";

const RANGES: StatsRange[] = [1, 7, 30, 90, 365];
const DIMS: StatsDim[] = ["path", "ref", "country", "device", "browser", "os", "lang"];
const RANGE_KEY = "em-admin-stats-range";

/** the filter with its keys in one order, so the one the server sends back compares equal */
const norm = (f: StatsFilter): StatsFilter => Object.fromEntries(DIMS.filter((d) => f[d] != null).map((d) => [d, f[d]]));
const sameScope = (a: { range: StatsRange; filter: StatsFilter }, b: { range: StatsRange; filter: StatsFilter }) =>
  a.range === b.range && JSON.stringify(norm(a.filter)) === JSON.stringify(norm(b.filter));

function storedRange(): StatsRange {
  try {
    const n = Number(localStorage.getItem(RANGE_KEY));
    if ((RANGES as number[]).includes(n)) return n as StatsRange;
  } catch {}
  return 30;
}

/**
 * The site's stats. At the top, the period is the river itself: the more
 * visitors a day brought, the higher the water, with one figure over it
 * and a paper boat that says each day's own. Two controls: the period, and
 * what the water stands for. Press any page, source, country or device
 * under it to count only that; the chips take it off again. Live while
 * it's open: every 20 seconds, and at once on return.
 */
export function StatsPane() {
  const { t, lang } = useI18n();
  const s = t.admin.stats;
  const locale = lang === "fr" ? "fr-FR" : "en-GB";
  const [range, setRangeState] = useState<StatsRange>(30);
  const [filter, setFilter] = useState<StatsFilter>({});
  const [metric, setMetric] = useState<Metric>("visitors");
  const [stats, setStats] = useState<Stats | null>(null);
  const [failed, setFailed] = useState("");
  const [again, setAgain] = useState(0);
  const reason = useReason();
  const [updated, setUpdated] = useState(0);
  const [pageTab, setPageTab] = useState<"pages" | "entries" | "exits">("pages");
  const [techTab, setTechTab] = useState<"devices" | "browsers" | "systems" | "languages">("devices");
  const [optedOut, setOptedOut] = useState(false);

  // the period you last looked at, and whether this browser opts out of being counted
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setRangeState(storedRange());
      const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
      setOptedOut(!!nav.globalPrivacyControl || nav.doNotTrack === "1");
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const setRange = (r: StatsRange) => {
    setRangeState(r);
    try {
      localStorage.setItem(RANGE_KEY, String(r));
    } catch {}
  };

  const scopeKey = JSON.stringify([range, norm(filter)]);
  useEffect(() => {
    let dead = false;
    const [r, f] = JSON.parse(scopeKey) as [StatsRange, StatsFilter];
    const load = () => {
      if (document.visibilityState === "hidden") return;
      rpc<{ stats: Stats }>("stats", { range: r, filter: f }).then((res) => {
        if (dead) return;
        if (res.ok) {
          setStats(res.stats);
          setUpdated(Date.now());
          setFailed("");
        } else setFailed(reason(res));
      });
    };
    load();
    const id = window.setInterval(load, 20_000);
    const back = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      dead = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `reason` is only words
  }, [scopeKey, again]);

  const f = useMemo(() => formats(locale), [locale]);
  const regions = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale], { type: "region" });
    } catch {
      return null;
    }
  }, [locale]);
  const country = (code: string) => {
    if (!code) return s.unknown;
    try {
      return regions?.of(code) ?? code;
    } catch {
      return code;
    }
  };
  const device = (d: string) => s.deviceNames[d as keyof typeof s.deviceNames] ?? (d || s.unknown);
  const language = (l: string) => s.langNames[l as keyof typeof s.langNames] ?? l;
  const source = (k: string) => (k ? sourceName(k) : s.direct);
  const labelOf: Record<StatsDim, (k: string) => string> = {
    path: (k) => k,
    ref: source,
    country,
    device,
    browser: (k) => k || s.unknown,
    os: (k) => k || s.unknown,
    lang: language,
  };

  const pick = (dim: StatsDim) => (key: string) => setFilter((cur) => norm(cur[dim] === key ? { ...cur, [dim]: undefined } : { ...cur, [dim]: key }));
  const unpick = (dim: StatsDim) => setFilter((cur) => norm({ ...cur, [dim]: undefined }));

  const stale = !!stats && !sameScope(stats, { range, filter });
  // (the figures and the moment they came in arrive together)
  const points = useMemo(() => (stats ? pointsOf(stats, locale, updated ? Math.floor(toulouse(updated).hour) : 23) : []), [stats, locale, updated]);
  const filtered = DIMS.filter((d) => filter[d] != null);

  const metricName: Record<Metric, string> = { visitors: s.visitors, views: s.views, length: s.length };
  /** the picked figure beside the period before's, in words */
  const compared = () => {
    if (!stats?.previous.visits) return "";
    const before = valueOf(stats.previous, metric);
    const n = before ? Math.round(((valueOf(stats.totals, metric) - before) / before) * 100) : 0;
    return fill(n > 0 ? s.moreThan : n < 0 ? s.lessThan : s.sameAs, { n: String(Math.abs(n)), before: s.before[String(stats.range) as keyof typeof s.before] });
  };
  const empty = !!stats && stats.totals.views === 0;
  const longDate = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  const clock = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", timeZone: TZ });

  const id = useId();
  const now = steady(useNow());
  const light = useCallback(() => now, [now]);
  let last = points.length - 1;
  while (last > 0 && points[last].future) last--;
  const moments = points.map((p) => ({ key: p.key, value: p.future ? 0 : valueOf(p.cur, metric), when: p.label, said: f.metric(metric, valueOf(p.cur, metric)) }));
  const pageRows = stats ? stats[pageTab] : [];
  const techRows = stats ? stats[techTab] : [];
  const techDim: Record<typeof techTab, StatsDim> = { devices: "device", browsers: "browser", systems: "os", languages: "lang" };

  const sky = (
    <div className="st-sky" data-stale={stale || undefined}>
      <River from={now} tall="tide">
        {({ w, h }) => (
          <>
            {moments.length > 0 && <Tide w={w} h={h} inset={w < 1024 ? 30 : 44} moments={moments} last={last} light={light} label={`${metricName[metric]}, ${s.ranges[String(range) as keyof typeof s.ranges]}`} describedBy={id} />}
            <h1 className="sr-only">{s.title}</h1>
            {stats && (
              <p className="st-figure" title={s.metricHints[metric]}>
                <b>{f.metric(metric, valueOf(stats.totals, metric))}</b> {s.said[metric]}
                <span>{compared()}</span>
              </p>
            )}
          </>
        )}
      </River>
      <ol className="adm-hours st-scale" aria-hidden>
        <Scale points={points} room={14} first={stats?.range === 1} />
      </ol>
      <ol className="adm-hours st-scale" data-narrow aria-hidden>
        <Scale points={points} room={5} first={stats?.range === 1} />
      </ol>
      <div className="st-controls">
        <Segmented<Metric> label={s.metricsLabel} value={metric} onChange={setMetric} options={METRICS.map((m) => ({ value: m, label: metricName[m] }))} />
        <Segmented
          label={s.rangeLabel}
          value={String(range)}
          onChange={(v) => setRange(Number(v) as StatsRange)}
          options={RANGES.map((r) => ({ value: String(r), label: s.ranges[String(r) as keyof typeof s.ranges], short: s.shortRanges[String(r) as keyof typeof s.shortRanges] }))}
        />
      </div>
      <Figures id={id} caption={metricName[metric]} heads={[stats?.range === 1 ? s.hour : stats?.range === 365 ? s.week : s.day, metricName[metric]]} rows={points.slice(0, last + 1).map((p, i) => [p.long, moments[i].said])} />
    </div>
  );

  return (
    <Page sky={sky}>
      <div className="st" data-stale={stale || undefined}>
        {filtered.length > 0 && (
          <div className="st-chips" aria-label={s.filtered}>
            {filtered.map((d) => (
              <button key={d} type="button" className="st-chip" onClick={() => unpick(d)} aria-label={fill(s.clearOne, { what: `${s.dims[d]} ${labelOf[d](filter[d]!)}` })}>
                <span className="st-chip-dim">{s.dims[d]}</span>
                <span className="st-chip-val">{labelOf[d](filter[d]!)}</span>
                <svg viewBox="0 0 12 12" aria-hidden>
                  <path d="M3 3l6 6M9 3l-6 6" />
                </svg>
              </button>
            ))}
            {filtered.length > 1 && (
              <button type="button" className="st-chip-clear" onClick={() => setFilter({})}>
                {s.clear}
              </button>
            )}
          </div>
        )}

        {stats && failed && <Notice tone="bad">{failed}</Notice>}
        {!stats ? (
          <Waiting error={failed} onRetry={() => (setFailed(""), setAgain((n) => n + 1))}>
            {s.loading}
          </Waiting>
        ) : (
          <>
            {empty && <p className="adm-quiet">{s.empty}</p>}
            {!empty && (
              <>
                <div className="st-row st-row-map">
                  <section className="st-part" aria-labelledby="st-map-t">
                    <h2 id="st-map-t" className="adm-h2">{s.map}</h2>
                    {stats.countries.length ? (
                      <>
                        <WorldMap
                          rows={stats.countries}
                          name={country}
                          fmt={f.count}
                          s={{ tipVisitors: s.tipVisitors, tipVisitorsOne: s.tipVisitorsOne, tipViews: s.tipViews, showOnly: s.showOnly }}
                          active={filter.country}
                          onPick={pick("country")}
                        />
                        <div className="st-mapranks">
                          <Ranked rows={stats.countries.slice(0, 3)} label={country} fmt={f.count} active={filter.country} onPick={pick("country")} head={s.visitors} title={s.countries} max={stats.countries[0]?.visitors} />
                          <Ranked rows={stats.countries.slice(3, 6)} label={country} fmt={f.count} active={filter.country} onPick={pick("country")} head={s.visitors} title={s.countries} max={stats.countries[0]?.visitors} />
                        </div>
                      </>
                    ) : (
                      <p className="adm-quiet">{s.mapNone}</p>
                    )}
                  </section>
                  <section className="st-part" aria-labelledby="st-live-t">
                    <h2 id="st-live-t" className="adm-h2 st-here">
                      {s.hereNow}
                      <i className="adm-boat" data-empty={stats.live ? undefined : ""} aria-hidden />
                      {f.count(stats.live)}
                    </h2>
                    <Live recent={stats.recent} now={updated} country={country} device={device} s={s} />
                  </section>
                </div>

                <div className="st-row">
                  <section className="st-part" aria-labelledby="st-src-t">
                    <header className="st-head">
                      <h2 id="st-src-t" className="adm-h2">{s.sources}</h2>
                    </header>
                    <Ranked
                      rows={stats.referrers}
                      label={source}
                      hint={(k) => (k ? k : s.directHint)}
                      fmt={f.count}
                      kind="source"
                      active={filter.ref}
                      onPick={pick("ref")}
                      head={s.visitors}
                      title={s.sources}
                    />
                  </section>
                  <section className="st-part" aria-labelledby="st-pages-t">
                    <header className="st-head">
                      <h2 id="st-pages-t" className="adm-h2">{s.pages}</h2>
                      <Segmented
                        label={s.pages}
                        value={pageTab}
                        onChange={setPageTab}
                        options={(["pages", "entries", "exits"] as const).map((v) => ({ value: v, label: s.pageTabs[v] }))}
                      />
                    </header>
                    <Ranked rows={pageRows} label={(k) => k} fmt={f.count} kind="page" active={filter.path} onPick={pick("path")} head={pageTab === "pages" ? s.visitors : s.visits} title={s.pageTabs[pageTab]} />
                  </section>
                </div>

                <div className="st-row">
                  <section className="st-part" aria-labelledby="st-tech-t">
                    <header className="st-head">
                      <h2 id="st-tech-t" className="adm-h2">{s.tech}</h2>
                      <Segmented
                        label={s.tech}
                        value={techTab}
                        onChange={setTechTab}
                        options={(["devices", "browsers", "systems", "languages"] as const).map((v) => ({ value: v, label: s.techTabs[v] }))}
                      />
                    </header>
                    <Ranked
                      rows={techRows}
                      label={labelOf[techDim[techTab]]}
                      fmt={f.count}
                      active={filter[techDim[techTab]]}
                      onPick={pick(techDim[techTab])}
                      head={s.visitors}
                      title={s.techTabs[techTab]}
                    />
                  </section>
                  {stats.range > 1 && (
                    <section className="st-part" aria-labelledby="st-when-t">
                      <header className="st-head">
                        <h2 id="st-when-t" className="adm-h2">{s.when}</h2>
                      </header>
                      <When week={stats.week} day={toulouse(now).day} fmt={f.count} s={s} />
                    </section>
                  )}
                </div>
              </>
            )}

            <footer className="st-foot">
              <p>{optedOut ? `${s.notCountedHere} ${s.notCounted}` : s.notCounted}</p>
              <p>
                {stats.since && <span>{fill(s.since, { date: longDate.format(new Date(`${stats.since}T12:00:00Z`)) })}</span>}
                {updated > 0 && <span>{fill(s.updated, { time: clock.format(updated) })}</span>}
              </p>
            </footer>
          </>
        )}
      </div>
    </Page>
  );
}

/** under the picture, a label wherever there's room for one: from the first, or counted back from the latest */
function Scale({ points, room, first }: { points: { key: string; label: string }[]; room: number; first?: boolean }) {
  const every = Math.ceil(points.length / room) || 1;
  const from = first ? 0 : (points.length - 1) % every;
  return points.map(
    (p, i) =>
      i % every === from && (
        <li key={p.key} style={{ left: `${((i + 0.5) / points.length) * 100}%` }}>
          {p.label}
        </li>
      ),
  );
}
