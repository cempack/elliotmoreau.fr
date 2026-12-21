"use client";
import { useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import type { PlaceRow } from "@/lib/content";
import { useAtlas } from "./useAtlas";
import { fmtCoordsL } from "./fmt";
import { AtlasGlobe } from "./AtlasGlobe";

export function Earth({
  place,
  recenter,
  onSelect,
}: {
  place: PlaceRow;
  recenter: number;
  onSelect: (id: string) => void;
}) {
  const { lang, t } = useI18n();
  const { ordered, home } = useAtlas();
  const camera = useRef<HTMLOutputElement>(null);
  const zoom = useRef<((delta: number) => void) | null>(null);
  const [paused, setPaused] = useState(false);
  const geometry = ordered.map((p) => [p.id, p.lat, p.lon, p.status, p.home].join(",")).join("|");
  return (
    <div className="earth">
      <AtlasGlobe
        key={geometry}
        places={ordered}
        home={home}
        selectedId={place.id}
        onSelect={onSelect}
        recenter={recenter}
        ambient={!paused}
        label={t.atlas.globe}
        hint={t.atlas.spin}
        zoomControlRef={zoom}
        onCamera={(lat, lon) => {
          if (camera.current) camera.current.textContent = fmtCoordsL(lat, lon, lang);
        }}
      />
      <output ref={camera} aria-live="off" aria-label={t.atlas.readout} />
      <div className="earth-scale">
        <button aria-label="Zoom +" onClick={() => zoom.current?.(0.45)}>
          +
        </button>
        <button aria-label="Zoom −" onClick={() => zoom.current?.(-0.45)}>
          −
        </button>
        <button aria-label={t.atlas.recenterLabel} onClick={() => onSelect(place.id)}>
          ◎
        </button>
        <button
          aria-label={lang === "fr" ? "Animation du globe" : "Globe animation"}
          aria-pressed={!paused}
          onClick={() => setPaused(!paused)}
        >
          <svg viewBox="0 0 16 16" fill="currentColor" width="14" height="14" style={{ margin: "auto" }}>
            <path d={paused ? "M3 2L14 8L3 14Z" : "M3 3H6V13H3ZM10 3H13V13H10Z"} />
          </svg>
        </button>
      </div>
    </div>
  );
}
