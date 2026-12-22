"use client";

import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { listen, playable, toggle, type Song } from "./player";
import { useListening } from "./useListening";

/** Listen, then Pause: for the song at `at` in `songs`. */
export function ListenButton({ songs, at = 0, className }: { songs: Song[]; at?: number; className?: string }) {
  const { t } = useI18n();
  const { blip } = useSound();
  const { song, state } = useListening();
  const own = songs[at];
  if (!playable(own?.url)) return null;
  const on = song?.url === own.url && (state === "playing" || state === "paused");
  const l = t.shell.listen;
  const label = !on ? l.listen : state === "playing" ? l.pause : l.resume;
  return (
    <button
      type="button"
      className={className}
      aria-label={`${label}: ${own.title}`}
      onClick={() => {
        blip("toggle");
        if (on) toggle();
        else listen(songs, at);
      }}
    >
      <svg viewBox="0 0 12 12" width="12" height="12" shapeRendering="crispEdges" fill="currentColor" aria-hidden>
        {on && state === "playing" ? <path d="M2 1h3v10H2zM7 1h3v10H7z" /> : <path d="M2 0h2v1h2v1h2v1h2v2h1v2h-1v2H8v1H6v1H4v1H2z" />}
      </svg>
      <span>{label}</span>
    </button>
  );
}
