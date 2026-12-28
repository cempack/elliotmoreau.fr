"use client";

import { useMemo } from "react";
import { useI18n } from "@/i18n/client";
import { fill } from "./mail";
import { useAway, useStatus } from "@/components/os/SiteData";
import { clock, readEstimate } from "./hours";
import { readSentence } from "./levee";
import { useNow } from "./useNow";

/** the same, typed under a letter that has just left */
export function ReadTyped() {
  const { view } = useEstimate();
  return (
    <>
      <p>{view?.read ?? " "}</p>
      <p>{view?.reply}</p>
    </>
  );
}

function useEstimate() {
  const { t, lang } = useI18n();
  const w = t.contact.when;
  const status = useStatus();
  const away = useAway();
  const now = useNow(30_000);
  const tz = status.workHours.tz;
  const loc = lang === "fr" ? "fr-FR" : "en-GB";

  const view = useMemo(() => {
    if (!now) return null;
    const est = readEstimate(now, { ...status, away });
    const mine = Intl.DateTimeFormat().resolvedOptions().timeZone || tz;
    const longDate = (d: Date) => new Intl.DateTimeFormat(loc, { weekday: "long", day: "numeric", month: "long", timeZone: tz }).format(d);
    const read = readSentence(est, { lang, tz, mine, w });
    const n = Math.max(1, status.replyDays);
    const reply = est.replyBy ? fill(n === 1 ? w.replyOne : w.reply, { n, date: longDate(est.replyBy) }) : null;
    const nowClock = clock(now, tz, lang);
    const working = est.cells.some((c) => c > 0);
    const label = working ? fill(w.strip, { start: est.start, end: est.end, now: nowClock }) : fill(w.stripOff, { now: nowClock });
    return { est, read, reply, nowClock, label };
  }, [now, status, away, tz, lang, loc, w]);
  return { w, view };
}
