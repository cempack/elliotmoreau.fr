"use client";

import "../menubar-panels.css";

import { useI18n } from "@/i18n/client";
import { timeAgo } from "@/lib/format";
import { useSiteData } from "../SiteData";
import type { Music } from "./Music";
import { useElliotsDay } from "./day";
import { fill, fmtLongDate, fmtShortDate, useNow } from "./util";

/** Menu bar face: "Sat 10 Oct  14:32", Toulouse time. */
export function ClockTrigger({ time }: { time: string | null }) {
  const { lang } = useI18n();
  const now = useNow("minute");
  return (
    <>
      <span className="os-menubar-date" suppressHydrationWarning>
        {now ? fmtShortDate(now, lang) : " "}
      </span>
      <time className="os-menubar-time tabular" suppressHydrationWarning>
        {time ?? "--:--"}
      </time>
    </>
  );
}

type Note = {
  id: string;
  art: string;
  when: string;
  at: number;
  title: string;
  sub: string;
  href: string;
};

/** the latest of each: what's playing, the last push, the last post */
function useNotes(music: Music, nowMs: number | null): Note[] {
  const { t, lang } = useI18n();
  const { posts, activity } = useSiteData();
  const n = t.shell.notifications;
  const out: Note[] = [];
  const { track, playing } = music;
  if (track) {
    out.push({
      id: "music",
      art: "tape",
      when: playing
        ? t.shell.player.nowPlaying
        : track.playedAt
          ? timeAgo(track.playedAt, lang)
          : t.shell.player.lastPlayed,
      at: playing ? (nowMs ?? 0) : track.playedAt ? new Date(track.playedAt).getTime() : 0,
      title: track.title,
      sub: track.artist,
      href: track.url,
    });
  }
  if (activity) {
    out.push({
      id: "push",
      art: "crt",
      when: timeAgo(activity.createdAt, lang),
      at: new Date(activity.createdAt).getTime(),
      title: activity.message,
      sub: fill(n.pushedTo, { repo: activity.repo }),
      href: activity.repoUrl,
    });
  }
  const post = posts[0];
  if (post) {
    out.push({
      id: "post",
      art: "books",
      when: timeAgo(post.published_at, lang),
      at: new Date(post.published_at).getTime(),
      title: post.title,
      sub: n.newPost,
      href: post.url,
    });
  }
  return out.sort((a, b) => b.at - a.at);
}

function Feed({ music, nowMs }: { music: Music; nowMs: number | null }) {
  const { t } = useI18n();
  const notes = useNotes(music, nowMs);
  if (!notes.length) return <p className="os-menubar-feed-empty">{t.shell.notifications.empty}</p>;
  return (
    <ul className="os-menubar-feed-list" aria-label={t.shell.notifications.feed}>
      {notes.map((note) => (
        <li key={note.id}>
          <a className="os-menubar-note" href={note.href} target="_blank" rel="noopener noreferrer">
            <span
              className="os-menubar-note-icon"
              style={{ backgroundImage: `url(/desk/${note.art}.png)` }}
              aria-hidden
            />
            <span className="os-menubar-note-main">
              <span className="os-menubar-note-title">{note.title}</span>
              <span className="os-menubar-note-sub">{note.sub}</span>
            </span>
            <span className="os-menubar-note-when">{note.when}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Today, in a few lines: the date, where Elliot's day is at, and the latest of what he plays, pushes and writes. */
export function NotificationPanel({ music }: { music: Music }) {
  const { lang } = useI18n();
  const now = useNow("minute");
  const elliot = useElliotsDay(music.playing);
  return (
    <div className="os-menubar-nc">
      <header className="os-menubar-nc-head">
        <h2 className="os-menubar-nc-date">{now ? fmtLongDate(now, lang) : " "}</h2>
        {elliot && <p className="os-menubar-nc-day">{elliot.sentence}</p>}
      </header>
      {now && <Week now={now} lang={lang} />}
      <Feed music={music} nowMs={now ? now.getTime() : null} />
    </div>
  );
}

/** Use a calendar date in Toulouse even if the visitor is in another time zone. */
function Week({ now, lang }: { now: Date; lang: string }) {
  const date = new Date(now.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }) + "T12:00:00Z");
  const current = (date.getUTCDay() + 6) % 7;
  const weekday = new Intl.DateTimeFormat(lang, { weekday: "short", timeZone: "UTC" });
  return (
    <ol className="os-week" aria-hidden>
      {Array.from({ length: 7 }, (_, i) => {
        const d = new Date(date.getTime() + (i - current) * 86400000);
        return (
          <li key={i} data-today={i === current || undefined}>
            {weekday.format(d).replace(".", "")}
            <b>{d.getUTCDate()}</b>
          </li>
        );
      })}
    </ol>
  );
}
