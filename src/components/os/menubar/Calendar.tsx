"use client";

import "../menubar-panels.css";
import { useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useReduced } from "@/hooks/env";
import { timeAgo } from "@/lib/format";
import { useSound } from "@/lib/sound";
import { fmtHour, moonPhase, sunDay } from "@/lib/sun";
import { useSiteData } from "../SiteData";
import { useWeather } from "../weather";
import { useElliotsDay } from "./day";
import { Knob } from "./Panel";
import { SkyPicture } from "./sky-pictures";
import type { Music } from "./triggers";
import { fill, PARIS_TZ, useNow } from "./util";

const DAY = 86_400_000;
/** how many sheets can be torn off before it starts again at today */
const AHEAD = 6;

/** noon, `n` days after today in Toulouse, whatever the visitor's own zone */
const noon = (now: Date, n: number) => new Date(Date.parse(`${now.toLocaleDateString("sv-SE", { timeZone: PARIS_TZ })}T11:00:00Z`) + n * DAY);

const dayOfYear = (d: Date) => Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / DAY);
const daysIn = (y: number) => dayOfYear(new Date(Date.UTC(y, 11, 31, 11)));

/** the moon as it will be that night, one unit per pixel */
function Moon({ phase }: { phase: number }) {
  const k = Math.cos(2 * Math.PI * phase);
  let lit = "";
  let dark = "";
  for (let y = -5; y <= 5; y++) {
    const half = Math.sqrt(Math.max(0, 5.4 * 5.4 - y * y));
    for (let x = -5; x <= 5; x++) {
      if (Math.abs(x) > half) continue;
      const p = `M${x + 6} ${y + 6}h1v1h-1z`;
      if (phase < 0.5 ? x > k * half : x < -k * half) lit += p;
      else dark += p;
    }
  }
  return (
    <svg width="26" height="26" viewBox="0 0 13 13" shapeRendering="crispEdges" aria-hidden>
      <path fill="#2e2130" d={dark} />
      <path fill="#e9b04c" d={lit} />
      {lit && <path fill="#ffe6a6" opacity="0.7" d={lit} transform="translate(0 -.2)" />}
    </svg>
  );
}

function Sheet({ date, n, sentence }: { date: Date; n: number; sentence?: string }) {
  const { t, lang } = useI18n();
  const c = t.shell.calendar;
  const { weather, kind } = useWeather();
  const intl = lang === "fr" ? "fr-FR" : "en-GB";
  const sun = sunDay(date);
  const moon = moonPhase(new Date(date.getTime() + DAY / 2));
  const light = sun.sunset != null && sun.sunrise != null ? Math.round((sun.sunset - sun.sunrise) * 60) : null;
  return (
    <>
      <div className="cal-head">
        <b>{new Intl.DateTimeFormat(intl, { weekday: "long", timeZone: PARIS_TZ }).format(date)}</b>
        <span>
          {dayOfYear(date)}/{daysIn(date.getUTCFullYear())}
        </span>
      </div>
      <div className="cal-day">
        <span className="cal-num k-pixel" data-sunday={date.getUTCDay() === 0 || undefined}>
          {date.getUTCDate()}
        </span>
        <dl className="cal-facts">
          {n === 0 && weather && (
            <div>
              <dt className="sr-only">{c.weather}</dt>
              <span className="cal-sky">
                <SkyPicture />
              </span>
              <dd>
                {weather.temp}°, {c.kinds[kind]}
              </dd>
            </div>
          )}
          {sun.sunrise != null && sun.sunset != null && (
            <div>
              <dt className="sr-only">{c.sun}</dt>
              <svg width="26" height="26" viewBox="0 0 13 13" shapeRendering="crispEdges" aria-hidden>
                <path fill="#c23a24" d="M6 0h1v2H6zM1 2h1v1H1zM11 2h1v1h-1zM4 4h5v1h1v3H3V5h1zM0 7h2v1H0zM11 7h2v1h-2z" />
                <path fill="#2e2130" d="M0 9h13v1H0zM3 11h7v1H3z" />
              </svg>
              <dd>
                {fmtHour(sun.sunrise)}–{fmtHour(sun.sunset)}
                {light != null && <small>{fill(c.light, { h: Math.floor(light / 60), m: String(light % 60).padStart(2, "0") })}</small>}
              </dd>
            </div>
          )}
          <div>
            <dt className="sr-only">{c.moon}</dt>
            <Moon phase={moon} />
            <dd>{c.moons[Math.round(moon * 8) % 8]}</dd>
          </div>
        </dl>
      </div>
      <p className="cal-note">{n === 0 ? sentence : n === 1 ? c.tomorrow : fill(c.inDays, { n })}</p>
    </>
  );
}

/** the latest of each: the song, the last push, the last post */
function useLately(music: Music) {
  const { t, lang } = useI18n();
  const { posts, activity } = useSiteData();
  const s = t.shell;
  const { track, playing } = music;
  const post = posts[0];
  const out: { art: string; at: number; title: string; sub: string; href: string }[] = [];
  if (track)
    out.push({
      art: "tape",
      at: playing ? Infinity : track.playedAt ? Date.parse(track.playedAt) : 0,
      title: track.title,
      sub: playing ? s.player.nowPlaying : track.playedAt ? `${s.player.lastPlayed}, ${timeAgo(track.playedAt, lang)}` : s.player.lastPlayed,
      href: track.url,
    });
  if (activity)
    out.push({
      art: "crt",
      at: Date.parse(activity.createdAt),
      title: activity.message,
      sub: `${fill(s.notifications.pushedTo, { repo: activity.repo })}, ${timeAgo(activity.createdAt, lang)}`,
      href: activity.repoUrl,
    });
  if (post)
    out.push({
      art: "books",
      at: Date.parse(post.published_at),
      title: post.title,
      sub: `${s.notifications.newPost}, ${timeAgo(post.published_at, lang)}`,
      href: post.url,
    });
  return out.sort((a, b) => b.at - a.at);
}

/**
 * The day, as a tear-off wall calendar: today's sheet with the real weather,
 * sun and moon over Toulouse and where Elliot's day is at. Tear it off (its
 * corner, or pull the number down) and the next day is under it. What's new
 * is pinned to the card behind.
 */
export function Calendar({ music }: { music: Music }) {
  const { t, lang } = useI18n();
  const c = t.shell.calendar;
  const { blip } = useSound();
  const reduced = useReduced();
  const now = useNow("minute");
  const elliot = useElliotsDay(music.playing);
  const lately = useLately(music);
  const [n, setN] = useState(0);
  const [fell, setFell] = useState<number | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const pull = useRef<{ id: number; y: number } | null>(null);

  if (!now) return <div className="cal" />;
  const date = noon(now, n);
  const title = new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { month: "long", year: "numeric", timeZone: PARIS_TZ }).format(date);

  const tear = () => {
    blip("fold");
    if (!reduced) setFell(n);
    setN(n === AHEAD ? 0 : n + 1);
  };
  const give = (y: number) => {
    if (sheet.current) sheet.current.style.transform = y ? `translateY(${Math.min(y, 90) * 0.18}px) rotate(${Math.min(y, 90) * 0.012}deg)` : "";
  };

  return (
    <div className="cal">
      <div className="cal-top k-enamel">
        <i aria-hidden />
        <h2>{title}</h2>
        <i aria-hidden />
        <Knob />
      </div>
      <div className="cal-pad">
        <div className="cal-sheet k-paper" key={n} ref={sheet} aria-live="polite">
          <div
            data-no-push
            className="cal-grip"
            onPointerDown={(e) => {
              pull.current = { id: e.pointerId, y: e.clientY };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (pull.current?.id !== e.pointerId) return;
              const dy = Math.max(0, e.clientY - pull.current.y);
              give(dy);
              if (dy < 80) return;
              pull.current = null;
              tear();
            }}
            onPointerUp={() => {
              pull.current = null;
              give(0);
            }}
            onPointerCancel={() => {
              pull.current = null;
              give(0);
            }}
          >
            <Sheet date={date} n={n} sentence={elliot?.sentence} />
          </div>
          {n > 0 && (
            <button type="button" className="cal-back k-key" onClick={() => (blip("page"), setN(0))}>
              {c.back}
            </button>
          )}
          <button type="button" className="cal-corner" onClick={tear}>
            <span>{c.tear}</span>
          </button>
        </div>
        {fell != null && (
          <div className="cal-sheet cal-fell k-paper" key={`f${fell}`} aria-hidden inert onAnimationEnd={() => setFell(null)}>
            <div className="cal-grip">
              <Sheet date={noon(now, fell)} n={fell} sentence={elliot?.sentence} />
            </div>
          </div>
        )}
      </div>
      {lately.length > 0 && (
        <ul className="cal-lately" aria-label={t.shell.notifications.feed}>
          {lately.map((x) => (
            <li key={x.art}>
              <a href={x.href} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/desk/${x.art}.png`} width={36} height={36} alt="" />
                <span>
                  <b>{x.title}</b>
                  <small>{x.sub}</small>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
