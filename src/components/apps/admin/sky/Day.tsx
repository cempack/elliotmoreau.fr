"use client";

import { useI18n } from "@/i18n/client";
import { River } from "./River";
import { midnight, toulouse } from "./toulouse";

/** something that came in today, at its hour */
export type Arrival = { id: string; name: string; at: number; onOpen: () => void };

const DAY = 24 * 3_600_000;
/** where the water starts, down the picture (the city's own proportions) */
const WATER = 0.775;
/** how many boats one hour can hold, and what one can stand for */
const ROOM = { wide: 8, narrow: 6 };
const LOADS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

type Box = { l: number; r: number; t: number; b: number };
const meet = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;

/** as many rows as fit under the date: the lowest that's free takes the letter; with none free it joins the one in its way */
function hang(letters: Arrival[], w: number, h: number, narrow: boolean, taken: Box[]) {
  const height = narrow ? 40 : 44;
  const rows = narrow ? [0.57, 0.45, 0.33] : [0.625, 0.505, 0.385];
  const tags: { letter: Arrival; box: Box; stem: number; more: number }[] = [];
  for (const letter of [...letters].sort((a, b) => a.at - b.at)) {
    const stem = (toulouse(letter.at).hour / 24) * w;
    const said = narrow ? letter.name.split(" ")[0] : letter.name;
    const width = Math.min(w - 24, 62 + said.length * 9 + (narrow ? 0 : 50));
    const l = Math.round(stem + width > w - 12 ? Math.max(12, Math.min(stem - width + 2, w - 12 - width)) : stem);
    const at = rows.map((r) => ({ l, r: l + width, t: Math.round(r * h), b: Math.round(r * h) + height }));
    const free = at.find((b) => !tags.some((x) => meet(b, { ...x.box, l: x.box.l - 8, r: x.box.r + 8 })) && !taken.some((x) => meet(b, x)));
    if (free) tags.push({ letter, box: free, stem, more: 0 });
    else {
      const near = tags.findLast((x) => meet(at[0], x.box)) ?? tags.at(-1);
      if (near) near.more++;
    }
  }
  return tags;
}

/**
 * Today, as the river sees it: midnight at the left bank, midnight at the
 * right, every column in the light of its own hour. The line is now; the
 * letters hang at the hour they came, and each visitor is a paper boat.
 */
export function Day({
  now,
  letters = [],
  arrivals,
  visitors = 0,
  onVisitors,
}: {
  now: number;
  letters?: Arrival[];
  /** first visits by hour */
  arrivals?: number[];
  visitors?: number;
  onVisitors?: () => void;
}) {
  const { t, lang } = useI18n();
  const d = t.admin.day;
  const { day, time, hour } = toulouse(now);
  const from = midnight(day);
  const locale = lang === "fr" ? "fr-FR" : "en-GB";
  const noon = new Date(`${day}T12:00:00Z`);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(noon);
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(noon);
  const say = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));

  const busiest = Math.max(0, ...(arrivals ?? []));
  const load = (room: number) => LOADS.find((n) => busiest / n <= room) ?? LOADS[LOADS.length - 1];

  return (
    <div className="adm-day">
      <River from={from} to={from + DAY} tall="day" label={d.river}>
        {({ w, h }) => {
          const narrow = w < 700;
          const x = (hour / 24) * w;
          // the date stands at the left until six; then the line starts under it
          const under = narrow || x < 360;
          const flip = x > w - (narrow ? 90 : 170);
          const line = { x, top: under ? (narrow ? 104 : 196) : 0 };
          const clock: Box = under
            ? { l: flip ? x - 70 : x, r: flip ? x : x + 70, t: line.top, b: line.top + 26 }
            : { l: flip ? x - 136 : x, r: flip ? x : x + 136, t: 84, b: 134 };
          const water = Math.round(h * WATER);
          const tags = hang(letters, w, h, narrow, [clock]);
          const room = narrow ? ROOM.narrow : ROOM.wide;
          const each = load(room);
          const boat = narrow ? { h: 11, gap: 12, across: 1 } : { h: 22, gap: 22, across: 2 };
          return (
            <>
              <h1 className="adm-date">
                <span>{weekday}</span> <span>{date}</span>
              </h1>
              {arrivals?.map((n, H) => {
                if (!n) return null;
                const boats = Math.max(1, Math.min(room, Math.round(n / each)));
                // the hour we're in is still filling: its boats keep to one side of the line
                const across = H === Math.floor(hour) || w / 24 < 58 ? 1 : boat.across;
                const gap = Math.min(boat.gap, (h - water - boat.h - 2) / Math.max(1, Math.ceil(boats / across) - 1));
                return Array.from({ length: boats }, (_, i) => {
                  const row = Math.floor(i / across);
                  return (
                    <i
                      key={`${H}-${i}`}
                      className="adm-boat"
                      style={{ left: Math.round((H / 24) * w + 2 + (i % across) * 28 + (across > 1 && row % 2 ? 4 : 0)), top: Math.round(water + row * gap) }}
                    />
                  );
                });
              })}
              {tags.map((g) => (
                <i key={g.letter.id} className="adm-stem" style={{ left: Math.round(g.stem), top: g.box.b, height: Math.max(0, water - g.box.b + 6) }} />
              ))}
              <div className="adm-line" data-under={under || undefined} data-flip={flip || undefined} style={{ left: Math.round(line.x), top: under ? line.top : undefined }}>
                <time dateTime={time}>{time}</time>
              </div>
              {tags.map((g) => (
                <button
                  key={g.letter.id}
                  type="button"
                  className="adm-hung"
                  style={{ left: g.box.l, top: g.box.t, maxWidth: w - 24 }}
                  onClick={g.letter.onOpen}
                  aria-label={say(d.letterAt, { name: g.letter.name, time: toulouse(g.letter.at).time })}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/desk/letter.png" alt="" width={33} height={33} />
                  <b>{narrow ? g.letter.name.split(" ")[0] : g.letter.name}</b>
                  {g.more > 0 ? <span>+{g.more}</span> : !narrow && <span>{toulouse(g.letter.at).time}</span>}
                </button>
              ))}
              {!narrow && arrivals && (
                <button type="button" className="adm-count" onClick={onVisitors}>
                  {/* one boat is one visitor, or as many as it says */}
                  <i className="adm-boat" />
                  {each > 1 && <span aria-hidden>× {each}</span>}
                  <b aria-hidden>{new Intl.NumberFormat(locale).format(visitors)}</b>
                  <span className="sr-only">{visitors === 1 ? d.visitor : say(d.visitors, { n: visitors })}</span>
                </button>
              )}
            </>
          );
        }}
      </River>
      <ol className="adm-hours" aria-hidden>
        {[3, 6, 9, 12, 15, 18, 21].map((h) => (
          <li key={h} style={{ left: `${(h / 24) * 100}%` }}>
            {String(h).padStart(2, "0")}:00
          </li>
        ))}
      </ol>
    </div>
  );
}
