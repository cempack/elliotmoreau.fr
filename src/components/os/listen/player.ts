import { inBook, lookUp } from "./book";
import { Deck, type Heard } from "./deck";

/**
 * Hearing what Elliot plays: thirty seconds of each song, on the site's own
 * turntable. One player for the whole site; when an extract is over the next
 * record goes on.
 */
export type Song = { title: string; artist: string; url: string; cover?: string };
export type Listening = {
  queue: Song[];
  at: number;
  /** waiting: asked for, not heard yet · blocked: it didn't come */
  state: "off" | "waiting" | "playing" | "paused" | "blocked";
};

const OFF: Listening = { queue: [], at: 0, state: "off" };
let now = OFF;
let deck: Deck | null = null;
/** the needle is up between two records */
let between = 0;
/** the song came up by itself, so one that can't be played is passed over */
let rolling = false;
const listeners = new Set<() => void>();
/** between two records, in ms: about as long as turning one over */
const GAP = 700;

function set(next: Partial<Listening>) {
  now = { ...now, ...next };
  listeners.forEach((l) => l());
  session();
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

/** where the visitor is in the extract, in seconds; null when nothing is on */
export const position = () => (now.state === "playing" || now.state === "paused" ? (deck?.time() ?? null) : null);

const player = () => (deck ??= new Deck(heard));

function heard(h: Heard) {
  if (now.state === "off") return;
  if (h === "playing") {
    rolling = false;
    if (now.state !== "playing") set({ state: "playing" });
  } else if (h === "waiting") set({ state: "waiting" });
  else if (h === "paused") set({ state: "paused" });
  else if (h === "failed") {
    if (rolling && now.at < now.queue.length - 1) return go(now.at + 1);
    set({ state: "blocked" });
  } else if (now.at < now.queue.length - 1) {
    rolling = true;
    set({ at: now.at + 1, state: "waiting" });
    between = window.setTimeout(start, GAP);
  } else stop();
}

/** (called from the press itself whenever the extract is known: an iPhone gives sound to nothing later) */
function start() {
  window.clearTimeout(between);
  const it = song();
  if (!it) return;
  const x = inBook(it.url);
  if (x) return player().play(x.src);
  if (x === null) return heard("failed");
  void lookUp(it.url).then(() => {
    if (song() !== it || now.state !== "waiting") return;
    const found = inBook(it.url);
    if (found) player().play(found.src);
    else heard("failed");
  });
}
function go(at: number) {
  if (!now.queue[at]) return;
  set({ at, state: "waiting" });
  start();
}

/** someone is about to press Listen: the extract is fetched, unheard */
export function prepare(it: Song | undefined) {
  const x = now.state === "off" ? inBook(it?.url) : null;
  if (x) player().prepare(x.src);
}
/** `songs`, from the one at `at`, one after the other; those that can't be heard are passed over */
export function listen(songs: Song[], at = 0) {
  const from = songs[at];
  if (!from) return;
  rolling = false;
  const queue = songs.filter((s, i) => i === at || (!!inBook(s.url) && s.url !== songs[i - 1]?.url));
  set({ queue, at: queue.indexOf(from), state: "waiting" });
  start();
}
export const next = () => {
  rolling = false;
  go(now.at + 1);
};
export function toggle() {
  if (now.state === "blocked") go(now.at);
  else if (now.state === "playing") {
    deck?.pause();
    set({ state: "paused" });
  } else if (now.state === "paused") {
    set({ state: "waiting" });
    deck?.resume();
  } else stop();
}
export function stop() {
  window.clearTimeout(between);
  if (now.state === "off") return;
  deck?.close();
  set(OFF);
}

/* ── the lock screen, and the keys of a keyboard or a headset ── */
let named = "";
function session() {
  const m = typeof navigator === "undefined" ? undefined : navigator.mediaSession;
  if (!m || typeof MediaMetadata === "undefined") return;
  const it = song();
  if (now.state === "off" || !it) {
    m.metadata = null;
    m.playbackState = "none";
    named = "";
    return;
  }
  m.playbackState = now.state === "paused" || now.state === "blocked" ? "paused" : "playing";
  if (named === it.url) return;
  named = it.url;
  m.metadata = new MediaMetadata({ title: it.title, artist: it.artist, artwork: it.cover ? [{ src: it.cover }] : [] });
  const keys: [MediaSessionAction, () => void][] = [
    ["play", () => now.state === "paused" && toggle()],
    ["pause", () => now.state === "playing" && toggle()],
    ["nexttrack", next],
    ["stop", stop],
  ];
  for (const [k, run] of keys) {
    try {
      m.setActionHandler(k, run);
    } catch {
      // not a key this browser knows
    }
  }
}
