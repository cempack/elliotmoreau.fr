"use client";
import { m, useIsPresent } from "motion/react";
import { Chevron } from "@/components/Out";
import { useEffect, useLayoutEffect, useRef, useState, useMemo, type CSSProperties } from "react";
import { useAtlas } from "./useAtlas";
import { useI18n } from "@/i18n/client";
import type { PlaceRow } from "@/lib/content";
import type { ReliefData } from "./relief/scene";
import { loadRelief } from "./relief/load";
import { useReduced } from "@/hooks/env";
import { tripStops, terrain, interpolate, overview, type Camera } from "./terrain";
import { SkyStage, useSkyLight } from "@/components/os/SkyStage";
import "./terrain.css";

export function TerrainMap({ place, globe }: { place: PlaceRow; globe: () => void }) {
  const { lang } = useI18n();
  const fr = lang === "fr";
  const present = useIsPresent();
  const island = place.id === "ireland" || place.id === "northern-ireland";
  const { byId } = useAtlas();
  const north = byId("northern-ireland"),
    south = byId("ireland");

  const [data, setData] = useState<ReliefData | null>();
  const [size, resize] = useState([960, 580]);
  const [angle, turn] = useState(0.32),
    [camera, setCamera] = useState(overview),
    [active, follow] = useState(-1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<number | null>(null);
  const reduced = useReduced();
  const [flying, fly] = useState(false);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const [moving, move] = useState(false);
  useEffect(() => {
    let valid = true;
    async function read(): Promise<ReliefData | null> {
      if (place.id === "canada" && place.iso === "CA") {
        const { default: tile } = await import("./relief/canada.json");
        return tile as ReliefData;
      }
      if (island && north?.iso === "GB" && south?.iso === "IE") {
        const { default: tile } = await import("./relief/ireland.json");
        return tile as ReliefData;
      }
      return loadRelief(place);
    }
    read()
      .catch(() => null)
      .then((r) => {
        if (valid) setData(r);
      });
    return () => {
      valid = false;
    };
  }, [place, island, north, south]);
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
    ratio = Math.min(1, Math.sqrt((moving || flying ? 158000 : 710000) / (w * h)));
  const width = Math.round(w * ratio),
    height = Math.round(h * ratio);
  const stops = useMemo(
    () =>
      island &&
      (!north || !south || north.home || south.home || north.status !== "been" || south.status !== "been")
        ? []
        : tripStops(place, fr),
    [place, fr, island, north, south],
  );
  const sky = useSkyLight();
  const wash = useMemo(() => sky.amb.map((a, i) => Math.min(1, Math.max([0.4, 0.44, 0.62][i], a) * 1.1 + sky.sunTint[i] * 0.16 * sky.sunUp)), [sky]);
  const model = useMemo(
    () => data && terrain(data, stops, width, height, angle, camera, ratio, wash),
    [data, stops, width, height, angle, camera, ratio, wash],
  );
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (model && ctx) model.draw(ctx);
  }, [model]);
  function glide(end: Camera, ms: number) {
    cancelAnimationFrame(frame.current);
    if (reduced) {
      setCamera(end);
      fly(false);
      return;
    }
    let start: number | undefined;
    fly(true);
    function tick(now: number) {
      start ??= now;
      const t = Math.max(0, Math.min(1, (now - start) / ms));
      if (t === 1) {
        setCamera(end);
        fly(false);
        return;
      }
      setCamera(interpolate(camera, end, t));
      frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }
  function go(n: number) {
    const zoom = place.id === "canada" ? (w < h ? 13 : 9) : 1.9;
    glide(
      n < 0 ? { ...overview, stop: camera.stop } : { stop: n, focus: 1, zoom },
      active < 0 || n < 0 ? 920 : 660 + 70 * Math.abs(camera.stop - n),
    );
    follow(n);
  }
  function scale(factor: number) {
    glide(
      {
        stop: active < 0 ? camera.stop : active,
        focus: active < 0 ? 0 : 1,
        zoom: Math.min(active >= 0 ? 16 : 4, Math.max(0.65, camera.zoom * factor)),
      },
      260,
    );
  }
  function release() {
    drag.current = null;
    move(false);
  }
  return (
    <m.div
      className="terrain-map"
      inert={!present}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.32 }}
      data-ready={!!model}
      data-route={active >= 0}
      data-place={place.id}
    >
      <SkyStage scene="sea" />
      <canvas
        ref={canvas}
        className="terrain-land"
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
      {model && active < 0 && stops.length > 1 && (
        <svg className="terrain-way" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden>
          <polyline points={model.points.map((p) => `${p.x},${p.y}`).join(" ")} />
        </svg>
      )}
      {model?.points.map(
        ({ x, y }, n) =>
          (!island || n !== (active === 3 ? 0 : 3)) &&
          (n === active ||
            (active < 0 && n === stops.length - 1) ||
            !model.points.some(
              (p, i) =>
                (i === active || i < n) &&
                (!island || i !== (active === 3 ? 0 : 3)) &&
                i !== n &&
                Math.hypot(p.x - x, p.y - y) < (active < 0 ? 15 : 26) * ratio,
            )) &&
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
              data-below={(y / height) * h < 58 || (active < 0 && n === 0 && stops.length > 1) || undefined}
              aria-label={stops[n][0]}
              data-featured={active < 0 && (n === 0 || n === stops.length - 1)}
              aria-pressed={n === active}
              onClick={() => go(n)}
            >
              <span>{stops[n][0]}</span>
            </button>
          ),
      )}
      <div className="map-title">
        {place.visited && <small>{place.visited}</small>}
        <h2 className="scene-title">{place.name[lang]}</h2>
        {active < 0 ? (
          <>
            <p>{place.note?.[lang]}</p>
            {model && stops.length > 0 && (
              <button onClick={() => go(0)}>{fr ? "Voir le voyage" : "Follow trip"}</button>
            )}
          </>
        ) : (
          <button onClick={() => go(-1)}>
            <Chevron back /> {fr ? "Vue générale" : "Overview"}
          </button>
        )}
      </div>
      {data === undefined && (
        <span className="map-loading" role="status">
          {fr ? "Chargement du relief…" : "Loading terrain…"}
        </span>
      )}
      {data === null && (
        <button className="map-error" onClick={globe}>
          {fr ? "Relief indisponible · Globe" : "Terrain unavailable · Globe"}
        </button>
      )}
      <div className="map-controls">
        {model && (
          <div>
            <button aria-label={fr ? "Tourner" : "Rotate"} onClick={() => turn(angle + 0.4)}>
              ↻
            </button>
            <button aria-label={fr ? "Réduire" : "Zoom out"} onClick={() => scale(0.8)}>
              −
            </button>
            <button aria-label={fr ? "Agrandir" : "Zoom in"} onClick={() => scale(1.25)}>
              +
            </button>
          </div>
        )}
      </div>
      {active >= 0 && stops[active] && (
        <div className="map-route">
          <div aria-live="polite" aria-atomic="true">
            <small>
              {fr ? "Tracé indicatif" : "Approximate route"} · {active + 1}/{stops.length}
            </small>
            <strong key={active}>{stops[active][0]}</strong>
          </div>
          <div className="map-stops">
            {stops.map(([name], i) => (
              <button key={i} aria-pressed={active === i} onClick={() => go(i)}>
                {name}
              </button>
            ))}
          </div>
          <div className="trip-steps">
            <button
              disabled={active === 0}
              aria-label={fr ? "Étape précédente" : "Previous stop"}
              onClick={() => go(active - 1)}
            >
              <Chevron back />
            </button>
            <button
              aria-label={
                active === stops.length - 1
                  ? fr
                    ? "Terminer"
                    : "Finish"
                  : fr
                    ? "Étape suivante"
                    : "Next stop"
              }
              onClick={() => go(active === stops.length - 1 ? -1 : active + 1)}
            >
              {active === stops.length - 1 ? fr ? "Fin" : "Done" : <Chevron />}
            </button>
          </div>
        </div>
      )}
    </m.div>
  );
}
