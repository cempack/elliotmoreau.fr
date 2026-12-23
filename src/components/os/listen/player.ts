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
  /** waiting: asked for, but the song isn't moving · blocked: the player didn't load */
  state: "off" | "waiting" | "playing" | "paused" | "blocked";
  /** going along with what Elliot plays */
  along: boolean;
  /**
   * why it's quiet:
   * tap: the browser wants a tap on the screen itself · slow: it should have started, so an ad is on or it needs that tap
   * stall: it stopped moving by itself · missing: nobody has the whole song
   * elliot: Elliot paused · soon: Elliot's next song hasn't started · gone: Elliot has stopped listening
   */
  hint: null | "tap" | "slow" | "stall" | "missing" | "elliot" | "soon" | "gone";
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
const song = (): Song | undefined => now.queue[now.at];

/** only a song has a page Spotify can play: not a local file, nor a missing link */
export const playable = (url: string | undefined) => !!url && /^https:\/\/open\.spotify\.com\/(intl-\w+\/)?track\/\w+/.test(url);
/** where the visitor is in the song, in seconds; null until the player knows */
export const position = () => (now.state === "off" || now.hint === "missing" || loaded !== song()?.url ? null : (engine?.time() ?? null));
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

/** the song that is in the player, which may still be the one before */
let loaded = "";
/** it has been heard since it was put in */
let began = false;
/** the visitor paused: that wins over what Elliot does */
let byHand = false;
/** this pause is ours, not the visitor's */
let hushed = false;
/** the song came up by itself, so one that can't be played is passed over */
let rolling = false;
let turn = 0;

async function start(from?: () => number) {
  const it = song();
  if (!it || !host) return;
  const mine = ++turn;
  began = false;
  // the song before stops now, not once this one has been found
  if (loaded && loaded !== it.url) engine?.pause();
  await seen();
  if (mine !== turn || now.state === "off") return;
  const by = SCREEN === "tv" ? "tube" : "clip";
  if (now.by !== by || !engine) fit(by);
  loaded = it.url;
  jumped = performance.now();
  settled = false;
  engine!.play(it, host, from?.());
}
function fit(by: "tube" | "clip") {
  engine?.close();
  const made: Engine = by === "tube" ? tube((h) => engine === made && heard(h)) : clip((h) => engine === made && heard(h), SCREEN === "tv" ? 152 : 80);
  engine = made;
  set({ by });
}
/** plays on: from where Elliot is by now, or from where it was left */
function goOn() {
  byHand = hushed = false;
  const same = loaded === song()?.url;
  if (now.along && live.get()?.playing) {
    if (same) jump();
    else {
      set({ state: "waiting", hint: null });
      void start(there);
    }
  } else if (same) engine?.resume();
  else {
    set({ state: "waiting", hint: null });
    void start();
  }
}

function heard(h: Heard) {
  if (now.state === "off") return;
  if (h === "playing") {
    if (covered) {
      hushed = true;
      return engine?.pause();
    }
    if (now.hint === "elliot" || now.hint === "gone") {
      // it was still loading when Elliot paused
      if (!began || performance.now() - rested < 1200) {
        began = true;
        return engine?.pause();
      }
      // pressed on the screen itself while Elliot's own player rests: the visitor goes on alone
      alone();
    }
    const back = byHand;
    byHand = hushed = rolling = false;
    if (loaded !== song()?.url) return goOn();
    began = true;
    if (now.state !== "playing") since = performance.now();
    if (now.state !== "playing" || now.hint) set({ state: "playing", hint: null });
    still = 0;
    if (back && now.along && live.get()?.playing) jump();
  } else if (h === "paused") {
    // (YouTube also says so of a song that is only being put in)
    if (!began || now.hint === "soon" || now.hint === "missing") return;
    if (!hushed) byHand = true;
    set({ state: "paused", hint: hushed ? now.hint : null });
  } else if (h === "waiting") {
    if (now.state !== "playing" && !began) set({ state: "waiting" });
  } else if (h === "tap" || h === "slow") {
    if (now.hint !== "elliot" && now.hint !== "gone") set({ state: "waiting", hint: h });
  } else if (h === "blocked") {
    // Spotify's player, the last resort, didn't come either: what's left to say is that the song wasn't found
    set(now.by === "clip" && SCREEN === "tv" ? { state: "waiting", hint: "missing" } : { state: "blocked", hint: null });
  } else if (h === "ended") {
    if (now.along) {
      soon = performance.now();
      set({ state: "waiting", hint: "soon" });
      askLive();
    } else if (now.at < now.queue.length - 1) {
      rolling = true;
      go(now.at + 1);
    } else {
      byHand = true;
      set({ state: "paused", hint: null });
    }
  } else if (h === "missing") {
    const it = song();
    if (now.along || !it) return set({ state: "waiting", hint: "missing" });
    if (rolling && now.at < now.queue.length - 1) return go(now.at + 1);
    // not on YouTube, or nobody has written down where: Spotify's player has at least a part of it
    fit("clip");
    if (host) engine!.play(it, host);
    set({ state: "waiting", hint: null });
  }
}

/* ── every second, while something is on ── */
let unwatch: (() => void) | null = null;
let ticking = 0;
let jumped = 0;
/** how long a jump takes to be heard, in seconds; learnt as it goes */
let lead = 0.9;
/** when it last began to play, and whether that start has been checked */
let since = 0;
let settled = false;
/** where the song was, and when, a second ago */
let before = { at: 0, when: 0 };
/** for how many seconds it hasn't moved */
let still = 0;
/** the last jump is still to be measured */
let measure = false;
/** when we paused because Elliot did, when the song ended, and since when nothing is on Elliot's player */
let rested = 0;
let soon = 0;
let empty = 0;

function along(yes: boolean) {
  if (yes === !!unwatch) return;
  if (yes) unwatch = watchLive(FAST);
  else {
    unwatch?.();
    unwatch = null;
  }
}
/** from here on it's the visitor's own record */
function alone() {
  along(false);
  hushed = false;
  set({ along: false, hint: null });
}
const there = () => live.at() + lead;

function tick() {
  const t = loaded === song()?.url ? engine?.time() : null;
  const when = performance.now();
  const went = t ? (t.at - before.at) / Math.max(0.2, (when - before.when) / 1000) : 0;
  before = { at: t?.at ?? 0, when };
  const moves = went > 0.5 && went < 1.6;
  if (now.by === "tube" && t && began) {
    // an ad, or a bad connection: what turns with the music stops with it
    still = went > 0.2 ? 0 : still + 1;
    if (now.state === "playing" && still >= 2) set({ state: "waiting", hint: "stall" });
    else if (now.state === "waiting" && now.hint === "stall" && moves) set({ state: "playing", hint: null });
  }
  if (now.along) follow(moves ? t : null);
}

/** `t`: where the visitor is, while the song moves */
function follow(t: { at: number; of: number } | null | undefined) {
  const b = live.get();
  const clock = performance.now();
  if (!b) {
    // between two songs there may be nothing for a moment
    if (!live.known) return;
    empty ||= clock;
    if (clock - empty > 6000) rest("gone");
    return;
  }
  empty = 0;
  if (b.url !== song()?.url) {
    // Elliot put something else on; a song without a page can't be looked up
    set({ queue: [{ title: b.track.title, artist: b.track.artist, url: b.url, cover: b.track.cover || b.track.image }], at: 0, hint: null });
    // whoever paused is left in peace, with the new record in front
    if (byHand) return set({ state: "paused" });
    if (!b.playing) {
      set({ state: "playing" });
      return rest("elliot");
    }
    hushed = false;
    set({ state: "waiting" });
    if (playable(b.url)) return void start(there);
    engine?.pause();
    return set({ hint: "missing" });
  }
  if (now.state === "blocked" || now.hint === "missing" || byHand || covered) return;
  if (now.hint === "soon") {
    // the same song once more
    if (b.playing && live.at() < 20) return goOn();
    // the record is over and nothing follows it
    if (clock - soon > (b.playing ? 25_000 : 5000)) rest("gone");
    return;
  }
  if (!b.playing) return rest("elliot");
  if (now.hint === "elliot" || now.hint === "gone") {
    // (an answer from before may still say it plays, at its very end)
    if (b.durationMs && live.at() > b.durationMs / 1000 - 3) return;
    set({ state: "waiting", hint: null });
    return goOn();
  }
  if (now.state !== "playing" || !t || clock - since < 1500) return;
  const ago = (clock - jumped) / 1000;
  if (ago < 3) return;
  const off = t.at - live.at();
  // a film with an opening scene, or another cut: near enough is all it can be
  const exact = !b.durationMs || Math.abs(t.of - b.durationMs / 1000) < 3;
  // it may have waited for a tap or for an ad: put that right at once
  if (!settled) {
    settled = true;
    if (Math.abs(off) > (exact ? NEAR : 6)) return jump();
  }
  if (measure && Math.abs(off) < 6) {
    measure = false;
    if (Math.abs(off) > 0.5) lead = learn(lead, off);
    if (Math.abs(off) <= NEAR) return;
  }
  if (shouldJump(off, ago, exact)) jump();
}
/** quiet, because Elliot is */
function rest(why: "elliot" | "gone") {
  if (byHand || now.state === "blocked" || now.hint === "missing" || now.hint === why) return;
  // gone after a pause is the same pause
  if (now.state !== "paused") {
    hushed = true;
    rested = performance.now();
    engine?.pause();
  }
  set({ state: "paused", hint: why });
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
  empty = 0;
  if (!ticking) ticking = window.setInterval(tick, 1000);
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
/** pause, or go on: back to where Elliot is by now, not to where the visitor left */
export function toggle() {
  if (now.state === "blocked") {
    set({ state: "waiting", hint: null });
    void start(now.along ? there : undefined);
  } else if (now.state === "playing" || (now.state === "waiting" && now.hint === "stall")) {
    byHand = true;
    engine?.pause();
    set({ state: "paused", hint: null });
  } else {
    if (now.along && !live.get()?.playing) alone();
    goOn();
  }
}
export function stop() {
  turn++;
  whenSeen = [];
  window.clearInterval(ticking);
  ticking = 0;
  along(false);
  engine?.close();
  engine = null;
  loaded = "";
  began = byHand = hushed = false;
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
  if (yes) {
    if (now.state !== "playing") return;
    hushed = true;
    engine?.pause();
  } else if (hushed && now.state !== "off" && now.hint !== "elliot" && now.hint !== "gone") goOn();
}
/** where the frame goes; it stays there for as long as the site is open */
export function seat(el: HTMLElement | null) {
  host = el;
}
