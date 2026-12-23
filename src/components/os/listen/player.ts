import type { Engine, Heard } from "./engine";
import { clip } from "./clip";
import { tube } from "./tube";
import { FAST, askLive, knowLive, live, watchLive } from "./live";
import { NEAR, learn, shouldJump } from "./sync";

/**
 * Hearing what Elliot plays. One player for the whole site, so a song goes on
 * from one app to the next.
 *
 * Two ways to play it, behind the same functions:
 * - "tv": a small television whose screen is YouTube's own player, with the
 *   whole song for everyone. A song nobody can find there falls back to
 *   Spotify's player, on the same screen.
 * - "card": Spotify's player on a card by the Dock, as it was before.
 *
 * Listening to the song Elliot is playing right now means listening along:
 * from the same second, through every skip and pause. Any other song is a
 * record, and plays from its start.
 */
export const SCREEN = "tv" as "tv" | "card";

export type Song = { title: string; artist: string; url: string; cover?: string };
export type Listening = {
  queue: Song[];
  at: number;
  /** waiting: asked for, nothing heard yet · blocked: the player didn't load */
  state: "off" | "waiting" | "playing" | "paused" | "blocked";
  /** going along with what Elliot plays */
  along: boolean;
  /**
   * why it's quiet: the phone wants a tap on the screen itself, nobody has
   * this song, Elliot paused, or Elliot's next song hasn't started
   */
  hint: null | "tap" | "missing" | "elliot" | "soon";
  /** whose player is on the screen */
  by: "tube" | "clip" | null;
};

const OFF: Listening = { queue: [], at: 0, state: "off", along: false, hint: null, by: null };
let now = OFF;
let engine: Engine | null = null;
let host: HTMLElement | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<Listening>) {
  now = { ...now, ...next };
  listeners.forEach((l) => l());
}
export const listening = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  get: () => now,
  server: () => OFF,
};

/** only a song has a page Spotify can play: not a local file, nor a missing link */
export const playable = (url: string | undefined) => !!url && /^https:\/\/open\.spotify\.com\/(intl-\w+\/)?track\/\w+/.test(url);
/** where the visitor is in the song, in seconds; null until the player knows */
export const position = () => (now.state === "off" ? null : (engine?.time() ?? null));
/** Elliot is playing this one as we speak */
const onAir = (url: string | undefined) => !!url && !!live.get()?.playing && live.get()!.url === url;

/* ── playing ── */

/** the screen is on and in sight: a player may not start before that */
let sight = false;
let whenSeen: (() => void)[] = [];
export function inSight(yes: boolean) {
  sight = yes;
  if (yes) whenSeen.splice(0).forEach((f) => f());
}
const seen = () => new Promise<void>((f) => (sight || SCREEN === "card" ? f() : whenSeen.push(f)));

/** what the visitor did by hand wins over what Elliot does */
let byHand = false;
/** the song came up by itself, so one that can't be played is passed over */
let rolling = false;
let turn = 0;

async function start(from?: () => number) {
  const song = now.queue[now.at];
  if (!song || !host) return;
  const mine = ++turn;
  await seen();
  if (mine !== turn || now.state === "off") return;
  const by = SCREEN === "tv" ? "tube" : "clip";
  if (now.by !== by || !engine) fit(by);
  jumped = performance.now();
  settled = false;
  engine!.play(song, host, from?.());
}
function fit(by: "tube" | "clip") {
  engine?.close();
  const made: Engine = by === "tube" ? tube((h) => engine === made && heard(h)) : clip((h) => engine === made && heard(h), SCREEN === "tv" ? 152 : 80);
  engine = made;
  set({ by });
}

function heard(h: Heard) {
  if (now.state === "off") return;
  if (h === "playing") {
    // someone pressed play on the screen itself while Elliot's own player rests
    rolling = false;
    if (now.state !== "playing") since = performance.now();
    if (now.state !== "playing" || now.hint) set({ state: "playing", hint: null });
  } else if (h === "paused") {
    if (now.state === "waiting" && now.hint === "soon") return;
    if (now.state === "playing" && !hushed) byHand = true;
    set({ state: "paused" });
  } else if (h === "waiting") {
    if (now.state !== "playing") set({ state: "waiting" });
  } else if (h === "tap") set({ state: "waiting", hint: "tap" });
  else if (h === "blocked") set({ state: "blocked", hint: null });
  else if (h === "ended") {
    if (now.along) {
      set({ state: "waiting", hint: "soon" });
      askLive();
    } else if (now.at < now.queue.length - 1) {
      rolling = true;
      go(now.at + 1);
    } else set({ state: "paused" });
  } else if (h === "missing") {
    if (now.along) return set({ state: "waiting", hint: "missing" });
    if (rolling && now.at < now.queue.length - 1) return go(now.at + 1);
    // not on YouTube, or nobody has written down where: Spotify's player has at least a part of it
    const song = now.queue[now.at];
    fit("clip");
    if (host) engine!.play(song, host);
    set({ state: "waiting", hint: null });
  }
}

/* ── listening along ── */
let unwatch: (() => void) | null = null;
let ticking = 0;
let jumped = 0;
/** how long a jump takes to be heard, in seconds; learnt as it goes */
let lead = 0.9;
/** when it last began to play, and whether that start has been checked */
let since = 0;
let settled = false;
let before = 0;
/** the last jump is still to be measured */
let measure = false;
/** this pause is ours, not the visitor's */
let hushed = false;

function along(yes: boolean) {
  if (yes === !!unwatch) return;
  if (!yes) {
    unwatch?.();
    unwatch = null;
    window.clearInterval(ticking);
    return;
  }
  unwatch = watchLive(FAST);
  ticking = window.setInterval(tick, 1000);
}
const there = () => live.at() + lead;

function tick() {
  const b = live.get();
  if (now.state === "off" || !b) return;
  const song = now.queue[now.at];
  if (b.url !== song?.url) {
    // Elliot put something else on; a song without a page can't be looked up
    hushed = false;
    byHand = false;
    set({ queue: [{ title: b.track.title, artist: b.track.artist, url: b.url, cover: b.track.cover || b.track.image }], at: 0, state: "waiting", hint: null });
    if (playable(b.url)) void start(there);
    else {
      engine?.pause();
      set({ hint: "missing" });
    }
    return;
  }
  if (now.state === "blocked" || now.hint === "missing" || now.hint === "tap" || byHand) return;
  if (!b.playing) {
    if (now.state === "playing") {
      hushed = true;
      engine?.pause();
      set({ state: "paused", hint: "elliot" });
    }
    return;
  }
  if (now.hint === "elliot" || (now.hint === "soon" && live.at() < 20)) {
    hushed = false;
    set({ state: "waiting", hint: null });
    return jump();
  }
  const t = engine?.time();
  if (now.state !== "playing" || !t) return;
  // an ad, or a hiccup: the song itself isn't moving
  const moved = t.at - before;
  before = t.at;
  if (moved < 0.5 || moved > 1.6 || performance.now() - since < 1500) return;
  const ago = (performance.now() - jumped) / 1000;
  if (ago < 3) return;
  const off = t.at - live.at();
  // a film with an opening scene, or another cut: near enough is all it can be
  const exact = !b.durationMs || Math.abs(t.of - b.durationMs / 1000) < 3;
  // it may have waited for a tap or for an ad: put that right at once
  if (!settled) {
    settled = true;
    if (exact && Math.abs(off) > NEAR) return jump();
  }
  if (measure && Math.abs(off) < 6) {
    measure = false;
    if (Math.abs(off) > 0.5) lead = learn(lead, off);
    if (Math.abs(off) <= NEAR) return;
  }
  if (shouldJump(off, ago, exact)) jump();
}
function jump() {
  jumped = performance.now();
  measure = true;
  engine?.seek(there());
  engine?.resume();
}

/* ── what the rest of the site calls ── */
let asked = false;

/** `songs`, from the one at `at`, one after the other; the one Elliot is playing now is followed instead */
export function listen(songs: Song[], at = 0) {
  const from = songs[at];
  if (!playable(from?.url)) return;
  byHand = hushed = rolling = false;
  measure = true;
  if (SCREEN === "tv") {
    if (onAir(from.url)) {
      set({ queue: [from], at: 0, state: "waiting", hint: null, along: true });
      along(true);
      return void start(there);
    }
    // pressed somewhere that doesn't follow Elliot's player: find out first
    if (!live.known && !asked) {
      asked = true;
      set({ queue: [from], at: 0, state: "waiting", hint: null, along: false });
      const mine = ++turn;
      return void knowLive().then(() => mine === turn && listen(songs, at));
    }
  }
  along(false);
  const queue = songs.filter((s, i) => playable(s.url) && (i === at || s.url !== songs[i - 1]?.url));
  set({ queue, at: queue.indexOf(from), state: "waiting", hint: null, along: false });
  void start();
}
function go(at: number) {
  if (!now.queue[at]) return;
  set({ at, state: "waiting", hint: null });
  void start();
}
export const next = () => {
  rolling = false;
  go(now.at + 1);
};
export function toggle() {
  if (now.state === "playing") {
    byHand = true;
    engine?.pause();
  } else if (now.along) {
    byHand = false;
    hushed = false;
    // back to where Elliot is by now, not to where the visitor left
    if (live.get()?.playing) jump();
    else engine?.resume();
  } else engine?.resume();
}
export function stop() {
  turn++;
  whenSeen = [];
  along(false);
  engine?.close();
  engine = null;
  host?.replaceChildren();
  set(OFF);
}
/**
 * Something of ours covers the screen (a menu, a dialog): it may not play
 * unseen, so it waits, and goes on once it's in sight again.
 */
let covered = false;
export function cover(yes: boolean) {
  if (yes === covered) return;
  covered = yes;
  if (yes && now.state === "playing") {
    hushed = true;
    engine?.pause();
  } else if (!yes && hushed && now.hint !== "elliot") {
    hushed = false;
    byHand = false;
    if (now.along && live.get()?.playing) jump();
    else engine?.resume();
  }
}
/** where the frame goes; it stays there for as long as the site is open */
export function seat(el: HTMLElement | null) {
  host = el;
}
