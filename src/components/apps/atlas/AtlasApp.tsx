"use client";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import { Picker } from "@/components/Picker";
import { Chevron, Expand } from "@/components/Out";

import "./atlas.css";
import "./earth.css";
import { Earth } from "./Earth";
import { TerrainMap } from "./TerrainMap";
import { Horizon } from "./Horizon";
import { Stamp } from "./Stamp";
import { distanceKm } from "./geo";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppWindow } from "@/components/os/AppWindow";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { useAtlas } from "./useAtlas";
import { chosen, share, useRoom, useRoomEffect } from "@/components/room/stage";
import { PlacesList } from "./PlacesList";
import { Stats } from "./Stats";
import { Postcards } from "./Postcards";
import { fmtCoordsL } from "./fmt";
import { useContextMenu, useCopy } from "@/components/os/context/ContextMenu";

export function AtlasApp() {
  const { ordered, home, byId } = useAtlas();
  const { t, lang, path } = useI18n();
  const a = t.atlas;
  const { blip } = useSound();
  // with the room, its own globe is the one to turn; without it, the map comes first
  const live = useRoom();
  const [picked, setMode] = useState<number | null>(null);
  const mode = picked ?? (live ? 0 : 1);
  const [expanded, setExpanded] = useState(false);
  const initial = byId("canada")?.id ?? home.id;
  const [selectedId, setSelectedId] = useState(initial);
  const [recenter, setRecenter] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const copy = useCopy();
  const place = byId(selectedId) ?? home;
  const fr = lang === "fr";
  // the globe in the room turns to the same place
  useRoomEffect(
    (r) => {
      r.face(place.lon);
      return () => r.face(null);
    },
    [place.lon]
  );
  const real = !!live && mode === 0;
  useEffect(() => {
    chosen.set(place.id);
  }, [place.id]);
  useEffect(() => {
    const fit = () => share.set(real ? Math.min(0.32, 440 / window.innerWidth) : null);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [real]);
  useEffect(
    () => () => {
      chosen.set(null);
      share.set(null);
    },
    []
  );
  const i = ordered.indexOf(place);
  const step = (delta: number) => {
    const p = ordered[(i + delta + ordered.length) % ordered.length];
    if (p) select(p.id);
  };
  const select = useCallback(
    (id: string) => {
      if (!byId(id)) return;
      if (id === selectedId) {
        setRecenter((n) => n + 1);
        blip("zoom", { amount: 0 });
      } else {
        setSelectedId(id);
        blip("pin");
      }
      try {
        const url = new URL(window.location.href);
        url.hash = id;
        window.history.replaceState(window.history.state, "", url);
      } catch {}
    },
    [blip, selectedId, byId],
  );

  // deep link: /atlas#japan
  useEffect(() => {
    const read = () => {
      let id = initial;
      try {
        id = decodeURIComponent(window.location.hash.slice(1)) || initial;
      } catch {
        return;
      }
      if (id === "spain" && !byId(id)) id = "canaries";
      if (byId(id)) setSelectedId(id);
    };
    queueMicrotask(read);
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [byId, initial]);

  const toolbar = (
    <div className="studio-tabs">
      {["Globe", fr ? "Relief" : "Terrain", fr ? "Voyages" : "Trips"].map((item, n) => (
        <button
          type="button"
          key={item}
          aria-pressed={mode === n}
          onClick={() => {
            if (mode !== n) blip("select");
            setMode(n);
            setExpanded(false);
          }}
        >
          {item}
        </button>
      ))}
    </div>
  );
  // right-click a place: fly there, its coordinates, a link to it; anywhere
  // else on the map: back to the selected place, or its coordinates
  useContextMenu(rootRef, ({ target }) => {
    const c = t.shell.context;
    const el = target.closest<HTMLElement>("[data-place],[data-pc]");
    const p = byId(el?.dataset.place ?? el?.dataset.pc ?? "");
    const coords = (q: { lat: number; lon: number }) => () =>
      copy(fmtCoordsL(q.lat, q.lon, lang), c.coordsCopied);
    if (!p)
      return {
        items: [
          { label: a.recenter, onSelect: () => setRecenter((n) => n + 1) },
          { label: c.copyCoords, onSelect: coords(place) },
        ],
      };
    return {
      items: [
        { label: a.postcards.show, onSelect: () => select(p.id) },
        { label: c.copyCoords, onSelect: coords(p) },
        {
          label: c.copyLink,
          onSelect: () =>
            copy(`${window.location.origin}${path("/atlas")}#${encodeURIComponent(p.id)}`, c.linkCopied),
        },
      ],
    };
  });

  return (
    <AppWindow app="atlas" toolbar={toolbar}>
      {mode === 1 ? (
        <div ref={rootRef} className="atlas-terrain">
          <AnimatePresence initial={false}>
            <TerrainMap key={place.id + ":" + recenter} place={place} globe={() => setMode(0)} />
          </AnimatePresence>
          <Picker
            label={a.placesLabel}
            value={place.id}
            onChange={select}
            options={ordered.map((p) => ({
              value: p.id,
              label: p.name[lang],
              detail: a.status[p.home ? "home" : p.status],
            }))}
          />
        </div>
      ) : (
        <div ref={rootRef} className="observatory" data-expanded={expanded} data-real={real || undefined}>
          {real &&
            createPortal(
              <div
                className="globe-grip"
                aria-hidden
                onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && live?.spinGlobe(e.movementX)}
              />,
              document.body
            )}
          <aside aria-label={a.placesLabel}>
            <PlacesList selectedId={place.id} onSelect={select} thumbId="atlas-selection" />
          </aside>
          <div className="atlas-focus">
            <div className="atlas-view" hidden={real}>
              {real ? null : mode === 0 ? (
                <Earth place={place} recenter={recenter} onSelect={select} />
              ) : (
                <div className="trip-book">
                  <Stats layout="strip" />
                  <Horizon place={place} isHome={!!place.home} onSelect={select} />
                  <Postcards selectedId={place.id} onPick={select} compact />
                </div>
              )}
              {mode !== 2 && (
                <button
                  className="expand-world"
                  type="button"
                  aria-pressed={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? a.placesLabel : fr ? "Agrandir" : "Expand"}{" "}
                  <span>
                    <Expand restore={expanded} />
                  </span>
                </button>
              )}
            </div>
            <div className="atlas-caption" data-place={place.id}>
              <Stamp
                place={place}
                name={place.name[lang]}
                postmark
                lang={lang}
                value={
                  place.home
                    ? a.card.stampHome
                    : Math.round(distanceKm(home, place)).toLocaleString(lang) + " km"
                }
                label={place.name[lang]}
              />
              <div aria-live="polite">
                <small>
                  <span>{a.status[place.home ? "home" : place.status]}</span> <span>{[place.region[lang], place.visited].filter(Boolean).join(" ")}</span>
                </small>
                <h2>{place.name[lang]}</h2>
                <p>{place.note?.[lang] || (place.home ? a.card.homeLine : "")}</p>
              </div>
              <div className="atlas-turn">
                <button type="button" onClick={() => step(-1)} aria-label={a.card.prev}>
                  <Chevron back />
                </button>
                <span>
                  {i + 1} / {ordered.length}
                </span>
                <button type="button" onClick={() => step(1)} aria-label={a.card.next}>
                  <Chevron />
                </button>
              </div>
            </div>
            <Picker
              className="atlas-mobile"
              label={a.placesLabel}
              value={place.id}
              onChange={select}
              options={ordered.map((p) => ({
                value: p.id,
                label: p.name[lang],
                detail: a.status[p.home ? "home" : p.status],
              }))}
            />
          </div>
        </div>
      )}
    </AppWindow>
  );
}
