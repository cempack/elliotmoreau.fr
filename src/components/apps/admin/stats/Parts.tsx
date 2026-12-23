"use client";

import { useCallback, useId, useState } from "react";
import type { StatsRecent, StatsRow } from "../api";
import { Hours } from "../sky/Day";
import { River } from "../sky/River";
import { Tide } from "../sky/Tide";
import { midnight } from "../sky/toulouse";
import { sourceHost, sourceName } from "./data";

const DAY = 86_400_000;

/* ───────────── when they come ───────────── */

/**
 * Visitors by the hour of the day (Toulouse time): the river across a
 * whole day, each hour in its own light, as high as the visitors it brings.
 */
export function When({ week, day, fmt, s }: { week: number[]; day: string; fmt: (n: number) => string; s: { when: string; hour: string; visitors: string } }) {
  const id = useId();
  const from = midnight(day);
  const light = useCallback((u: number) => from + u * DAY, [from]);
  const hours = Array.from({ length: 24 }, (_, h) => week.reduce((a, v, i) => (i % 24 === h ? a + v : a), 0));
  const moments = hours.map((v, h) => ({ key: String(h), value: v, said: fmt(v), when: `${String(h).padStart(2, "0")}:00` }));
  return (
    <div>
      <River from={from} to={from + DAY} tall="part">
        {({ w, h }) => <Tide w={w} h={h} moments={moments} rest={hours.indexOf(Math.max(...hours))} light={light} label={s.when} describedBy={id} />}
      </River>
      <Hours />
      <Figures id={id} caption={s.when} heads={[s.hour, s.visitors]} rows={moments.map((m) => [m.when, m.said])} />
    </div>
  );
}

/** the figures behind a picture, for screen readers */
export function Figures({ id, caption, heads, rows }: { id: string; caption: string; heads: string[]; rows: string[][] }) {
  return (
    <table id={id} className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {heads.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([when, ...said]) => (
          <tr key={when}>
            <th scope="row">{when}</th>
            {said.map((v, i) => (
              <td key={i}>{v}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ───────────── ranked lists ───────────── */

/** a source's little icon: its site's own (through the panel's icon route), or a glyph for Direct and the unknown */
export function SourceIcon({ source }: { source: string }) {
  const host = sourceHost(source);
  const [broken, setBroken] = useState(false);
  if (!host || broken)
    return (
      <svg className="st-icon st-icon-glyph" viewBox="0 0 16 16" aria-hidden>
        {source ? (
          // a link
          <path d="M6.5 9.5l3-3M7 4.5l1.2-1.2a2.5 2.5 0 013.5 3.5L10.5 8M9 11.5l-1.2 1.2a2.5 2.5 0 01-3.5-3.5L5.5 8" />
        ) : (
          // straight in: an arrow
          <path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" />
        )}
      </svg>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="st-icon" src={`/api/admin/icon?host=${encodeURIComponent(host)}`} alt="" width={16} height={16} loading="lazy" onError={() => setBroken(true)} />;
}

export type RankKind = "page" | "source" | "plain";

/**
 * A ranked list: each row its label, water for its share of the first
 * row, and its count. Rows are buttons: one shows only that page, source,
 * country…; the row that's already the filter is marked and lifts it.
 */
export function Ranked({
  rows,
  label,
  fmt,
  kind = "plain",
  active,
  onPick,
  head,
  title,
  hint,
  limit = 9,
  max: top,
}: {
  rows: StatsRow[];
  label: (key: string) => string;
  fmt: (n: number) => string;
  kind?: RankKind;
  active?: string;
  onPick?: (key: string) => void;
  head: string;
  title: string;
  hint?: (key: string) => string | undefined;
  limit?: number;
  /** the share's 100 % (a list split in two keeps the first one's) */
  max?: number;
}) {
  const max = Math.max(1, top ?? 0, ...rows.map((r) => r.visitors));
  return (
    <table className="st-rank" data-kind={kind}>
      <caption className="sr-only">{title}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">{title}</th>
          <th scope="col">{head}</th>
        </tr>
      </thead>
      <tbody>
        {rows.slice(0, limit).map((r) => (
          <tr key={r.key || "_"} style={{ "--w": `${Math.max(2, (r.visitors / max) * 100)}%` } as React.CSSProperties} data-on={active === r.key || undefined}>
            <th scope="row">
              <button type="button" className="st-rank-btn" onClick={() => onPick?.(r.key)} title={hint?.(r.key)} aria-pressed={active === r.key}>
                {kind === "source" && <SourceIcon source={r.key} />}
                <span className="st-rank-label">{label(r.key)}</span>
              </button>
            </th>
            <td className="st-rank-n">
              {fmt(r.visitors)}
              {onPick && (
                <svg className="st-rank-cue" viewBox="0 0 16 16" aria-hidden>
                  {/* a funnel: only this one; a cross: all of them again */}
                  <path d={active === r.key ? "M4 4l8 8M12 4l-8 8" : "M2.5 3.5h11L9.5 8.5v4l-3 1.5V8.5Z"} />
                </svg>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ───────────── right now ───────────── */

type LiveStrings = { recentNone: string; ago: { now: string; min: string }; from: string };

/**
 * The last half hour's pages as they were opened, newest first: when,
 * which page, from where, on what, and where that visit came from.
 */
export function Live({
  recent,
  now,
  country,
  device,
  s,
}: {
  recent: StatsRecent[];
  now: number;
  country: (code: string) => string;
  device: (d: string) => string;
  s: LiveStrings;
}) {
  const ago = (t: number) => {
    const m = Math.floor((now - t) / 60_000);
    return m < 1 ? s.ago.now : s.ago.min.replace("{n}", String(m));
  };
  return (
    <>
      {recent.length ? (
        <ol className="st-feed">
          {recent.slice(0, 6).map((r, i) => (
            <li key={`${r.at}-${i}`}>
              <span className="st-feed-when">{ago(r.at)}</span>
              <span className="st-feed-what">
                <span className="st-feed-path">{r.path}</span>
                <span className="st-feed-meta">
                  {[r.country ? country(r.country) : null, device(r.device), r.ref ? s.from.replace("{source}", sourceName(r.ref)) : null].filter(Boolean).join(", ")}
                </span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="adm-quiet">{s.recentNone}</p>
      )}
    </>
  );
}
