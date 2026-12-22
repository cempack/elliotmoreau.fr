/**
 * Hearing what Elliot plays: Spotify's own embedded player, driven through its
 * iFrame API (developer.spotify.com/documentation/embeds). One player for the
 * whole site, so a song goes on from one app to the next.
 *
 * Nothing is asked of Spotify until a visitor presses Listen. Spotify decides
 * how much they hear: the whole song when they're signed in, a clip otherwise.
 */
export type Song = { title: string; artist: string; url: string; cover?: string };
export type Listening = {
  queue: Song[];
  at: number;
  /** waiting: asked for, nothing heard yet · blocked: Spotify's player didn't load */
  state: "off" | "waiting" | "playing" | "paused" | "blocked";
};

type Update = { isPaused: boolean; position: number; duration: number };
type Controller = {
  loadEntity(url: string): void;
  play(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  destroy(): void;
  addListener(event: "ready" | "playback_started" | "error", run: () => void): void;
  addListener(event: "playback_update", run: (e: { data: Update }) => void): void;
};
type Api = { createController(el: HTMLElement, options: object, done: (c: Controller) => void): void };
declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: Api) => void;
  }
}

const SCRIPT = "https://open.spotify.com/embed/iframe-api/v1";
const OFF: Listening = { queue: [], at: 0, state: "off" };
/** how long Spotify may take before the card offers a link instead */
const PATIENCE = 12_000;

let now = OFF;
let api: Promise<Api> | null = null;
let controller: Controller | null = null;
let host: HTMLElement | null = null;
let timer = 0;
let last = { position: 0, duration: 0 };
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

function load() {
  api ??= new Promise<Api>((done, fail) => {
    window.onSpotifyIframeApiReady = done;
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onerror = () => {
      script.remove();
      api = null;
      fail(new Error("Spotify's player didn't load"));
    };
    document.head.append(script);
  });
  return api;
}

function watch() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => !controller && now.state === "waiting" && set({ state: "blocked" }), PATIENCE);
}

function heard({ isPaused, position, duration }: Update) {
  if (now.state === "off") return;
  // over: it stops at its end, or goes back to its start from there
  const over = isPaused && last.duration > 0 && last.position > last.duration - 1500 && (position < 500 || position > duration - 1500);
  last = { position, duration };
  if (over) {
    last = { position: 0, duration: 0 };
    if (now.at < now.queue.length - 1) return go(now.at + 1);
  }
  const state = isPaused ? (now.state === "waiting" && !position ? "waiting" : "paused") : "playing";
  if (state !== now.state) set({ state });
}

async function start() {
  const song = now.queue[now.at];
  if (!song) return;
  last = { position: 0, duration: 0 };
  if (controller) {
    controller.loadEntity(song.url);
    controller.play();
    return;
  }
  watch();
  try {
    const { createController } = await load();
    if (now.state === "off" || controller || !host) return;
    // Spotify swaps this element for its frame: it's made here so React never looks for it
    const seat = document.createElement("div");
    host.replaceChildren(seat);
    createController(seat, { url: now.queue[now.at].url, width: "100%", height: 80 }, (made) => {
      if (now.state === "off") return made.destroy();
      controller = made;
      made.addListener("playback_update", (e) => heard(e.data));
      made.addListener("ready", () => window.clearTimeout(timer));
      made.play();
    });
  } catch {
    if (now.state !== "off") set({ state: "blocked" });
  }
}

/** `songs`, from the one at `at`, one after the other */
export function listen(songs: Song[], at = 0) {
  const from = songs[at];
  if (!playable(from?.url)) return;
  const queue = songs.filter((s, i) => playable(s.url) && (i === at || s.url !== songs[i - 1]?.url));
  set({ queue, at: queue.indexOf(from), state: "waiting" });
  void start();
}
function go(at: number) {
  if (!now.queue[at]) return;
  set({ at, state: "waiting" });
  void start();
}
export const next = () => go(now.at + 1);
export function toggle() {
  if (now.state === "playing") controller?.pause();
  else controller?.resume();
}
export function stop() {
  window.clearTimeout(timer);
  controller?.destroy();
  controller = null;
  host?.replaceChildren();
  set(OFF);
}
/** where the frame goes; it stays there for as long as the site is open */
export function seat(el: HTMLElement | null) {
  host = el;
}
