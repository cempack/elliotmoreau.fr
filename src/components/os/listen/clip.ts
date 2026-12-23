import { PATIENCE, script, type Engine, type Tell } from "./engine";

/**
 * Spotify's own embedded player, driven through its iFrame API
 * (developer.spotify.com/documentation/embeds): the whole song for whoever is
 * signed in to Spotify in this browser, a clip for the others.
 */
type Update = { isPaused: boolean; position: number; duration: number };
type Controller = {
  loadEntity(url: string): void;
  play(): void;
  pause(): void;
  resume(): void;
  seek(seconds: number): void;
  destroy(): void;
  addListener(event: "ready", run: () => void): void;
  addListener(event: "playback_update", run: (e: { data: Update }) => void): void;
};
type Api = { createController(el: HTMLElement, options: object, done: (c: Controller) => void): void };
declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: Api) => void;
  }
}

let api: Api;
const load = script("https://open.spotify.com/embed/iframe-api/v1", (done) => {
  window.onSpotifyIframeApiReady = (a) => {
    api = a;
    done();
  };
});

export function clip(tell: Tell, height = 80): Engine {
  let controller: Controller | null = null;
  let last = { position: 0, duration: 0 };
  let started = false;
  let dead = false;
  let timer = 0;

  const heard = ({ isPaused, position, duration }: Update) => {
    // over: it stops at its end, or goes back to its start from there
    const over = isPaused && last.duration > 0 && last.position > last.duration - 1500 && (position < 500 || position > duration - 1500);
    last = { position, duration };
    if (over) {
      last = { position: 0, duration: 0 };
      return tell("ended");
    }
    if (!isPaused) started = true;
    tell(isPaused ? (started || position ? "paused" : "waiting") : "playing");
  };

  return {
    async play(song, host) {
      last = { position: 0, duration: 0 };
      started = false;
      if (controller) {
        controller.loadEntity(song.url);
        controller.play();
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => !controller && !dead && tell("blocked"), PATIENCE);
      try {
        await load();
        if (dead || controller) return;
        // Spotify swaps this element for its frame: it's made here so React never looks for it
        const seat = document.createElement("div");
        host.replaceChildren(seat);
        api.createController(seat, { url: song.url, width: "100%", height }, (made) => {
          if (dead) return made.destroy();
          controller = made;
          made.addListener("playback_update", (e) => heard(e.data));
          made.addListener("ready", () => window.clearTimeout(timer));
          made.play();
        });
      } catch {
        if (!dead) tell("blocked");
      }
    },
    pause: () => controller?.pause(),
    resume: () => controller?.resume(),
    seek: (s) => controller?.seek(s),
    time: () => (last.duration ? { at: last.position / 1000, of: last.duration / 1000 } : null),
    close() {
      dead = true;
      window.clearTimeout(timer);
      controller?.destroy();
      controller = null;
    },
  };
}
