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
/** a phone lets a song start only from a tap on the player itself: after this long, say so */
const TAP = 3200;

/** the videos that are this song, best first; asked of our own server */
const answers = new Map<string, Promise<string[]>>();
export function videosOf(url: string) {
  const id = songId(url);
  if (!id) return Promise.resolve([]);
  const have = answers.get(id);
  if (have) return have;
  const ask = fetch(`/api/listen/match?song=${id}`)
    .then((r) => r.json() as Promise<{ picks: { id: string }[] }>)
    .then((j) => j.picks.map((p) => p.id))
    .catch(() => []);
  answers.set(id, ask);
  // a "no" may only have been a bad moment
  void ask.then((ids) => ids.length || window.setTimeout(() => answers.delete(id), 60_000));
  return ask;
}

export function tube(tell: Tell): Engine {
  let player: Player | null = null;
  let ready = false;
  let dead = false;
  let turn = 0;
  let patience = 0;
  let tap = 0;
  let ids: string[] = [];
  let from = 0;
  let asked = 0;

  const nudge = () => {
    window.clearTimeout(tap);
    tap = window.setTimeout(() => {
      const s = player?.getPlayerState();
      if (!dead && s !== PLAYING && s !== BUFFERING && s !== PAUSED) tell("tap");
    }, TAP);
  };
  /** the start, moved on by however long it took to get here */
  const start = () => (from ? from + (performance.now() - asked) / 1000 : 0);
  const show = (host: HTMLElement) => {
    if (!ids.length) return tell("missing");
    if (player && ready) {
      player.loadVideoById({ videoId: ids[0], startSeconds: start() });
      return nudge();
    }
    if (player) return;
    const seat = document.createElement("div");
    host.replaceChildren(seat);
    player = new window.YT!.Player(seat, {
      host: "https://www.youtube-nocookie.com",
      width: "100%",
      height: "100%",
      videoId: ids[0],
      playerVars: { playsinline: 1, rel: 0, start: Math.floor(start()), origin: window.location.origin },
      events: {
        onReady: () => {
          window.clearTimeout(patience);
          ready = true;
          if (from) player?.seekTo(start(), true);
          player?.playVideo();
          nudge();
        },
        onStateChange: ({ data }: { data: number }) => {
          if (data === PLAYING || data === PAUSED) window.clearTimeout(tap);
          if (data === PLAYING) tell("playing");
          else if (data === PAUSED) tell("paused");
          else if (data === BUFFERING) tell("waiting");
          else if (data === ENDED) tell("ended");
        },
        onAutoplayBlocked: () => tell("tap"),
        // gone, private, or not allowed on other sites: the next best one
        onError: () => {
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
      const found = await videosOf(song.url);
      if (dead || mine !== turn) return;
      ids = found;
      if (!ids.length) {
        if (ready) player?.pauseVideo();
        return tell("missing");
      }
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
      window.clearTimeout(tap);
      if (ready) player?.destroy();
      player = null;
    },
  };
}
