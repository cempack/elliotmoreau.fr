"use client";

import { useEffect, useMemo, useRef } from "react";
import { useI18n } from "@/i18n/client";
import { WinIcon } from "@/components/os/window/WinIcon";
import type { PlaceRow } from "@/lib/content";
import { distanceKm, travelStats } from "./geo";
import { useAtlas } from "./useAtlas";
import { fill, useKm } from "./fmt";

/**
 * The passport: every place, those I've been to and those to come, and on
 * its first page what they add up to. One tab stop, then the arrows: a
 * list with one thing chosen in it, as a screen reader says it.
 */
export function Passport({ selected, onPick, onClose }: { selected: string; onPick: (id: string, keep: boolean) => void; onClose: () => void }) {
  const { t, lang } = useI18n();
  const a = t.atlas;
  const p = a.passport;
  const fmt = useKm();
  const atlas = useAtlas();
  const { home, been, next } = atlas;
  const sum = useMemo(() => travelStats(atlas), [atlas]);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const at = root.current?.querySelector<HTMLElement>("[aria-selected=true]");
    at?.scrollIntoView({ block: "center" });
    at?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [onClose]);

  const keys = (e: React.KeyboardEvent<HTMLElement>) => {
    const all = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-place]"));
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to == null || at < 0) return;
    e.preventDefault();
    const el = all[(to + all.length) % all.length];
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest" });
    if (el.dataset.place) onPick(el.dataset.place, true);
  };
  const row = (x: PlaceRow) => (
    <button
      key={x.id}
      type="button"
      role="option"
      className="at-row"
      data-place={x.id}
      data-tone={x.home ? "home" : x.status}
      aria-selected={x.id === selected}
      tabIndex={x.id === selected ? 0 : -1}
      onClick={() => onPick(x.id, false)}
    >
      <b aria-hidden>{x.iso}</b>
      <span>{x.name[lang]}</span>
      <i>{x.home ? a.status.home : x.visited || `${fmt(distanceKm(home, x))} ${a.km}`}</i>
    </button>
  );
  const group = (key: "been" | "next", rows: PlaceRow[]) => (
    <div role="group" aria-labelledby={`at-${key}`}>
      <h3 id={`at-${key}`}>
        {a[key]} <span aria-hidden>{rows.length}</span>
      </h3>
      {rows.length ? rows.map(row) : <p className="at-none">{p.none}</p>}
    </div>
  );
  const facts = [
    { k: p.countries, v: String(sum.countries), s: sum.places === 1 ? p.place : fill(p.places, { n: sum.places }) },
    { k: p.furthest, v: `${fmt(sum.furthestKm)} ${a.km}`, s: sum.furthest.name[lang] },
    { k: p.continents, v: String(sum.continents), s: p.ofSeven },
  ];
  return (
    <section ref={root} className="at-pass" aria-label={p.title}>
      <header>
        <h2 className="k-pixel">{p.title}</h2>
        <button type="button" className="k-key" data-round aria-label={p.close} onClick={onClose}>
          <WinIcon kind="close" />
        </button>
      </header>
      <div className="at-pages k-paper" data-lenis-prevent>
        <dl>
          {facts.map((f) => (
            <div key={f.k}>
              <dt>{f.k}</dt>
              <dd>
                <b>{f.v}</b>
                <span>{f.s}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div role="listbox" aria-label={a.placesLabel} onKeyDown={keys}>
          {group("been", been)}
          {group("next", next)}
        </div>
      </div>
    </section>
  );
}
