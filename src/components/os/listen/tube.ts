import { songId } from "@/lib/listen/score";
import { PATIENCE, script, type Engine, type Tell } from "./engine";

/**
 * YouTube's own embedded player, driven through its IFrame API
 * (developers.google.com/youtube/iframe_api_reference): whole songs, for
 * everyone. It is used as it comes: visible, at least 200 px each way, with
 * nothing in front of it and none of its own controls taken away.
 *
 * Nothing is asked of YouTube before a visitor reaches for Listen (a pointer
 * over it, a finger on the record), and the video comes from its no-cookie
 * address.
 */
type Player = {
  cueVideoById(o: { videoId: string; startSeconds?: number }): void;
  loadVideoById(o: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, ahead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy(): void;
};
type Yt = { Player: new (el: HTMLElement, o: object) => Player };
declare global {
  interface Window {
    YT?: Yt;
    onYouTubeIframeAPIReady?: () => void;
  }
}
const load = script("https://www.youtube.com/iframe_api", (done) => {
  window.onYouTubeIframeAPIReady = done;
});

const [ENDED, PLAYING, PAUSED, BUFFERING] = [0, 1, 2, 3];
/** by then it plays, unless an ad is on or a phone waits for a tap on the player itself */
const LATE = 3600;

/** what our server has already found, for every song Elliot played lately: asked for once, when Now or the music's menu opens */
let book: Record<string, string[]> = {};
let reading: Promise<void> | null = null;
export const readBook = () =>
  (reading ??= fetch("/api/listen/match")
    .then(async (r) => {
      if (!r.ok) throw new Error(`match: ${r.status}`);
      book = ((await r.json()) as { songs: Record<string, string[]> }).songs;
      // songs that came on since are in the next one
      window.setTimeout(() => (reading = null), 90_000);
    })
    .catch(() => {
      reading = null;
    }));
/** whether the song can be heard here, once that's known */
export const inBook = (url: string | undefined) => {
  const v = book[songId(url) ?? ""];
  return v && v.length > 0;
};

/** the videos that are this song, best first; asked of our own server. Fails when nobody could be asked. */
const answers = new Map<string, Promise<string[]>>();
export function videosOf(url: string) {
  const id = songId(url);
  if (!id) return Promise.resolve([]);
  if (book[id]?.length) return Promise.resolve(book[id]);
  const have = answers.get(id);
  if (have) return have;
  const ask = fetch(`/api/listen/match?song=${id}`, { signal: AbortSignal.timeout(20_000) }).then(async (r) => {
    if (!r.ok && r.status !== 404) throw new Error(`match: ${r.status}`);
    return ((await r.json()) as { picks: { id: string }[] }).picks.map((p) => p.id);
  });
  answers.set(id, ask);
  ask.then(
    // a "no" may only have been a bad moment
    (ids) => ids.length || window.setTimeout(() => answers.delete(id), 60_000),
    () => answers.delete(id)
  );
  return ask;
}

export function tube(tell: Tell): Engine {
  let player: Player | null = null;
  let ready = false;
  let dead = false;
  let turn = 0;
  let patience = 0;
  let late = 0;
  let ids: string[] = [];
  /** the video that was put in last */
  let shown = "";
  /** and hasn't been started */
  let still = false;
  let from = 0;
  let asked = 0;
  /** the visitor has pressed; until then the video is only put in, and stays still */
  let wanted = false;

  const watch = () => {
    window.clearTimeout(late);
    late = window.setTimeout(() => !dead && player?.getPlayerState() !== PLAYING && tell("slow"), LATE);
  };
  /** the start, moved on by however long it took to get here */
  const start = () => (from ? from + (performance.now() - asked) / 1000 : 0);
  const show = (host: HTMLElement) => {
    if (!ids.length) {
      window.clearTimeout(late);
      return tell("missing");
    }
    // a player that is still loading takes the video on once it's there
    if (player && !ready) return;
    if (player) {
      const same = shown === ids[0];
      shown = ids[0];
      if (!wanted) return void (same || player.cueVideoById({ videoId: shown }));
      if (same && still) {
        // it was waiting for this
        if (from) player.seekTo(start(), true);
        player.playVideo();
      } else player.loadVideoById({ videoId: shown, startSeconds: start() });
      still = false;
      return watch();
    }
    still = true;
    const seat = document.createElement("div");
    host.replaceChildren(seat);
    shown = ids[0];
    player = new window.YT!.Player(seat, {
      host: "https://www.youtube-nocookie.com",
      width: "100%",
      height: "100%",
      videoId: shown,
      playerVars: { playsinline: 1, rel: 0, start: Math.floor(start()), origin: window.location.origin },
      events: {
        onReady: () => {
          if (dead) return player?.destroy();
          window.clearTimeout(patience);
          ready = true;
          if (wanted || shown !== ids[0]) show(host);
        },
        onStateChange: ({ data }: { data: number }) => {
          if (data === PLAYING) {
            window.clearTimeout(late);
            tell("playing");
          } else if (data === PAUSED) tell("paused");
          else if (data === BUFFERING) tell("waiting");
          else if (data === ENDED) tell("ended");
        },
        onAutoplayBlocked: () => {
          window.clearTimeout(late);
          tell("tap");
        },
        // gone, private, or not allowed on other sites: the next best one
        onError: ({ data }: { data: number }) => {
          if (shown !== ids[0]) return;
          // 5: the film is there, but this browser couldn't play it
          if (data === 5) return wanted ? tell("blocked") : undefined;
          ids = ids.slice(1);
          show(host);
        },
      },
    });
  };

  return {
    /** the player and the song's video are there before anyone presses, so that it starts at once */
    async prepare(song, host) {
      if (wanted || dead) return;
      const mine = ++turn;
      const found = await videosOf(song.url).catch(() => []);
      if (dead || wanted || mine !== turn || !found.length) return;
      ids = found;
      await load().catch(() => {});
      if (!dead && !wanted && mine === turn && window.YT) show(host);
    },
    async play(song, host, at = 0) {
      wanted = true;
      const mine = ++turn;
      from = at;
      asked = performance.now();
      tell("waiting");
      const found = await videosOf(song.url).catch(() => null);
      if (dead || mine !== turn) return;
      if (!found) return tell("blocked");
      ids = found;
      if (!ids.length) return tell("missing");
      window.clearTimeout(patience);
      patience = window.setTimeout(() => !ready && !dead && tell("blocked"), PATIENCE);
      try {
        await load();
        if (!dead && mine === turn) show(host);
      } catch {
        if (!dead) tell("blocked");
      }
    },
    pause: () => ready && player?.pauseVideo(),
    resume: () => ready && player?.playVideo(),
    seek: (s) => ready && player?.seekTo(Math.max(0, s), true),
    time() {
      const of = ready ? player?.getDuration() : 0;
      return of ? { at: player!.getCurrentTime(), of } : null;
    },
    close() {
      dead = true;
      window.clearTimeout(patience);
      window.clearTimeout(late);
      if (!ready) return;
      player?.destroy();
      player = null;
    },
  };
}
