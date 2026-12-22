"use client";

import { useSky, type SkyPhase } from "../sky";
import { useWeather } from "../weather";

const SUN =
  "M8 4h6v1h2v2h2v6h-2v2h-2v1H8v-1H6v-2H4V7h2V5h2z";
const MOON = "M8 3h5v2h-2v2H9v5h2v2h2v1h4v2h-3v1H9v-1H7v-1H5v-2H4V7h1V5h1V4h2z";

/** the colours of the hour behind glass: high, low, and what crosses it */
export const SKY_COLOURS: Record<SkyPhase, [high: string, low: string, disc: string]> = {
  dawn: ["#8fb1cf", "#ffc9a0", "#ffe194"],
  day: ["#4f9fd0", "#bfe4ea", "#ffe194"],
  dusk: ["#6a5590", "#ff9a63", "#ffc070"],
  night: ["#141c3a", "#33406e", "#fff0c4"],
};

/** The sky over Toulouse now, 22 pixels across: the hour's colours, sun or moon, and today's real weather over it. */
export function SkyPicture() {
  const { phase } = useSky();
  const { kind } = useWeather();
  const [high, low, disc] = SKY_COLOURS[phase];
  const night = phase === "night";
  const cloud = kind === "rain" || kind === "cloudy" || kind === "fog";
  return (
    <svg viewBox="0 0 22 22" shapeRendering="crispEdges" aria-hidden>
      <path fill={high} d="M0 0h22v12H0z" />
      <path fill={low} d="M0 12h22v10H0z" />
      <path fill={low} opacity="0.5" d="M0 9h22v3H0z" />
      <path fill={disc} d={night ? MOON : SUN} transform={cloud ? "translate(-2 -2)" : phase === "day" || night ? undefined : "translate(0 5)"} />
      {night && <path fill="#fff" d="M17 4h1v1h-1zM15 9h1v1h-1zM19 8h1v1h-1z" />}
      {cloud && (
        <>
          <path fill="#8d9bb8" d="M5 17v-4h3v-2h3V9h5v2h3v2h3v4z" />
          <path fill="#f3eeec" d="M5 15v-2h3v-2h3V9h5v2h3v2h3v2z" />
        </>
      )}
      {kind === "rain" && <path fill="#d5f0ff" d="M8 18h1v3H8zM12 18h1v3h-1zM17 18h1v3h-1z" />}
      {(kind === "fog" || kind === "autan") && <path fill="#e8eef6" d="M2 15h13v1H2zM7 18h13v1H7z" />}
    </svg>
  );
}
