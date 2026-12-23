"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { Minus, Plus, Whole } from "./marks";
import type { Spot, Stage as Hand, View } from "./world/sheet";

/** what can have a name on it: a place, or on the relief a stop of the trip */
export type Named = { id: string; name: string; tone: "home" | "been" | "want" | "stop" };

/** how close a finger has to come to a pin, and a pointer */
const FINGER = 30;
const POINTER = 18;

/**
 * The surface over the globe, the map and the relief: one finger turns
 * them, two bring them closer, a tap picks the pin under it. When several
 * pins are under the same finger, their names fan out as keys. The names
 * on the pins are drawn here too, as many as fit without covering another.
 */
export function Stage({
  hand,
  view,
  label,
  named,
  chosen,
  onPick,
  onFrame,
  recenter,
  busy,
}: {
  hand: Hand | null;
  view: View;
  label: string;
  named: Named[];
  chosen: string | null;
  onPick: (id: string) => void;
  /** runs what it is given whenever things may have moved; returns how to stop */
  onFrame: (run: () => void) => () => void;
  recenter: { label: string; run: () => void };
  busy: boolean;
}) {
  const { t } = useI18n();
  const a = t.atlas;
  const { blip } = useSound();
  const grip = useRef<HTMLDivElement>(null);
  const flags = useRef(new Map<string, HTMLElement>());
  const shown = useRef<Spot[]>([]);
  const [fan, setFan] = useState<{ ids: string[]; x: number; y: number } | null>(null);
  const [close, setClose] = useState(false);
  /** turned away from the place that's open */
  const [away, setAway] = useState(false);
  const fanRef = useRef<HTMLDivElement>(null);

  /* ── the names ── */
  const sizes = useRef(new Map<string, [number, number]>());
  const last = useRef("");
  const keysAt = useRef<[number, number, number, number][]>([]);
  const near = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const again = () => {
      sizes.current.clear();
      last.current = "";
      keysAt.current = [...(near.current?.parentElement?.querySelectorAll(".at-near .k-key, .at-views") ?? [])].map((el) => {
        const r = el.getBoundingClientRect();
        return [r.x, r.y, r.width, r.height];
      });
    };
    again();
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [named, chosen, view, close, away]);
  const lay = useCallback(() => {
    if (!hand || !grip.current) return;
    const spots = hand.spots();
    shown.current = spots;
    const key = spots.map((s) => `${s.x.toFixed(1)},${s.y.toFixed(1)},${+s.on}`).join(";");
    if (key === last.current) return;
    last.current = key;
    const at = new Map(spots.map((s) => [s.id, s]));
    // (the keys in front of it stay clear of names)
    const taken: [number, number, number, number][] = keysAt.current.slice();
    const W = window.innerWidth;
    const box = grip.current.getBoundingClientRect();
    // the one that's open first, then home, then the list's own order; a crowd keeps quiet until you come closer
    const crowd = named.length > 14 && hand.zoomed(view) < 1.7;
    const order = [...named].sort((p, q) => +(q.id === chosen) - +(p.id === chosen) || +(q.tone === "home") - +(p.tone === "home"));
    for (const n of order) {
      const el = flags.current.get(n.id);
      const s = at.get(n.id);
      if (!el) continue;
      let size = sizes.current.get(n.id);
      if (!size) sizes.current.set(n.id, (size = [el.offsetWidth, el.offsetHeight]));
      const [w, h] = size;
      let on = !!s?.on && s.x > box.left && s.x < box.right && s.y > box.top - 10 && s.y < box.bottom && (!crowd || n.id === chosen || n.tone === "home");
      if (on && s) {
        const y = Math.max(box.top - 4, s.y - h - 3);
        const free = [s.x + 5, s.x - w - 5].find(
          (x) => x > 6 && x + w < W - 6 && !taken.some(([p, q, r, d]) => x < p + r + 3 && p < x + w + 3 && y < q + d + 2 && q < y + h + 2)
        );
        // the one that's open always has its name on
        const x = free ?? (n.id === chosen ? Math.min(s.x + 5, W - w - 6) : null);
        if (x == null) on = false;
        else {
          taken.push([x, y, w, h]);
          el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        }
      }
      if (on !== (el.dataset.on === "")) {
        if (on) el.dataset.on = "";
        else delete el.dataset.on;
      }
    }
  }, [hand, named, chosen, view]);
  useEffect(() => (hand ? onFrame(lay) : undefined), [hand, onFrame, lay]);

  /* ── the hand ── */
  const pick = useCallback(
    (x: number, y: number, reach: number) => {
      const names = new Map(named.map((n) => [n.id, n]));
      // a name is as good as its pin
      for (const [id, el] of flags.current) {
        if (el.dataset.on !== "") continue;
        const r = el.getBoundingClientRect();
        const pad = Math.max(0, (reach > 20 ? 40 : 24) - r.height) / 2;
        if (x > r.left - 4 && x < r.right + 4 && y > r.top - pad && y < r.bottom + pad) return [id];
      }
      const near = shown.current
        .filter((s) => s.on && names.has(s.id))
        .map((s) => ({ id: s.id, d: Math.hypot(s.x - x, s.y - y) }))
        .filter((s) => s.d < reach)
        .sort((p, q) => p.d - q.d);
      if (near.length > 1 && near[1].d - near[0].d < reach * 0.55) return near.slice(0, 6).map((n) => n.id);
      if (near.length) return [near[0].id];
      const card = hand?.card(x, y);
      return card ? [card] : [];
    },
    [hand, named]
  );

  useEffect(() => {
    const el = grip.current;
    if (!el || !hand) return;
    const down = new Map<number, { x: number; y: number }>();
    let from: { x: number; y: number; at: number } | null = null;
    let moved = false;
    let apart = 0;
    let trail: { x: number; y: number; at: number }[] = [];
    let tapped = 0;
    const gap = () => {
      const [p, q] = [...down.values()];
      return p && q ? Math.hypot(p.x - q.x, p.y - q.y) : 0;
    };
    const start = (e: PointerEvent) => {
      if (e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (down.size === 1) {
        from = { x: e.clientX, y: e.clientY, at: e.timeStamp };
        moved = false;
        trail = [{ x: e.clientX, y: e.clientY, at: e.timeStamp }];
      } else {
        moved = true;
        apart = gap();
      }
    };
    const move = (e: PointerEvent) => {
      const p = down.get(e.pointerId);
      if (!p) return;
      const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
      if (!moved && from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < (e.pointerType === "mouse" ? 4 : 9)) return;
      if (!moved) {
        moved = true;
        el.dataset.held = "";
        setFan(null);
        setAway(true);
        hand.grab();
      }
      p.x = e.clientX;
      p.y = e.clientY;
      if (down.size > 1) {
        const now = gap();
        if (apart > 0 && now > 0) hand.nearer(now / apart, true);
        apart = now;
        hand.drag(dx / down.size, dy / down.size);
        setClose(hand.zoomed(view) > 1.02);
        return;
      }
      trail.push({ x: e.clientX, y: e.clientY, at: e.timeStamp });
      if (trail.length > 6) trail.shift();
      hand.drag(dx, dy);
    };
    const end = (e: PointerEvent) => {
      if (!down.delete(e.pointerId)) return;
      if (down.size) {
        // one of two fingers left: the other goes on from where it is
        trail = [];
        return;
      }
      delete el.dataset.held;
      if (moved) {
        const a0 = trail.find((q) => e.timeStamp - q.at < 90);
        const b0 = trail[trail.length - 1];
        // held still before letting go: it stays put
        const dt = a0 && b0 && e.timeStamp - b0.at < 60 ? (b0.at - a0.at) / 1000 : 0;
        hand.toss(dt > 0.004 ? (b0.x - a0!.x) / dt : 0, dt > 0.004 ? (b0.y - a0!.y) / dt : 0);
        return;
      }
      if (e.type === "pointercancel") return;
      const ids = pick(e.clientX, e.clientY, e.pointerType === "mouse" ? POINTER : FINGER);
      if (ids.length > 1) {
        blip("menu");
        setFan({ ids, x: e.clientX, y: e.clientY });
      } else {
        setFan(null);
        if (ids.length) onPick(ids[0]);
        else if (e.timeStamp - tapped < 340) {
          hand.nearer(1.7);
          setClose(true);
          tapped = 0;
        } else tapped = e.timeStamp;
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      hand.nearer(Math.exp(-Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 18 : e.deltaY)) * (e.ctrlKey ? 0.012 : 0.004)));
      setClose(hand.zoomed(view) > 1.02);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || down.size) return;
      el.dataset.over = pick(e.clientX, e.clientY, POINTER).length ? "pin" : "";
    };
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointermove", over);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", start);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointermove", over);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      el.removeEventListener("wheel", wheel);
    };
  }, [hand, view, pick, onPick, blip]);

  const step = (by: number) => {
    if (!hand) return;
    hand.nearer(by);
    setClose(hand.zoomed(view) > 1.02);
    blip("zoom", { amount: by > 1 ? 0.6 : 0.3 });
  };
  const keys = (e: React.KeyboardEvent) => {
    if (!hand) return;
    const go = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 50], ArrowDown: [0, -50] }[e.key];
    if (go) {
      hand.grab();
      hand.drag(go[0], go[1]);
      hand.toss(go[0] * 3, go[1] * 3);
      setAway(true);
    } else if (e.key === "+" || e.key === "=") step(1.35);
    else if (e.key === "-") step(1 / 1.35);
    else return;
    e.preventDefault();
  };
  // (another view, another place: the old fan has nothing to point at)
  const [was, setWas] = useState(`${view}|${chosen}`);
  if (was !== `${view}|${chosen}`) {
    setWas(`${view}|${chosen}`);
    setFan(null);
    setAway(false);
    setClose((hand?.zoomed(view) ?? 1) > 1.02);
  }
  useEffect(() => {
    if (!fan) return;
    fanRef.current?.querySelector("button")?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setFan(null);
      grip.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [fan]);
  // it opens away from the finger and stays on the glass
  const place = (el: HTMLDivElement | null) => {
    fanRef.current = el;
    if (!el || !fan) return;
    const [w, h] = [el.offsetWidth, el.offsetHeight];
    el.style.left = `${Math.max(10, Math.min(window.innerWidth - w - 10, fan.x - w / 2))}px`;
    el.style.top = `${Math.max(56, fan.y - h - 22 > 56 ? fan.y - h - 22 : fan.y + 26)}px`;
  };

  return (
    <>
      <div ref={grip} className="at-grip" role="application" tabIndex={0} aria-label={label} aria-busy={busy || undefined} data-view={view} onKeyDown={keys} />
      <div className="at-flags" aria-hidden>
        {named.map((n) => (
          <span
            key={n.id}
            ref={(el) => {
              if (el) flags.current.set(n.id, el);
              else flags.current.delete(n.id);
            }}
            className="at-flag k-label"
            data-tone={n.tone}
            data-chosen={n.id === chosen || undefined}
          >
            {n.name}
          </span>
        ))}
      </div>
      {fan && (
        <div ref={place} className="at-fan" role="group" aria-label={a.card.several}>
          {fan.ids.map((id) => (
            <button
              key={id}
              type="button"
              className="k-key"
              onClick={() => {
                setFan(null);
                onPick(id);
              }}
            >
              {named.find((n) => n.id === id)?.name}
            </button>
          ))}
        </div>
      )}
      <div ref={near} className="at-near">
        {close && view !== "globe" ? (
          <button
            type="button"
            className="k-key"
            data-round
            aria-label={a.whole}
            onClick={() => {
              hand?.whole();
              setClose(false);
              blip("zoom", { amount: 0 });
            }}
          >
            <Whole />
          </button>
        ) : away && view !== "land" ? (
          <button
            type="button"
            className="k-key"
            data-round
            aria-label={recenter.label}
            onClick={() => {
              recenter.run();
              setAway(false);
            }}
          >
            <Whole back />
          </button>
        ) : null}
        <button type="button" className="k-key" data-round aria-label={a.further} disabled={!close} onClick={() => step(1 / 1.45)}>
          <Minus />
        </button>
        <button type="button" className="k-key" data-round aria-label={a.closer} onClick={() => step(1.45)}>
          <Plus />
        </button>
      </div>
    </>
  );
}
