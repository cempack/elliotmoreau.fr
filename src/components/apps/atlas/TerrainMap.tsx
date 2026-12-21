"use client";
import { Out, Chevron } from "@/components/Out";
import { useEffect, useRef, useState, useMemo, type CSSProperties } from "react";
import { useAtlas } from "./useAtlas";
import { useI18n } from "@/i18n/client";
import type { PlaceRow } from "@/lib/content";
import type { ReliefData } from "./relief/scene";
import { loadRelief } from "./relief/load";
import { useReduced } from "@/hooks/env";
import { routes, terrain, type Stop } from "./terrain";
import "./terrain.css";

export function TerrainMap({
  place,
  select,
  globe,
}: {
  place: PlaceRow;
  select: (id: string) => void;
  globe: () => void;
}) {
  const { t, lang } = useI18n(),
    fr = lang === "fr",
    a = t.atlas;
  const { ordered } = useAtlas();
  const [data, setData] = useState<ReliefData | null>();
  const [size, resize] = useState([960, 580]);
  const [angle, turn] = useState(0.32),
    [zoom, scale] = useState(1),
    [active, follow] = useState(-1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<number | null>(null);
  const reduced = useReduced();
  const [flight, fly] = useState<{ from: number; zoom: number; t: number }>();
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const [moving, move] = useState(false);
  useEffect(() => {
    let valid = true;
    loadRelief(place).then((r) => {
      if (valid) setData(r);
    });
    return () => {
      valid = false;
    };
  }, [place]);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const ob = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width && height) resize([width, height]);
    });
    ob.observe(node);
    return () => ob.disconnect();
  }, []);
  const [w, h] = size,
    ratio = Math.min(1, Math.sqrt((moving || flight ? 125000 : 850000) / (w * h)));
  const width = Math.round(w * ratio),
    height = Math.round(h * ratio);
  const stops = useMemo<Stop[]>(
    () => routes[place.id] ?? [[place.name[lang], place.lon, place.lat]],
    [lang, place],
  );
  const startStop = place.id === "japan" ? 1 : 0;
  const model = useMemo(
    () => data && terrain(data, stops, width, height, angle, zoom, active, flight),
    [data, stops, width, height, angle, zoom, active, flight],
  );
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (model && ctx) model.draw(ctx);
  }, [model]);
  function go(n: number) {
    cancelAnimationFrame(frame.current);
    if (!reduced && n !== active) {
      let start: number | undefined;
      const advance = (now: number) => {
        start ??= now;
        const t = Math.max(0, Math.min(1, (now - start) / 430));
        if (t === 1) {
          fly(undefined);
          return;
        }
        fly({ from: active, zoom, t: t * t * (3 - 2 * t) });
        frame.current = requestAnimationFrame(advance);
      };
      fly({ from: active, zoom, t: 0 });
      frame.current = requestAnimationFrame(advance);
    } else fly(undefined);
    follow(n);
    scale(n < 0 ? 1 : 2.25);
  }
  function release() {
    drag.current = null;
    move(false);
  }
  return (
    <div className="terrain-map" data-route={active >= 0} data-place={place.id}>
      <canvas
        ref={canvas}
        width={width}
        height={height}
        aria-label={place.name[lang]}
        onPointerDown={(e) => {
          drag.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current === null) return;
          const d = e.clientX - drag.current;
          if (!d) return;
          drag.current = e.clientX;
          move(true);
          turn((angle) => angle + d * 0.006);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      />
      {model?.points.map(
        ({ x, y }, n) =>
          x > 0 &&
          x < width &&
          y > 0 &&
          y < height && (
            <button
              type="button"
              className="map-pin"
              key={n}
              style={
                {
                  "--pin-x": (x / width) * 100 + "cqw",
                  top: (y / height) * 100 + "%",
                } as CSSProperties
              }
              data-below={(y / height) * h < 58 || undefined}
              aria-label={stops[n][0]}
              data-featured={active < 0 && n === startStop}
              aria-pressed={n === active}
              onClick={() => go(n)}
            >
              <span>{stops[n][0]}</span>
            </button>
          ),
      )}
      <div className="map-title">
        {place.visited && <small>{place.visited}</small>}
        <h2>{place.name[lang]}</h2>
        {active < 0 ? (
          <>
            <p>{place.note?.[lang]}</p>
            {model && <button onClick={() => go(startStop)}>{fr ? "Explorer" : "Explore route"}</button>}
          </>
        ) : (
          <button onClick={() => go(-1)}>
            <Chevron back /> {fr ? "Vue générale" : "Overview"}
          </button>
        )}
      </div>
      {!model && (
        <button className="map-error" onClick={globe}>
          {data === null ? (fr ? "Relief indisponible · Globe" : "Terrain unavailable · Globe") : "…"}
        </button>
      )}
      <div className="map-controls">
        <select
          className="studio-field"
          value={place.id}
          aria-label={a.placesLabel}
          onChange={(e) => select(e.target.value)}
        >
          {ordered.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name[lang]} · {a.status[p.home ? "home" : p.status]}
            </option>
          ))}
        </select>
        {model && (
          <div>
            <button aria-label={fr ? "Tourner" : "Rotate"} onClick={() => turn(angle + 0.4)}>
              ↻
            </button>
            <button
              aria-label={fr ? "Réduire" : "Zoom out"}
              onClick={() => scale(Math.max(0.65, zoom - 0.4))}
            >
              −
            </button>
            <button aria-label={fr ? "Agrandir" : "Zoom in"} onClick={() => scale(Math.min(4, zoom + 0.4))}>
              +
            </button>
          </div>
        )}
      </div>
      {active >= 0 && (
        <div className="map-route">
          <div>
            <small>
              {fr ? "Itinéraire suggéré" : "Suggested route"}　{active + 1} / {stops.length}
            </small>
            <strong>{stops[active][0]}</strong>
            <a
              href={
                "https://www.openstreetmap.org/?mlat=" +
                stops[active][2] +
                "&mlon=" +
                stops[active][1] +
                "#map=12/" +
                stops[active][2] +
                "/" +
                stops[active][1]
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              {fr ? "Plan de ville" : "Street map"} <Out />
            </a>
          </div>
          <div>
            {stops.map(([name], i) => (
              <button key={i} aria-pressed={active === i} onClick={() => go(i)}>
                {name}
              </button>
            ))}
          </div>
          <button onClick={() => go((active + 1) % stops.length)}>{fr ? "Étape" : "Next stop"}</button>
        </div>
      )}
    </div>
  );
}
