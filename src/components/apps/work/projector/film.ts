import { CanvasTexture, LinearFilter, Texture, VideoTexture } from "three";
import type { FilmSource } from "@/lib/pageMedia";
import type { Reel } from "@/server/projects/reel";

/**
 * What a slide does once it's on the canvas, for a project with a video or a
 * GIF. `texture` holds the frames, `cell` where the present one is on it, and
 * `air` a blurred thumbnail of it: the colours the beam and the floor take.
 */
export interface Film {
  readonly texture: Texture;
  readonly air: Texture;
  /** x, y, width and height of the present frame, in parts of the texture */
  readonly cell: readonly [number, number, number, number];
  readonly aspect: number;
  /** called while it's shown, before each drawing; dt in seconds */
  step(dt: number): void;
  /** with its sound, from the beginning; or silent. Only from a press: browsers insist */
  hear?(on: boolean): void;
  dispose(): void;
}

const AIR = { w: 32, h: 20, every: 0.08 } as const;

/** the thumbnail, following a little behind so that a cut doesn't flash through the room */
class Air {
  private readonly g: CanvasRenderingContext2D;
  readonly texture: CanvasTexture;
  private due = 0;
  constructor() {
    const c = Object.assign(document.createElement("canvas"), { width: AIR.w, height: AIR.h });
    this.g = c.getContext("2d")!;
    this.texture = new CanvasTexture(c);
    this.texture.generateMipmaps = false;
    this.texture.minFilter = LinearFilter;
  }
  step(dt: number, from: CanvasImageSource, x: number, y: number, w: number, h: number) {
    if ((this.due -= dt) > 0) return;
    this.due = AIR.every;
    this.g.drawImage(from, x, y, w, h, 0, 0, AIR.w, AIR.h);
    this.g.globalAlpha = 0.4;
    this.texture.needsUpdate = true;
  }
}

/** Resolves once there is a frame to show; null when it can't play here (a phone saving its battery, a film that's gone). */
export function open(film: FilmSource, gone: AbortSignal, aloud: boolean): Promise<Film | null> {
  return film.kind === "gif" ? reel(film.url, gone) : video(film.url, gone, aloud);
}

function video(src: string, gone: AbortSignal, aloud: boolean) {
  return new Promise<Film | null>((done) => {
    const v = document.createElement("video");
    v.loop = v.playsInline = true;
    v.muted = !aloud;
    // (Safari on an iPhone goes by the attribute)
    v.setAttribute("playsinline", "");
    v.preload = "auto";
    const air = new Air();
    let texture: VideoTexture | null = null;
    /** where it was at the last drawing, and for how long it has been there, in seconds */
    let at = -1;
    let stuck = 0;
    // out of sight it waits, sound and all
    const seen = () => void (document.hidden ? v.pause() : v.play().catch(() => {}));
    const dispose = () => {
      document.removeEventListener("visibilitychange", seen);
      v.pause();
      v.removeAttribute("src");
      v.load();
      texture?.dispose();
      air.texture.dispose();
    };
    const no = () => {
      if (texture) return;
      dispose();
      done(null);
    };
    gone.addEventListener("abort", no, { once: true });
    v.onerror = no;
    // (Safari says it's playing before it knows how large the picture is, and doesn't say it again)
    v.onplaying = v.onresize = v.ontimeupdate = () => {
      if (texture || gone.aborted || !v.videoWidth || v.paused || v.readyState < v.HAVE_CURRENT_DATA) return;
      texture = new VideoTexture(v);
      texture.generateMipmaps = false;
      document.addEventListener("visibilitychange", seen);
      done({
        texture,
        air: air.texture,
        cell: [0, 0, 1, 1],
        aspect: v.videoWidth / v.videoHeight,
        step(dt) {
          // (three waits for the browser to announce each frame, which WebKit only does for a video that's on the page)
          if (v.currentTime !== at) texture!.needsUpdate = true;
          stuck = v.currentTime !== at || v.paused ? 0 : stuck + dt;
          at = v.currentTime;
          // (and WebKit can stop for good at the end of a loop, or under a heavy load, with all it needs)
          if (stuck > 2 && v.buffered.length && (v.duration - at < 0.4 || v.buffered.end(v.buffered.length - 1) > at + 0.5)) {
            stuck = 0;
            v.currentTime = v.duration - at < 0.4 ? 0 : at + 0.01;
            void v.play().catch(() => {});
          }
          air.step(dt, v, 0, 0, v.videoWidth, v.videoHeight);
        },
        hear(on) {
          v.muted = !on;
          if (on) v.currentTime = 0;
          void v.play().catch(() => {});
        },
        dispose,
      });
    };
    v.src = src;
    v.play().catch(no);
  });
}

async function reel(src: string, gone: AbortSignal): Promise<Film | null> {
  try {
    const res = await fetch(src, { signal: gone });
    const how = res.ok && (JSON.parse(res.headers.get("x-reel") ?? "null") as Reel | null);
    if (!how) return null;
    const url = URL.createObjectURL(await res.blob());
    const im = new Image();
    im.src = url;
    await im.decode().finally(() => URL.revokeObjectURL(url));
    if (gone.aborted) return null;
    const { cols, rows, stays } = how;
    const texture = new Texture(im);
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
    texture.needsUpdate = true;
    const air = new Air();
    const cell: [number, number, number, number] = [0, 1 - 1 / rows, 1 / cols, 1 / rows];
    const [w, h] = [im.naturalWidth / cols, im.naturalHeight / rows];
    let [at, left] = [0, stays[0]];
    return {
      texture,
      air: air.texture,
      cell,
      aspect: how.aspect,
      step(dt) {
        // (a tab that was away doesn't catch up)
        left -= Math.min(dt, 0.25) * 1000;
        while (left <= 0) left += stays[(at = (at + 1) % stays.length)];
        const [c, r] = [at % cols, Math.floor(at / cols)];
        [cell[0], cell[1]] = [c / cols, 1 - (r + 1) / rows];
        air.step(dt, im, c * w, r * h, w, h);
      },
      dispose() {
        texture.dispose();
        air.texture.dispose();
      },
    };
  } catch {
    return null;
  }
}
