"use client";

import "./player.css";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { appForPath } from "@/components/os/apps";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { drawSleeve, looks } from "@/components/apps/now/sleeves";
import { next, position, stop, toggle, type Song } from "./player";
import { hueOf } from "@/components/room/tint";
import { useExtract, useListening } from "./useListening";

/** how long the sleeve takes to leave (ms), as in player.css */
const LEAVING = 320;

/**
 * The record that follows its listener around the site: its sleeve, with the
 * vinyl turning half out of it, and the paper from the back of the sleeve,
 * where the credits are printed. On Now the vinyl is on the rug, so the
 * sleeve there is empty.
 */
export function Player() {
  const { song, state } = useListening();
  const [last, setLast] = useState<Song | null>(null);
  if (song && song !== last) setLast(song);
  // it slides away with what was on it
  useEffect(() => {
    if (song || !last) return;
    const id = window.setTimeout(() => setLast(null), LEAVING);
    return () => window.clearTimeout(id);
  }, [song, last]);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-record", !!song);
    return () => document.documentElement.removeAttribute("data-record");
  }, [song]);
  const it = song ?? last;
  return it && <Sleeve song={it} state={state} />;
}

function Sleeve({ song, state }: { song: Song; state: ReturnType<typeof useListening>["state"] }) {
  const { lang, t } = useI18n();
  const l = t.shell.listen;
  const { blip } = useSound();
  const extract = useExtract(song.url);
  const home = appForPath(usePathname()).id === "now";
  const on = state === "playing" || state === "waiting";

  const [art, setArt] = useState<{ src: string; hue: string } | null>(null);
  useEffect(() => {
    let gone = false;
    void drawSleeve({ ...song, look: looks([song])[0] }, 192).then(({ art }) => {
      if (gone) return;
      const { h, s } = hueOf(art);
      setArt({ src: art.toDataURL("image/jpeg", 0.88), hue: `hsl(${Math.round(h * 360)} ${Math.round(s * 100)}% 55%)` });
    });
    return () => {
      gone = true;
    };
  }, [song]);

  // the needle's way in, from the rim to the label
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const read = () => {
      const p = position();
      box.current?.style.setProperty("--heard", String(p?.of ? Math.min(1, p.at / p.of) : 0));
    };
    read();
    if (state !== "playing") return;
    const id = window.setInterval(read, 1000);
    return () => window.clearInterval(id);
  }, [state, song]);

  const label = state === "playing" ? l.pause : state === "waiting" ? l.stop : state === "blocked" ? l.retry : l.resume;
  return (
    <aside ref={box} className="player" data-state={state} data-home={home || undefined} aria-label={l.player} style={art ? ({ "--art": `url(${art.src})`, "--hue": art.hue } as CSSProperties) : undefined}>
      <Link href="/now" className="player-sleeve" aria-label={l.back.replace("{song}", `${song.title}, ${song.artist}`)}>
        <span className="player-vinyl" key={song.url} aria-hidden>
          <i />
        </span>
        <span className="player-cover" aria-hidden />
      </Link>
      <div className="player-back">
        <p className="player-song" aria-hidden>
          <b>{song.title}</b>
          <span>{song.artist}</span>
        </p>
        <div className="player-keys">
          <button
            type="button"
            data-key="play"
            aria-label={label}
            onClick={() => {
              blip("toggle");
              if (state === "waiting") stop();
              else toggle();
            }}
          >
            <Glyph d={on ? "M4 3h3v10H4zM9 3h3v10H9z" : "M4.5 2.6v10.8L13.2 8z"} />
          </button>
          <button type="button" data-key="next" aria-label={l.next} onClick={next}>
            <Glyph d="M2.6 3v10L9.8 8zM10.6 3h2.6v10h-2.6z" />
          </button>
          <button type="button" data-key="close" aria-label={l.close} onClick={stop}>
            <Glyph d="M4.3 2.9 8 6.6l3.7-3.7 1.4 1.4L9.4 8l3.7 3.7-1.4 1.4L8 9.4l-3.7 3.7-1.4-1.4L6.6 8 2.9 4.3z" />
          </button>
        </div>
        {extract && (
          <p className="player-credit">
            <a href={extract.page} target="_blank" rel="noopener noreferrer" aria-label={l.onApple}>
              {/* Apple's own drawings, which may not be redrawn: the small one where there's little room */}
              <picture>
                <source media="(max-width: 1279px)" srcSet="/badges/apple-music-small.svg" width={78} height={16} />
                <img src={`/badges/apple-music-${lang}.svg`} width={135} height={30} alt="" />
              </picture>
            </a>
            <span>
              {l.courtesy[0]} <br />
              {l.courtesy[1]}
            </span>
          </p>
        )}
      </div>
    </aside>
  );
}

const Glyph = ({ d }: { d: string }) => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
    <path d={d} />
  </svg>
);
