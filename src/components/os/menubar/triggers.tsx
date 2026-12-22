"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import type { SpotifyStatus, TrackInfo } from "@/lib/spotify";
import type { Day } from "@/lib/day";
import { useWeather } from "../weather";
import { PixelEq } from "./glyphs";
import { SkyPicture } from "./sky-pictures";
import { fmtShortDate, useNow } from "./util";

export type Music = { status: SpotifyStatus | null; track: TrackInfo | null; playing: boolean };

/** One card of the flip clock. When its number changes the old top half falls, and the new lower half lands on it. */
function Flap({ value }: { value: string }) {
  const [pair, setPair] = useState({ now: value, was: value });
  if (pair.now !== value) setPair({ now: value, was: pair.now });
  const turning = pair.was !== pair.now && !pair.was.includes("-");
  return (
    <span className="flap" data-n={turning ? pair.was : value}>
      <span className="flap-half">{value}</span>
      <span className="flap-half flap-half--low">{turning ? pair.was : value}</span>
      {turning && (
        <span key={value} className="flap-turn">
          <span className="flap-half">{pair.was}</span>
          <span className="flap-half flap-half--low">{value}</span>
        </span>
      )}
    </span>
  );
}

/** The clock on the beam: the sky over Toulouse in a brass porthole, the hour on flip cards, the date printed beside it. */
export function ClockFace({ time, day }: { time: string | null; day?: Day | null }) {
  const { lang, t } = useI18n();
  const now = useNow("minute");
  const { weather } = useWeather();
  const [h, m] = (time ?? "--:--").split(":");
  return (
    <>
      <span className="beam-sky" aria-hidden>
        <SkyPicture />
      </span>
      {weather && <span className="beam-temp">{weather.temp}°</span>}
      <time className="beam-clock" suppressHydrationWarning>
        <Flap value={h} />
        <Flap value={m} />
      </time>
      {day?.away ? (
        // travelling: the other city's hour, where the date was
        <span className="beam-date">
          {day.away.city}
          {day.away.time && ` ${day.away.time}`}
          <span className="sr-only"> {t.shell.day.awayChip}</span>
        </span>
      ) : (
        <span className="beam-date" suppressHydrationWarning>
          {now ? fmtShortDate(now, lang) : " "}
        </span>
      )}
    </>
  );
}

/** The radio's little display: the song, and its levels while it plays. On a narrow screen, a cassette. */
export function MusicFace({ music }: { music: Music }) {
  const { t } = useI18n();
  const { track, playing } = music;
  return (
    <>
      <span className="beam-radio k-screen">
        <PixelEq playing={playing} />
        <span>{track ? track.title : t.shell.music.offline}</span>
      </span>
      <svg className="beam-tape" width="30" height="22" viewBox="0 0 30 22" shapeRendering="crispEdges" aria-hidden>
        <path fill="#1d1214" d="M1 0h28v1h1v20h-1v1H1v-1H0V1h1z" />
        <path fill="#4a383a" d="M1 1h28v2H1z" />
        <path fill="#f8edd3" d="M3 4h24v11H3z" />
        <path fill="#c23a24" d="M3 4h24v3H3z" />
        <path fill="#1d1214" d="M7 8h16v5H7z" />
        <path fill="#f8edd3" d="M8 9h3v3H8zM19 9h3v3h-3z" />
        <path fill="#1d1214" d="M9 10h1v1H9zM20 10h1v1h-1z" />
        <path fill="#4a383a" d="M7 17h16v5H7z" />
        <path fill="#1d1214" d="M9 19h2v2H9zM19 19h2v2h-2z" />
      </svg>
    </>
  );
}

/** Two brass toggles on a cream plate. */
export function SwitchFace() {
  return (
    <svg width="30" height="26" viewBox="0 0 30 26" shapeRendering="crispEdges" aria-hidden>
      <path fill="#3a201a" d="M1 0h28v1h1v24h-1v1H1v-1H0V1h1z" />
      <path fill="#f3e4c2" d="M1 1h28v24H1z" />
      <path fill="#fffaf0" d="M1 1h28v1H1z" />
      <path fill="#c9b184" d="M1 24h28v1H1z" />
      <path fill="#1d1214" d="M6 6h6v14H6zM18 6h6v14h-6z" />
      <path fill="#8a5f1f" d="M7 4h4v9H7zM19 13h4v9h-4z" />
      <path fill="#ffe6a6" d="M8 4h2v8H8zM20 14h2v8h-2z" />
    </svg>
  );
}

/** A reading glass: brass rim, wooden handle. */
export function LoupeFace() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" shapeRendering="crispEdges" aria-hidden>
      <path fill="#2a1512" d="M6 0h8v1h3v2h2v3h1v8h-1v2h2v1h1v1h1v1h1v1h1v1h1v3h-1v1h-1v1h-3v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-2h-2v1H6v-1H3v-2H1v-3H0V6h1V3h2V1h3z" />
      <path fill="#d9a94e" d="M6 1h8v1h2v2h2v3h1v6h-1v3h-2v2h-2v1H6v-1H4v-2H2v-3H1V7h1V4h2V2h2z" />
      <path fill="#ffe6a6" d="M6 1h8v1H6zM4 2h2v2H4zM2 4h2v3H2zM1 7h1v4H1z" />
      <path fill="#bfe0dc" d="M7 4h6v1h2v2h1v6h-1v2h-2v1H7v-1H5v-2H4V7h1V5h2z" />
      <path fill="#f4fffb" d="M7 5h4v1H8v1H7v2H6v2H5V7h1V6h1z" />
      <path fill="#c23a24" d="M18 17h2v1h1v1h1v1h1v1h1v2h-2v1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h2z" />
      <path fill="#ff9b7d" d="M18 17h2v1h1v1h1v1h1v1h-1v-1h-1v-1h-1v-1h-2z" />
    </svg>
  );
}
