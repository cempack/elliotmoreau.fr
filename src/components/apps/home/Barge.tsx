"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { useSiteData } from "@/components/os/SiteData";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { loc } from "@/lib/content";
import { skyLight } from "@/components/os/wallpaper/light";
import { pinnedMs, river, sunScrub, type River } from "@/components/os/wallpaper/sunClock";
import { useSky } from "@/components/os/sky";
import { LED_CELL, ledCells } from "@/components/os/terminal/led";
import { BARGE_H, bargeWidth, FREEBOARD, LIVERIES, paintBarge } from "./barge";

/**
 * The barges on the Garonne bring the news. One comes out of the Canal de
 * Brienne's lock, by the Daurade, and crosses to the far quay with one
 * thing written on her side: the song playing, the last push, the latest
 * post, what Elliot is building. She's a link to it. The next one sets out
 * once she's gone. Under reduced motion the first stays moored midstream.
 */

const FPS = 12;
/** art pixels a second */
const SPEED = 11;

type Cargo = { kind: keyof typeof LIVERIES; text: string; label: string; href: string };

export function useCargo(): Cargo[] {
  const { t, lang, path } = useI18n();
  const data = useSiteData();
  const { track, playing } = useSpotifyStatus(data.spotify);
  const b = t.home.barge;
  return useMemo(() => {
    const list: Cargo[] = [];
    const add = (kind: Cargo["kind"], text: string | undefined, what: string, href: string) => {
      if (text?.trim()) list.push({ kind, text: text.trim(), label: `${what}: ${text.trim()}`, href });
    };
    if (track) add("music", track.title, playing ? b.playing : b.played, path("/now"));
    const push = data.activity;
    if (push) {
      const shown = data.repos.some((r) => r.name === push.repo);
      add("code", push.message || push.repo, b.push.replace("{repo}", push.repo), path("/work") + (shown ? `?repo=${encodeURIComponent(push.repo)}` : ""));
    }
    const post = data.posts[0];
    if (post) add("post", post.title, b.post, path(`/blog/${post.slug}`));
    add("focus", loc(data.now.focus.title, lang) || data.now.focus.name, b.building.replace("{name}", data.now.focus.name), path("/now"));
    return list;
  }, [track, playing, data, b, lang, path]);
}

export function Barge() {
  const water = useSyncExternalStore(river.subscribe, river.get, () => null);
  const cargo = useCargo();
  const [turn, setTurn] = useState(0);
  if (!water || !cargo.length) return null;
  const load = cargo[turn % cargo.length];
  return <Crossing key={`${turn}-${water.W}x${water.H}`} water={water} load={load} first={turn === 0} onGone={() => setTurn((n) => n + 1)} />;
}

function Crossing({ water, load, first, onGone }: { water: River; load: Cargo; first: boolean; onGone: () => void }) {
  const { cell, W, H, yw } = water;
  const { mode } = useSky();
  const canvas = useRef<HTMLCanvasElement>(null);
  const boat = useRef<HTMLAnchorElement>(null);
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });

  // her lane: between the bridge and the dock, from quay wall to quay wall
  const lane = useMemo(() => {
    const dock = H - Math.round((W * cell < 768 ? 78 : 84) / cell);
    const row = Math.round(water.water + (dock - water.water) * (W * cell < 768 ? 0.86 : 0.66));
    let l = 0;
    while (l < W && yw[l] > row) l++;
    let r = W - 1;
    while (r > l && yw[r] > row) r--;
    return { row, l, r: r + 1 };
  }, [W, H, cell, yw, water.water]);
  const chars = Math.min(ledCells(load.text).length, Math.max(8, Math.min(22, Math.floor((lane.r - lane.l - 52) / LED_CELL))));
  const width = bargeWidth(chars);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    const el = boat.current;
    if (!ctx || !el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const over = Math.max(0, ledCells(load.text).length - chars) * LED_CELL;
    // moored, a long title can't scroll: it ends on a whole word instead
    const text = still && over ? load.text.slice(0, chars).replace(/\s+\S*$/, "") : load.text;
    let frame = 0;
    const paint = () => {
      const ms = sunScrub.get() ?? (mode === "auto" ? Date.now() : pinnedMs(mode, new Date()));
      const s = skyLight(ms);
      // a long title reads to its end, waits, then starts again
      const beat = over && !still ? frame % (over * 2 + 72) : 0;
      const scroll = over && !still ? Math.max(0, Math.min(over, Math.floor((beat - 36) / 2))) : 0;
      paintBarge(ctx, { text, chars, scroll, livery: LIVERIES[load.kind], frame, light: { amb: s.amb, sun: s.sunTint, sunUp: s.sunUp, dark: s.sun.elevation < 3 } });
    };
    paint();
    const span = lane.r - lane.l;
    if (still) {
      el.style.transform = `translateX(${Math.round((span - width) / 2) * cell}px)`;
      const id = window.setInterval(paint, 60_000);
      return () => window.clearInterval(id);
    }
    const total = span + width;
    const run = el.animate([{ transform: `translateX(${-width * cell}px)` }, { transform: `translateX(${span * cell}px)` }], {
      duration: (total / SPEED) * 1000,
      easing: `steps(${total})`,
      fill: "both",
    });
    // the first is already on her way when the desk appears
    if (first) run.currentTime = ((width + span * 0.12) / SPEED) * 1000;
    run.onfinish = () => window.setTimeout(() => gone.current(), 5000);
    const hold = () => (el.matches(":hover, :focus-visible") ? run.pause() : run.playState === "paused" && run.play());
    const events = ["pointerenter", "pointerleave", "focus", "blur"] as const;
    events.forEach((e) => el.addEventListener(e, hold));
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      frame++;
      paint();
    }, 1000 / FPS);
    return () => {
      run.onfinish = null;
      run.cancel();
      window.clearInterval(timer);
      events.forEach((e) => el.removeEventListener(e, hold));
    };
  }, [load.text, load.kind, chars, width, cell, lane, mode, first]);

  return (
    <div className="wd-river" style={{ left: lane.l * cell, width: (lane.r - lane.l) * cell, top: (lane.row - FREEBOARD) * cell, height: BARGE_H * cell }}>
      <Link ref={boat} href={load.href} className="wd-barge" aria-label={load.label} title={load.label} transitionTypes={["app-open"]} style={{ width: width * cell, transform: `translateX(${-width * cell}px)` }}>
        <canvas ref={canvas} width={width} height={BARGE_H} aria-hidden />
      </Link>
    </div>
  );
}
