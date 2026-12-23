"use client";

import { useI18n } from "@/i18n/client";
import { cityFrame } from "@/components/os/wallpaper/city";
import { River } from "./River";
import { midnight, toulouse } from "./toulouse";

/** something that came in today, at its hour */
export type Arrival = { id: string; name: string; at: number; onOpen: () => void };

const DAY = 24 * 3_600_000;
/** more than this together, and one bigger boat carries them all */
const FLEET = 3;

type Box = { l: number; r: number; t: number; b: number };
const meet = (a: Box, b: Box, gap = 0) => a.l < b.r + gap && b.l < a.r + gap && a.t < b.b + gap && b.t < a.b + gap;

/** the bridge's deck and the water under it, down the picture, wherever this size puts them */
function levels(w: number, h: number) {
  const H = Math.ceil(h / 2);
  const { deck, Lf } = cityFrame(Math.ceil(w / 2), H);
  return { deck: Math.round((deck / H) * h), water: Math.round((Lf / H) * h) };
}

type Tag = { letter: Arrival; box: Box; stem: number; side: "start" | "end"; more: number };

/**
 * A flag for each letter, planted on the bridge at its hour: it flies to
 * the right of its pole or to the left, on the lowest row where it covers
 * neither another flag, another letter's pole nor the line of the present
 * hour. With no room left it joins the nearest one.
 */
function hang(letters: Arrival[], w: number, deck: number, narrow: boolean, line: number, taken: Box[]) {
  const height = narrow ? 40 : 44;
  const rows = [1, 2, 3].map((k) => deck - 20 - k * height - (k - 1) * 10);
  const all = [...letters].sort((a, b) => a.at - b.at).map((letter) => ({ letter, stem: Math.round((toulouse(letter.at).hour / 24) * w) }));
  const tags: Tag[] = [];
  for (const { letter, stem } of all) {
    const said = narrow ? letter.name.split(" ")[0] : letter.name;
    const width = Math.min(w - 24, 62 + said.length * 9 + (narrow ? 0 : 50));
    const places = rows.flatMap((t) =>
      (["start", "end"] as const)
        .map((side) => ({ side, box: { l: side === "start" ? stem - 1 : stem + 1 - width, r: side === "start" ? stem - 1 + width : stem + 1, t, b: t + height } }))
        .filter(({ box }) => box.l >= 6 && box.r <= w - 6),
    );
    const clear = ({ box }: { box: Box }) => !tags.some((x) => meet(box, x.box, 8)) && !taken.some((x) => meet(box, x, 4));
    // a pole runs from its flag down to the bridge: no flag hangs across another's pole
    const across = (x: number, b: Box) => x > b.l - 6 && x < b.r + 6;
    const offPoles = ({ box }: { box: Box }) =>
      !tags.some((o) => (across(o.stem, box) && box.b > o.box.t) || (across(stem, o.box) && o.box.b > box.t)) &&
      !all.some((o) => o.letter.at > letter.at && o.stem !== stem && across(o.stem, box));
    const offLine = ({ box }: { box: Box }) => box.r < line - 4 || box.l > line + 4;
    const open = places.filter(clear);
    const free = open.find((p) => offPoles(p) && offLine(p)) ?? open.find(offPoles) ?? open.find(({ box }) => box.t < Math.min(...tags.map((x) => x.box.t), Infinity));
    if (free) tags.push({ letter, ...free, stem, more: 0 });
    else {
      const near = tags.at(-1);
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
  bare,
}: {
  now: number;
  letters?: Arrival[];
  /** first visits by hour */
  arrivals?: number[];
  visitors?: number;
  onVisitors?: () => void;
  /** the sign-in: the whole page, and no hours under it */
  bare?: boolean;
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

  return (
    <div className="adm-day">
      <River from={from} to={from + DAY} tall={bare ? "page" : "day"} label={d.river}>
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
          const { deck, water } = levels(w, h);
          // (about 24px a letter, from the page's margin)
          const title: Box = { l: 0, r: narrow ? 0 : 36 + Math.max(weekday.length, date.length) * 24, t: 80, b: 172 };
          const tags = hang(letters, w, deck, narrow, x, [clock, title]);
          // as many hours to a mooring as it takes for two boats abreast
          const span = [1, 2, 3, 4].find((k) => (k / 24) * w >= (narrow ? 44 : 56)) ?? 6;
          const room = narrow ? 38 : 62;
          const boat = narrow ? { w: 13, h: 11 } : { w: 26, h: 22 };
          const moorings = Array.from({ length: Math.ceil(24 / span) }, (_, k) => {
            const n = (arrivals ?? []).slice(k * span, (k + 1) * span).reduce((a, b) => a + b, 0);
            // the hours we're in are still filling: their boats keep to this side of the line
            const end = Math.min((k + 1) * span, Math.max(hour, k * span + 0.2));
            return { k, n, x: (((k * span + end) / 2) / 24) * w };
          })
            .filter((m) => m.n > 0)
            .reduce<{ k: number; n: number; x: number }[]>((all, m) => {
              // a fleet takes room: whoever is that close sails with it
              const before = all.at(-1);
              if (before && Math.max(before.n, m.n) > FLEET && m.x - before.x < room) all[all.length - 1] = { k: before.k, n: before.n + m.n, x: (before.x * before.n + m.x * m.n) / (before.n + m.n) };
              else all.push(m);
              return all;
            }, []);
          return (
            <>
              <h1 className="adm-date">
                <span>{weekday}</span> <span>{date}</span>
              </h1>
              {moorings.map(({ k, n, x }) =>
                n > FLEET ? (
                  // wholly on this side of the line
                  <span key={k} className="adm-fleet" style={{ left: Math.round(Math.max(room / 2, line.x > x - room / 2 ? Math.min(x, line.x - room / 2) : x)), top: water - (narrow ? 4 : 6) }}>
                    <i className="adm-boat" />
                    <b>{n}</b>
                  </span>
                ) : (
                  // two abreast, and the third behind them
                  Array.from({ length: n }, (_, i) => (
                    <i
                      key={`${k}-${i}`}
                      className="adm-boat"
                      style={{
                        left: Math.max(2, Math.round(x - boat.w / 2 + (n === 1 ? 0 : i === 2 ? 2 : (i ? 1 : -1) * (boat.w / 2 + 1)))),
                        top: water + 4 + ((k * 7) % 3) * 2 + (i === 2 ? boat.h - 2 : i === 1 ? 3 : 0),
                      }}
                    />
                  ))
                ),
              )}
              {tags.map((g) => (
                <i key={g.letter.id} className="adm-stem" style={{ left: g.stem - 1, top: g.box.t, height: deck - g.box.t + 2 }} />
              ))}
              <div className="adm-line" data-under={under || undefined} data-flip={flip || undefined} style={{ left: Math.round(line.x), top: under ? line.top : undefined }}>
                <time dateTime={time}>{time}</time>
              </div>
              {tags.map((g) => (
                <button
                  key={g.letter.id}
                  type="button"
                  className="adm-hung"
                  data-side={g.side}
                  style={{ ...(g.side === "start" ? { left: g.box.l } : { right: w - g.box.r }), top: g.box.t, maxWidth: w - 24 }}
                  onClick={g.letter.onOpen}
                  aria-label={say(d.letterAt, { name: g.letter.name, time: toulouse(g.letter.at).time })}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/desk/letter.png" alt="" width={33} height={33} />
                  <b>{narrow ? g.letter.name.split(" ")[0] : g.letter.name}</b>
                  {g.more > 0 ? <span>+{g.more}</span> : !narrow && <span>{toulouse(g.letter.at).time}</span>}
                </button>
              ))}
              {arrivals && (
                <button type="button" className="adm-count" onClick={onVisitors}>
                  <i className="adm-boat" />
                  <b aria-hidden>{new Intl.NumberFormat(locale).format(visitors)}</b>
                  <span className="sr-only">{visitors === 1 ? d.visitor : say(d.visitors, { n: visitors })}</span>
                </button>
              )}
            </>
          );
        }}
      </River>
      {!bare && <Hours />}
    </div>
  );
}

/** the hours, under a picture that is a day long */
export function Hours() {
  return (
    <ol className="adm-hours" aria-hidden>
      {[3, 6, 9, 12, 15, 18, 21].map((h) => (
        <li key={h} style={{ left: `${(h / 24) * 100}%` }}>
          {String(h).padStart(2, "0")}:00
        </li>
      ))}
    </ol>
  );
}
