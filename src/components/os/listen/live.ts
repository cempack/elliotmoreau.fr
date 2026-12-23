import type { TrackInfo } from "@/lib/spotify";
import { hearNow } from "@/hooks/useSpotifyStatus";
import { steady, whereNow, type Beat } from "./sync";

/**
 * What Elliot is playing this second. The menu bar's feed is up to a minute
 * old, which is fine for a title; following along needs the position too, so
 * whoever shows or plays it asks our server more often, and only while they do.
 */
export type Live = Beat & { track: TrackInfo };
let beat: Live | null = null;
let known = false;
/** the server's clock minus this one, in ms */
let skew = 0;
let starts: number[] = [];
let timer = 0;
let busy = false;
let next = 0;
const listeners = new Set<() => void>();
const asks = new Map<symbol, number>();

export const live = {
  get: () => beat,
  server: (): Live | null => null,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  /** whether the server has said anything yet, or can */
  get known() {
    return known;
  },
  /** where Elliot is in the song, in seconds */
  at: () => (beat ? whereNow(beat, Date.now() + skew) / 1000 : 0),
};

async function ask() {
  if (busy) return;
  // a hidden page has nobody to show it to, but it may still be playing along
  if (document.hidden && !following()) return plan();
  busy = true;
  const sent = Date.now();
  try {
    const r = await fetch("/api/listen/live", { cache: "no-store" });
    const j = (await r.json()) as { disabled?: true; track: TrackInfo | null; playing: boolean; at: number; clock: number };
    if (r.ok && !j.disabled) {
      const got = Date.now();
      const by = j.clock - (sent + got) / 2;
      // the quickest answers say best what time it is there
      skew = known && got - sent > 400 ? skew : by;
      known = true;
      let made: Live | null = null;
      if (j.track) {
        made = { track: j.track, url: j.track.url, progressMs: j.track.progressMs, durationMs: j.track.durationMs, playing: j.playing, at: j.at };
        if (j.playing) {
          const s = steady(beat?.url === made.url && beat.playing ? starts : [], j.at - made.progressMs);
          starts = s.starts;
          made.progressMs = Math.max(0, j.at - s.start);
        } else starts = [];
      }
      beat = made;
      hearNow(j.track ? { ...j.track, playing: j.playing } : null);
      listeners.forEach((l) => l());
    }
  } catch {
    // no answer: what was known still holds
  } finally {
    busy = false;
    plan();
  }
}
const following = () => Math.min(...asks.values()) <= FAST;
function plan() {
  window.clearTimeout(timer);
  if (!asks.size) return;
  let wait = Math.min(...asks.values());
  // the next song is news worth being early for
  if (beat?.playing && beat.durationMs) wait = Math.min(wait, Math.max(1200, beat.durationMs - live.at() * 1000 + 900));
  next = Date.now() + wait;
  timer = window.setTimeout(ask, wait);
}
const back = () => {
  if (!document.hidden && asks.size && Date.now() > next - 2000) void ask();
};

export const FAST = 5000;
export const SLOW = 12_000;
/** keep asking, this often, until the function returned is called */
export function watchLive(every: number) {
  const me = Symbol();
  if (!asks.size) document.addEventListener("visibilitychange", back);
  asks.set(me, every);
  void ask();
  return () => {
    asks.delete(me);
    if (!asks.size) {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    }
  };
}
/** ask right now */
export const askLive = () => void ask();
/** the first answer, or two seconds without one */
export const knowLive = () =>
  new Promise<void>((done) => {
    if (known) return done();
    const stop = watchLive(SLOW);
    const over = () => {
      window.clearTimeout(late);
      un();
      stop();
      done();
    };
    const late = window.setTimeout(over, 2000);
    const un = live.subscribe(over);
  });
