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
  /** x, y, width and height of the present frame, in parts of the texture, without the black bars some films carry */
  readonly cell: readonly [number, number, number, number];
  /** (it can still change while the first seconds go by: a dark scene hides where the picture ends) */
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

/** what is known of a film's shape from the last time it was shown */
const shapes = new Map<string, number>();
export const shapeOf = (film: FilmSource) => shapes.get(film.url);

/** how much of each side is a black bar: left, top, right, bottom, in parts of the frame */
type Bars = [number, number, number, number];
const FULL: Bars = [0, 0, 0, 0];
const BARS = { w: 40, h: 240, black: 14, least: 0.02, most: 0.27 } as const;
let sheet: CanvasRenderingContext2D | null = null;
/** The dark lines this frame begins and ends with, the fewer of the two; `sure`: as many at both ends, the way bars are. Null when it's too dark to tell. */
function barsOf(from: CanvasImageSource, x: number, y: number, w: number, h: number): { bars: Bars; sure: boolean } | null {
  sheet ??= Object.assign(document.createElement("canvas"), { width: BARS.w, height: BARS.h }).getContext("2d", { willReadFrequently: true })!;
  sheet.drawImage(from, x, y, w, h, 0, 0, BARS.w, BARS.h);
  const d = sheet.getImageData(0, 0, BARS.w, BARS.h).data;
  const black = (c: number, r: number) => {
    const i = (r * BARS.w + c) * 4;
    return Math.max(d[i], d[i + 1], d[i + 2]) <= BARS.black;
  };
  const ends = (n: number, across: number, at: (i: number, k: number) => boolean) => {
    const line = (i: number) => {
      for (let k = 0; k < across; k++) if (!at(i, k)) return false;
      return true;
    };
    let [a, b] = [0, 0];
    while (a < n && line(a)) a++;
    while (b < n - a && line(n - 1 - b)) b++;
    const k = Math.min(a, b) / n;
    // (one line more: there the bar and the picture run into each other)
    return { part: k < BARS.least ? 0 : k + 1 / n, sure: Math.abs(a - b) <= 2, dark: k > BARS.most };
  };
  const v = ends(BARS.h, BARS.w, (r, c) => black(c, r));
  const u = ends(BARS.w, BARS.h, black);
  if (v.dark || u.dark) return null;
  return { bars: [u.part, v.part, u.part, v.part], sure: v.sure && u.sure };
}
/** Looks for bars now and again while a film's first seconds go by: they are what stays black in all of them. */
class Mask {
  bars: Bars | null = null;
  private due = 0;
  private gap = 0.2;
  step(dt: number, from: CanvasImageSource, x: number, y: number, w: number, h: number) {
    if (this.gap > 15 || (this.due -= dt) > 0) return;
    this.gap *= 1.6;
    this.due = this.gap;
    this.look(from, x, y, w, h);
  }
  look(from: CanvasImageSource, x: number, y: number, w: number, h: number) {
    const now = barsOf(from, x, y, w, h);
    if (!now || (!this.bars && !now.sure)) return;
    const was = this.bars ?? now.bars;
    this.bars = was.map((v, i) => Math.min(v, now.bars[i])) as Bars;
  }
}

/** Resolves once there is a frame to show; null when it can't play here (a phone saving its battery, a film that's gone). */
export function open(film: FilmSource, gone: AbortSignal, aloud: boolean, /** it is fetched at once, and only plays from then on */ from?: Promise<void>): Promise<Film | null> {
  return film.kind === "gif" ? reel(film.url, gone) : video(film.url, gone, aloud, from);
}

const waiting = new Map<string, HTMLVideoElement>();
function player(src: string) {
  const v = waiting.get(src) ?? document.createElement("video");
  if (waiting.delete(src)) return v;
  v.loop = v.playsInline = true;
  // (Safari on an iPhone goes by the attribute)
  v.setAttribute("playsinline", "");
  v.muted = true;
  v.preload = "auto";
  v.src = src;
  return v;
}
/** gets the beginnings of these, probably shown next, and lets go of any other */
export function prepare(films: FilmSource[]) {
  const urls = films.filter((f) => f.kind === "video").map((f) => f.url);
  for (const [url, v] of waiting)
    if (!urls.includes(url)) {
      waiting.delete(url);
      v.removeAttribute("src");
      v.load();
    }
  for (const url of urls) if (!waiting.has(url)) waiting.set(url, player(url));
}

function video(src: string, gone: AbortSignal, aloud: boolean, from?: Promise<void>) {
  return new Promise<Film | null>((done) => {
    const v = player(src);
    v.muted = !aloud;
    const air = new Air();
    const mask = new Mask();
    const cell: [number, number, number, number] = [0, 0, 1, 1];
    let aspect = 1;
    const cut = () => {
      const [l, t, r, b] = mask.bars ?? FULL;
      [cell[0], cell[1], cell[2], cell[3]] = [l, b, 1 - l - r, 1 - t - b];
      aspect = (v.videoWidth * cell[2]) / (v.videoHeight * cell[3]);
      if (mask.bars) shapes.set(src, aspect);
    };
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
      mask.step(0, v, 0, 0, v.videoWidth, v.videoHeight);
      cut();
      done({
        texture,
        air: air.texture,
        cell,
        get aspect() {
          return aspect;
        },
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
          mask.step(dt, v, 0, 0, v.videoWidth, v.videoHeight);
          cut();
          air.step(dt, v, cell[0] * v.videoWidth, (1 - cell[1] - cell[3]) * v.videoHeight, cell[2] * v.videoWidth, cell[3] * v.videoHeight);
        },
        hear(on) {
          v.muted = !on;
          if (on) v.currentTime = 0;
          void v.play().catch(() => {});
        },
        dispose,
      });
    };
    if (from) void from.then(() => void (gone.aborted || v.play().catch(no)));
    else v.play().catch(no);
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
    const [w, h] = [im.naturalWidth / cols, im.naturalHeight / rows];
    // (all of it is here: a few frames tell whether it has bars)
    const mask = new Mask();
    for (let i = 0; i < 5; i++) {
      const n = Math.floor((i * stays.length) / 5);
      mask.look(im, (n % cols) * w, Math.floor(n / cols) * h, w, h);
    }
    const [l, t, r, b] = mask.bars ?? FULL;
    const cell: [number, number, number, number] = [0, 0, (1 - l - r) / cols, (1 - t - b) / rows];
    const lay = () => {
      [cell[0], cell[1]] = [((at % cols) + l) / cols, 1 - (Math.floor(at / cols) + 1 - b) / rows];
    };
    let [at, left] = [0, stays[0]];
    lay();
    const aspect = (how.aspect * (1 - l - r)) / (1 - t - b);
    shapes.set(src, aspect);
    return {
      texture,
      air: air.texture,
      cell,
      aspect,
      step(dt) {
        // (a tab that was away doesn't catch up)
        left -= Math.min(dt, 0.25) * 1000;
        while (left <= 0) left += stays[(at = (at + 1) % stays.length)];
        lay();
        air.step(dt, im, ((at % cols) + l) * w, (Math.floor(at / cols) + t) * h, w * (1 - l - r), h * (1 - t - b));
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
