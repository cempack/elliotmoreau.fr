"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { Minus, Plus, Whole } from "./marks";
import type { Spot, Stage as Hand, View } from "./world/sheet";

/** what can have a name on it: a place, or on the relief a stop of the trip */
export type Named = { id: string; name: string; tone: "home" | "been" | "want" | "stop" };

/** where a name may hang, in px from its pin: how far down, nearest first (negative: up) */
const HANGS = [0, -23, 23, -46, 46, -69, 69, -92, 92, -116, 116];
/** a name is a target for a finger, however small it's drawn */
const TALL = 44;
/** a name tag on its string: where its hole is from the pin, and where it's going */
type Hung = { x: number; y: number; toX: number; toY: number; side: 1 | -1; at: number; box: [number, number, number, number] };

/** how close a finger has to come to a pin, and a pointer */
const FINGER = 30;
const POINTER = 18;

/**
 * The surface over the globe, the map and the relief: one finger turns
 * them, two bring them closer, a tap picks the pin under it. When several
 * pins are under the same finger, their names fan out as keys. The names
 * are luggage tags, each on a string to its pin: where places are close the
 * strings get longer, so that no tag lies on another.
 */
export function Stage({
  hand,
  view,
  label,
  named,
  chosen,
  onPick,
  onView,
  still,
  faced,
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
  /** the map or the chest was touched, behind the globe */
  onView: (v: View) => void;
  /** false while the camera walks from one to the other: names wait until it's there */
  still: () => boolean;
  /** goes up when something else turned it back to the place that's open */
  faced: number;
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
  const calm = useRef(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => void (calm.current = m.matches);
    read();
    m.addEventListener("change", read);
    return () => m.removeEventListener("change", read);
  }, []);
  const [fan, setFan] = useState<{ ids: string[]; x: number; y: number } | null>(null);
  const [close, setClose] = useState(false);
  /** turned away from the place that's open */
  const [away, setAway] = useState(false);
  const fanRef = useRef<HTMLDivElement>(null);

  /* ── the names ── */
  const sizes = useRef(new Map<string, number>());
  const hung = useRef(new Map<string, Hung>());
  const last = useRef("?");
  const before = useRef(0);
  const keysAt = useRef<[number, number, number, number][]>([]);
  const near = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const again = () => {
      sizes.current.clear();
      last.current = "?";
      keysAt.current = [...document.querySelectorAll(".at-near .k-key, .at-views, .at-stamp, .os-bare-tools > *")].map((el) => {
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
    const now = performance.now();
    const dt = Math.min(0.05, (now - before.current) / 1000);
    before.current = now;
    const spots = still() ? hand.spots() : [];
    shown.current = spots;
    const key = spots.map((s) => `${s.x.toFixed(1)},${s.y.toFixed(1)},${+s.on}`).join(";");
    if (key === last.current) return;
    const at = new Map(spots.map((s) => [s.id, s]));
    // (the keys in front of it stay clear of names)
    const taken: [number, number, number, number][] = keysAt.current.slice();
    const W = window.innerWidth;
    const box = grip.current.getBoundingClientRect();
    // (beside a card the hand reaches as far as its edge: names keep clear of it)
    const left = box.left > 0 ? box.left + 30 : 6;
    const pins = spots.filter((s) => s.on);
    const crowd = named.length > 14 && hand.zoomed(view) < 1.7;
    let room = crowd ? 7 : 99;
    let moving = false;
    // the one that's open first, then home, then those that have theirs already: a tag doesn't come and go for nothing
    const order = named
      .map((n) => ({ n, w: (n.id === chosen ? 4 : 0) + (n.tone === "home" ? 2 : 0) + (hung.current.has(n.id) ? 1 : 0) }))
      .sort((p, q) => q.w - p.w);
    for (const { n } of order) {
      const el = flags.current.get(n.id);
      if (!el) continue;
      const s = at.get(n.id);
      let w = sizes.current.get(n.id);
      if (!w) sizes.current.set(n.id, (w = (el.lastElementChild as HTMLElement).offsetWidth));
      const was = hung.current.get(n.id);
      let best: { cost: number; at: number; side: 1 | -1; x: number; y: number } | null = null;
      if (s?.on && room > 0 && s.x > box.left && s.x < box.right && s.y > box.top - 10 && s.y < box.bottom)
        for (let k = 0; k < HANGS.length; k++)
          for (const side of [1, -1] as const) {
            const dy = HANGS[k];
            if (Math.abs(dy) > (crowd ? 46 : Math.max(70, box.height * 0.3))) continue;
            const dx = side * (22 + Math.abs(dy) * 0.22);
            const x = side > 0 ? s.x + dx - 11 : s.x + dx - w + 11;
            const y = s.y + dy - TALL / 2;
            if (x < left || x + w > W - 6 || y < box.top || y + TALL > box.bottom + 6) continue;
            if (taken.some(([p, q, r, d]) => x < p + r + 4 && p < x + w + 4 && y < q + d && q < y + TALL)) continue;
            const over = pins.filter((q) => q.id !== n.id && q.x > x - 6 && q.x < x + w + 6 && q.y > y + 2 && q.y < y + TALL - 2).length;
            const cost = Math.abs(dy) + (side < 0 ? 8 : 0) + over * 26 - (was?.at === k && was.side === side ? 30 : 0);
            if (!best || cost < best.cost) best = { cost, at: k, side, x: dx, y: dy };
          }
      if (!best || !s) {
        if (was) {
          hung.current.delete(n.id);
          delete el.dataset.on;
        }
        continue;
      }
      room--;
      // (a new place for the tag: it swings over, in step with the pin)
      const h: Hung = was ?? { x: best.x, y: best.y, toX: 0, toY: 0, side: best.side, at: 0, box: [0, 0, 0, 0] };
      if (h.side !== best.side) h.x = best.x;
      Object.assign(h, { toX: best.x, toY: best.y, side: best.side, at: best.at });
      const by = calm.current ? 1 : 1 - Math.exp(-16 * dt);
      for (const [v, to] of [["x", "toX"], ["y", "toY"]] as const) {
        h[v] = Math.abs(h[to] - h[v]) < 0.4 ? h[to] : h[v] + (h[to] - h[v]) * by;
        if (h[v] !== h[to]) moving = true;
      }
      const x = h.side > 0 ? h.x - 11 : h.x - w + 11;
      h.box = [s.x + x, s.y + h.y - TALL / 2, w, TALL];
      taken.push([s.x + (h.side > 0 ? h.toX - 11 : h.toX - w + 11), s.y + h.toY - TALL / 2, w, TALL]);
      const [string, tag] = el.children as unknown as [HTMLElement, HTMLElement];
      el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      string.style.transform = `rotate(${Math.atan2(h.y, h.x).toFixed(3)}rad) scaleX(${(Math.hypot(h.x, h.y) / 100).toFixed(3)})`;
      tag.style.transform = `translate(${x.toFixed(1)}px, calc(${h.y.toFixed(1)}px - 50%))`;
      el.dataset.side = h.side > 0 ? "right" : "left";
      if (!was) {
        hung.current.set(n.id, h);
        el.dataset.on = "";
      }
    }
    // (one that's still swinging is looked at again next time)
    last.current = moving ? "?" : key;
  }, [hand, named, chosen, view, still]);
  useEffect(() => (hand ? onFrame(lay) : undefined), [hand, onFrame, lay]);

  /* ── the hand ── */
  const pick = useCallback(
    (x: number, y: number, reach: number) => {
      const names = new Map(named.map((n) => [n.id, n]));
      // a name is as good as its pin
      for (const [id, { box }] of hung.current) if (names.has(id) && x > box[0] - 2 && x < box[0] + box[2] + 2 && y > box[1] && y < box[1] + box[3]) return [id];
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

  // (kept to the side: a new picture halfway through a drag must not make the hand let go)
  const act = useRef({ pick, onPick, onView, view });
  useEffect(() => {
    act.current = { pick, onPick, onView, view };
  }, [pick, onPick, onView, view]);
  useEffect(() => {
    const el = grip.current;
    if (!el || !hand) return;
    const pick = (x: number, y: number, reach: number) => act.current.pick(x, y, reach);
    const near = () => setClose(hand.zoomed(act.current.view) > 1.02);
    const down = new Map<number, { x: number; y: number }>();
    let from: { x: number; y: number; at: number } | null = null;
    let moved = false;
    let apart = 0;
    let trail: { x: number; y: number; at: number }[] = [];
    let tapped = 0;
    // it answers at once, whatever comes of it
    let under: HTMLElement | undefined;
    const press = (id?: string) => {
      if (under) delete under.dataset.down;
      under = id ? flags.current.get(id) : undefined;
      if (under) under.dataset.down = "";
    };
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
        const ids = pick(e.clientX, e.clientY, e.pointerType === "mouse" ? POINTER : FINGER);
        press(ids.length === 1 ? ids[0] : undefined);
      } else {
        // (the second finger may be the first to move)
        if (!moved) hand.grab();
        moved = true;
        press();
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
        press();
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
        near();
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
        apart = 0;
        return;
      }
      press();
      delete el.dataset.held;
      if (moved) {
        const a0 = trail.find((q) => e.timeStamp - q.at < 90);
        const b0 = trail[trail.length - 1];
        // held still before letting go: it stays put
        const dt = a0 && b0 && e.timeStamp - b0.at < 60 ? (b0.at - a0.at) / 1000 : 0;
        hand.toss(dt > 0.004 ? (b0.x - a0!.x) / dt : 0, dt > 0.004 ? (b0.y - a0!.y) / dt : 0);
        return;
      }
      if (e.type !== "pointerup") return;
      const ids = pick(e.clientX, e.clientY, e.pointerType === "mouse" ? POINTER : FINGER);
      if (ids.length > 1) {
        blip("menu");
        setFan({ ids, x: e.clientX, y: e.clientY });
      } else {
        setFan(null);
        const other = ids.length ? null : hand.behind(e.clientX, e.clientY);
        if (ids.length) act.current.onPick(ids[0]);
        else if (other) act.current.onView(other);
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
      near();
    };
    let hot: HTMLElement | undefined;
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || down.size) return;
      const ids = pick(e.clientX, e.clientY, POINTER);
      el.dataset.over = ids.length || hand.behind(e.clientX, e.clientY) ? "pin" : "";
      const on = ids.length === 1 ? flags.current.get(ids[0]) : undefined;
      if (on === hot) return;
      if (hot) delete hot.dataset.hot;
      hot = on;
      if (hot) hot.dataset.hot = "";
    };
    el.addEventListener("pointerdown", start);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointermove", over);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    // (let go somewhere else, or taken away by the system)
    el.addEventListener("lostpointercapture", end);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", start);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointermove", over);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      el.removeEventListener("lostpointercapture", end);
      el.removeEventListener("wheel", wheel);
    };
  }, [hand, blip]);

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
  const [was, setWas] = useState(`${view}|${chosen}|${faced}`);
  if (was !== `${view}|${chosen}|${faced}`) {
    setWas(`${view}|${chosen}|${faced}`);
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
            className="at-flag"
            data-tone={n.tone}
            data-chosen={n.id === chosen || undefined}
          >
            <i />
            <b>{n.name}</b>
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
