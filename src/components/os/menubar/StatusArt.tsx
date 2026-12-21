import { useSky } from "../sky";
import { useWeather } from "../weather";

export function DeskMark() {
  return (
    <svg aria-hidden width="24" height="22" viewBox="0 0 24 22" shapeRendering="crispEdges">
      <path fill="#ba7861" d="M3 2h19v1h1v14h-1v1h-8v2h5v2H5v-2h5v-2H3z" />
      <path fill="#ffce91" d="M2 1h18v1h1v14H2v-1H1V2h1zM9 17h4v2h5v1H5v-1h4z" />
      <path fill="#fff3cd" d="M2 1h18v1H2zM1 2h1v12H1z" />
      <path fill="#231c29" d="M4 3h14v1h1v8h-1v1H4v-1H3V4h1z" />
      <path fill="#aeefd2" d="M7 5h2v3H7zM13 5h2v3h-2zM8 9h1v1h4V9h1v1h-1v1H9v-1H8z" />
      <path fill="#985135" d="M15 14h4v1h-4z" />
    </svg>
  );
}

// The sky follows the same phase and weather as the city. No second weather request.
export function LocalSky() {
  const { phase } = useSky();
  const { weather, kind } = useWeather();
  const night = phase === "night";
  const cloud = kind === "rain" || kind === "cloudy" || kind === "fog";
  return (
    <span className="bar-sky" aria-hidden>
      <svg width="22" height="20" viewBox="0 0 22 20" shapeRendering="crispEdges">
        {night ? (
          <>
            <path fill="#ffda91" d="M7 2h5v2H9v2H7v5h2v2h2v1h5v-2h2v3h-2v2h-3v1H7v-1H5v-2H3v-3H2V7h1V5h2V3h2z" />
            <path fill="#fff7df" d="M16 1h1v2h2v1h-2v2h-1V4h-2V3h2zM12 8h2v2h-2z" />
          </>
        ) : (
          <g transform={cloud ? "translate(-2 -2)" : undefined}>
            <path fill="#ffac59" d="M8 4h6v1h2v2h1v6h-1v2h-2v1H8v-1H6v-2H5V7h1V5h2z" />
            <path
              fill="#ffe194"
              d="M8 5h5v1h2v2h1v3h-1v2h-2v1H8v-1H7v-2H6V8h1V6h1zM10 0h2v2h-2zM1 9h2v2H1zM19 9h2v2h-2zM10 18h2v2h-2zM3 2h2v2H3zM17 2h2v2h-2zM3 16h2v2H3zM17 16h2v2h-2z"
            />
          </g>
        )}
        {cloud && (
          <>
            <path fill="#9dacc9" d="M4 15v-4h3V9h3V7h6v2h2v2h3v4z" />
            <path fill="#f3eeec" d="M4 13v-2h3V9h3V7h6v2h2v2h2v2z" />
          </>
        )}
        {kind === "rain" && <path fill="#94d5ff" d="M7 16h2v3H7zM12 17h2v3h-2zM17 16h2v3h-2z" />}
        {(kind === "fog" || kind === "autan") && <path fill="#cad7ec" d="M1 15h13v1H1zM6 18h15v1H6z" />}
      </svg>
      <span>Toulouse{weather && <span className="bar-temp"> {weather.temp}°</span>}</span>
    </span>
  );
}
