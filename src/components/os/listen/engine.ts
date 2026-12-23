import type { Song } from "./player";

/** Something that can play a song in a page. */
export type Heard = "playing" | "paused" | "waiting" | "ended" | "tap" | "slow" | "missing" | "blocked";
export type Engine = {
  /** `host`: where its frame goes; `from`: seconds into the song */
  play(song: Song, host: HTMLElement, from?: number): void;
  /** gets ready to, without a sound */
  prepare(song: Song, host: HTMLElement): void;
  pause(): void;
  resume(): void;
  seek(seconds: number): void;
  /** seconds, once it knows */
  time(): { at: number; of: number } | null;
  close(): void;
};
export type Tell = (what: Heard) => void;

/** a script of theirs, asked for once; asked again after a failure */
export function script(src: string, ready: (done: () => void) => void) {
  let coming: Promise<void> | null = null;
  return () =>
    (coming ??= new Promise<void>((done, fail) => {
      ready(done);
      const el = document.createElement("script");
      el.src = src;
      el.async = true;
      el.onerror = () => {
        el.remove();
        coming = null;
        fail(new Error(`${src} didn't load`));
      };
      document.head.append(el);
    }));
}
/** how long a player may take before the page offers a link instead */
export const PATIENCE = 12_000;
