"use client";

import { useI18n } from "@/i18n/client";
import { loc } from "@/lib/content";
import { elliotsDay, type Day } from "@/lib/day";
import { readEstimate, clock } from "@/components/apps/contact/hours";
import { useAway, useStatus } from "../SiteData";
import { useNow } from "./util";

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/**
 * Elliot's day for this minute (see lib/day.ts), and the one sentence that
 * says it: where he probably is, and when a message sent now gets read.
 * null until mounted (times are the browser's to compute).
 */
export function useElliotsDay(playing: boolean): { day: Day; sentence: string } | null {
  const { t, lang } = useI18n();
  const d = t.shell.day;
  const status = useStatus();
  const away = useAway();
  const now = useNow("minute");
  if (!now) return null;
  const awayName = away ? (away.place ? loc(away.place.name, lang) : away.city) : undefined;
  const day = elliotsDay(status, { at: now, away, awayName, playing });

  const read = () => {
    const est = readEstimate(now, status);
    if (!est.readAt) return d.readLater;
    const time = clock(est.readAt, status.workHours.tz, lang);
    if (est.dayOffset === 0) return fill(d.readToday, { time });
    if (est.dayOffset === 1) return fill(d.readTomorrow, { time });
    const weekday = new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { weekday: "long", timeZone: status.workHours.tz }).format(est.readAt);
    return fill(d.readDay, { day: weekday, time });
  };

  const v = { time: day.time, start: day.start };
  const sentence =
    day.phase === "away"
      ? day.away?.countryside
        ? fill(d.countryside, v)
        : day.away?.time
        ? fill(d.away, { ...v, city: day.away.city, local: day.away.time })
        : fill(d.awayNoTime, { ...v, city: day.away?.city ?? "" })
      : day.phase === "desk"
        ? fill(day.bolt ? d.deskMusic : d.desk, v)
        : day.phase === "morning"
          ? fill(d.morning, v)
          : fill(d[day.phase], { ...v, read: read() });
  return { day, sentence };
}
