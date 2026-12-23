import { songId } from "@/lib/listen/score";
import { PATIENCE, script, type Engine, type Tell } from "./engine";

/**
 * YouTube's own embedded player, driven through its IFrame API
 * (developers.google.com/youtube/iframe_api_reference): whole songs, for
 * everyone. It is used as it comes: visible, at least 200 px each way, with
 * nothing in front of it and none of its own controls taken away.
 *
 * Nothing is asked of YouTube before a visitor presses Listen, and the video
 * comes from its no-cookie address.
 */
type Player = {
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

/** the videos that are this song, best first; asked of our own server. Fails when nobody could be asked. */
const answers = new Map<string, Promise<string[]>>();
export function videosOf(url: string) {
  const id = songId(url);
  if (!id) return Promise.resolve([]);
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
  let from = 0;
  let asked = 0;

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
      shown = ids[0];
      player.loadVideoById({ videoId: shown, startSeconds: start() });
      return watch();
    }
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
          if (shown !== ids[0]) return show(host);
          if (from) player?.seekTo(start(), true);
          player?.playVideo();
          watch();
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
        onError: () => {
          if (shown !== ids[0]) return;
          ids = ids.slice(1);
          show(host);
        },
      },
    });
  };

  return {
    async play(song, host, at = 0) {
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
