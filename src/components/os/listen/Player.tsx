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
 * The record that follows its listener around the site: the real sleeve in a
 * corner, its vinyl turning half out of it. Pointed at or touched, it comes
 * closer, and the record itself is the pause button. On Now the vinyl is on
 * the rug, with its own buttons, so the sleeve there is empty.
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
  const { t } = useI18n();
  const l = t.shell.listen;
  const { blip } = useSound();
  const extract = useExtract(song.url);
  const path = usePathname();
  const home = appForPath(path).id === "now";
  const on = state === "playing" || state === "waiting";

  const [art, setArt] = useState<{ src: string; hue: string } | null>(null);
  useEffect(() => {
    let gone = false;
    void drawSleeve({ ...song, look: looks([song])[0] }, 420).then(({ art }) => {
      if (gone) return;
      const { h, s } = hueOf(art);
      setArt({ src: art.toDataURL("image/jpeg", 0.88), hue: `${Math.round(h * 360)} ${Math.round(s * 100)}%` });
    });
    return () => {
      gone = true;
    };
  }, [song]);

  // closer, or back in its corner; it goes back when the visitor goes somewhere else
  const [open, setOpen] = useState<string | null>(null);
  const near = open === path && !home && state !== "off";
  const box = useRef<HTMLElement>(null);
  const wait = useRef(0);
  const soon = (to: boolean, ms: number) => {
    window.clearTimeout(wait.current);
    wait.current = window.setTimeout(() => setOpen(to ? path : null), ms);
  };
  useEffect(() => () => window.clearTimeout(wait.current), []);
  useEffect(() => {
    if (!near) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(null);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // (this one is for the player alone)
      e.preventDefault();
      e.stopPropagation();
      setOpen(null);
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [near]);

  // how much of the extract has been heard, around the rim
  useEffect(() => {
    const read = () => {
      const p = position();
      box.current?.style.setProperty("--heard", String(p?.of ? Math.min(1, p.at / p.of) : 0));
    };
    read();
    if (state !== "playing") return;
    const id = window.setInterval(read, near ? 250 : 1000);
    return () => window.clearInterval(id);
  }, [state, song, near]);

  const label = state === "playing" ? l.pause : state === "waiting" ? l.stop : state === "blocked" ? l.retry : l.resume;
  return (
    <aside
      ref={box}
      className="player"
      data-state={state}
      data-home={home || undefined}
      data-open={near || undefined}
      aria-label={l.player}
      style={art ? ({ "--art": `url(${art.src})`, "--hue": art.hue } as CSSProperties) : undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && soon(true, 90)}
      onPointerLeave={(e) => e.pointerType === "mouse" && soon(false, 320)}
      onFocus={(e) => e.target.matches(":focus-visible") && soon(true, 0)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && !e.currentTarget.matches(":hover") && soon(false, 0)}
      // from its corner, a touch only brings it closer
      onClickCapture={(e) => {
        if (near || home || (e.target as Element).closest(".player-apple")) return;
        e.preventDefault();
        e.stopPropagation();
        soon(true, 0);
      }}
    >
      <span className="player-shade" aria-hidden />
      <div className="player-object" key={song.url}>
        <button
          type="button"
          className="player-vinyl"
          aria-label={label}
          onClick={() => {
            blip("toggle");
            if (state === "waiting") stop();
            else toggle();
          }}
        >
          <i aria-hidden />
          <Glyph d={on ? "M4 3h3v10H4zM9 3h3v10H9z" : "M4.5 2.6v10.8L13.2 8z"} />
        </button>
        {home ? <span className="player-cover" aria-hidden /> : <Link href="/now" className="player-cover" aria-label={l.back.replace("{song}", `${song.title}, ${song.artist}`)} />}
      </div>
      <div className="player-rest">
        <b aria-hidden>{song.title}</b>
        {/* (by keyboard the player is open already, and has this link too) */}
        {extract && <Credit page={extract.page} tab={home ? undefined : -1} />}
      </div>
      <div className="player-more">
        <b aria-hidden>{song.title}</b>
        <span aria-hidden>{song.artist}</span>
        <p>
          <button type="button" aria-label={l.next} onClick={next}>
            <Glyph d="M2.6 3v10L9.8 8zM10.6 3h2.6v10h-2.6z" />
          </button>
          <button type="button" aria-label={l.close} onClick={stop}>
            <Glyph d="M4.3 2.9 8 6.6l3.7-3.7 1.4 1.4L9.4 8l3.7 3.7-1.4 1.4L8 9.4l-3.7 3.7-1.4-1.4L6.6 8 2.9 4.3z" />
          </button>
        </p>
        {extract && <Credit page={extract.page} />}
      </div>
    </aside>
  );
}

/** Apple's own one-colour logos, white or black, which may not be redrawn, and the words it asks for */
function Credit({ page, tab }: { page: string; tab?: number }) {
  const { lang, t } = useI18n();
  const l = t.shell.listen;
  return (
    <span className="player-credit">
      <a className="player-apple" href={page} tabIndex={tab} target="_blank" rel="noopener noreferrer" aria-label={l.onApple}>
        <img data-for="pale" src={`/badges/apple-music-white-${lang}.svg`} width={116} height={25} alt="" />
        <img data-for="deep" src={`/badges/apple-music-black-${lang}.svg`} width={116} height={25} alt="" />
      </a>
      <small>
        {l.courtesy[0]} <span>{l.courtesy[1]}</span>
      </small>
    </span>
  );
}

const Glyph = ({ d }: { d: string }) => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
    <path d={d} />
  </svg>
);
