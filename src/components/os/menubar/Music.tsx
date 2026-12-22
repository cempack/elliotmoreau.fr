"use client";

import "../menubar-panels.css";
import { useI18n } from "@/i18n/client";
import { timeAgo } from "@/lib/format";
import { ListenButton } from "../listen/ListenButton";
import { Cassette } from "./Cassette";
import { Knob } from "./Panel";
import type { Music } from "./triggers";

/**
 * The tape deck: the cassette in its window (which keeps its own time, so
 * nothing here re-renders while a song plays), what's on it on a paper
 * label, and a row of piano keys.
 */
export function Deck({ music }: { music: Music }) {
  const { t, lang } = useI18n();
  const { track, playing, status } = music;
  const p = t.shell.player;
  const m = t.shell.music;
  const artists = status?.artists?.slice(0, 5) ?? [];
  const state = playing ? p.nowPlaying : status?.now ? p.paused : track ? p.lastPlayed : p.nothing;
  return (
    <div className="deck">
      <Knob />
      <Cassette
        track={track}
        playing={playing}
        status={status}
        state={!playing && track?.playedAt ? `${state}, ${timeAgo(track.playedAt, lang)}` : state}
        keys={
          track?.url && (
            <>
              <ListenButton className="k-key" songs={[track]} />
              <a className="k-key" href={track.url} target="_blank" rel="noopener noreferrer" aria-label={p.openSpotify}>
                Spotify
              </a>
            </>
          )
        }
        labels={{ showB: m.showB, showA: m.showA, sides: m.sides, sideA: m.sideA, sideB: m.sideB, repeat: m.repeatLately, progress: m.progress }}
      />
      {/* what the cassette says, for assistive tech */}
      <div className="sr-only">
        {track && (
          <p>
            {track.title}, {track.artist}
            {track.album ? `, ${track.album}` : ""}
          </p>
        )}
        {artists.length > 0 && (
          <ul aria-label={m.repeatLately}>
            {artists.map((a) => (
              <li key={a.name}>{a.url ? <a href={a.url}>{a.name}</a> : a.name}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
