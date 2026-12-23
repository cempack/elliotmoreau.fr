"use client";

import "@/components/room/scene.css";
import "@/components/room/sign.css";
import "./groove.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chevron, Out } from "@/components/Out";
import { listen as hear, playable, position, prepare, stop, toggle, type Song } from "@/components/os/listen/player";
import { overRecord, screenSeat } from "@/components/os/listen/screenSeat";
import { live } from "@/components/os/listen/live";
import { useHeard, useListening, useLive, useOffline } from "@/components/os/listen/useListening";
import { useSky } from "@/components/os/sky";
import { overRug } from "@/components/room/rug";
import { useRoom, useRoomStatus } from "@/components/room/stage";
import { coat, hueOf, inkWith } from "@/components/room/tint";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import type { Disc } from "./disc";
import { useChannels, type Signal, type Sources } from "./signals";
import { drawSleeve, looks } from "./sleeves";

const keyOf = (s?: Signal) => (s ? s.url || `${s.title} ${s.body}` : "");


/**
 * Now: the rug is the record Elliot is playing, and the room takes the
 * colour of its cover. Turn it over for the song before; Listen plays the
 * whole song, from the same second when Elliot is listening to it too.
 */
export function Groove(sources: Sources) {
  const { t } = useI18n();
  const h = t.now.hifi;
  const l = t.shell.listen;
  const { blip } = useSound();
  const { channels } = useChannels(sources);
  const records = channels[0];
  const count = records.length;
  const heard = useListening();
  const beat = useLive();
  const offline = useOffline();
  const his = beat ? beat.playing : sources.listen.playing;
  const room = useRoom();
  const flat = useRoomStatus() === "off";
  const { phase } = useSky();

  /* ── which record ── */
  const [at, setAt] = useState(0);
  const front = Math.min(at, Math.max(0, count - 1));
  const record = records[front];
  // a new song comes on: whoever was looking at another record keeps it
  const first = keyOf(records[0]);
  const [newest, setNewest] = useState(first);
  if (first !== newest) {
    setNewest(first);
    if (at > 0 && keyOf(records[1]) === newest) setAt(at + 1);
  }
  // the same songs are the same list, however often the page is asked for them: each new one gets a sleeve drawn
  const listed = JSON.stringify(records.map((s) => ({ title: s.title, artist: s.body, url: s.url, cover: s.cover || s.image })));
  const songs = useMemo(() => JSON.parse(listed) as Song[], [listed]);
  const look = useMemo(() => looks(songs.slice().reverse()).reverse(), [songs]);

  const on = !!record && !!record.url && heard.song?.url === record.url;
  const sounding = on && heard.state === "playing";
  const live_ = front === 0 && his;

  /* ── the rug and the walls ── */
  const disc = useRef<Disc | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!room) return;
    let gone = false;
    room.bare(true);
    void import("./disc").then(({ Disc }) => {
      if (gone) return;
      const d = room.fix("disc", (host) => new Disc(host, room));
      d.show(true);
      disc.current = d;
      setReady(true);
    });
    return () => {
      gone = true;
      disc.current?.show(false);
      disc.current = null;
      room.bare(false);
      room.dye(null);
      setReady(false);
    };
  }, [room]);

  /* ── the screen, and an eye that makes room for it ── */
  const cinema = !!heard.song;
  useEffect(() => room?.seat("now", (W, H) => overRug(W, H, undefined, cinema), cinema ? 0.55 : 0.9), [room, cinema]);
  useEffect(() => {
    const hang = () => screenSeat.set(overRecord(document.documentElement.clientWidth, window.innerHeight));
    hang();
    window.addEventListener("resize", hang);
    return () => {
      window.removeEventListener("resize", hang);
      screenSeat.set(null);
    };
  }, []);

  const shown = useRef(-1);
  const song = songs[front];
  const pick = look[front];
  const [art, setArt] = useState<{ canvas: HTMLCanvasElement; at: number } | null>(null);
  useEffect(() => {
    if (!song) return;
    let dead = false;
    void drawSleeve({ title: song.title, artist: song.artist, cover: song.cover, look: pick }, 640).then((p) => !dead && setArt({ canvas: p.art, at: front }));
    return () => {
      dead = true;
    };
  }, [song, pick, front]);
  useEffect(() => {
    if (!art) return;
    const c = coat(hueOf(art.canvas), phase);
    if (room) room.dye(c.wall);
    else inkWith(c);
    if (!ready) return;
    const last = shown.current;
    shown.current = art.at;
    disc.current?.put(art.canvas, last < 0 || last === art.at ? 0 : art.at > last ? 1 : -1);
  }, [art, phase, room, ready]);
  useEffect(() => (flat ? () => inkWith(null) : undefined), [flat]);
  useEffect(() => disc.current?.play(sounding || live_ || (on && heard.state === "waiting")), [sounding, live_, on, heard.state, ready]);
  useEffect(() => {
    if (!ready) return;
    const read = () => {
      const p = on ? position() : null;
      const b = live.get();
      disc.current?.played(p?.of ? p.at / p.of : live_ && b?.durationMs ? live.at() / (b.durationMs / 1000) : 0);
    };
    read();
    const id = window.setInterval(read, 1000);
    return () => window.clearInterval(id);
  }, [on, live_, ready]);

  /* ── what the visitor does ── */
  const turn = useCallback(
    (by: number) => {
      const to = Math.max(0, Math.min(count - 1, front + by));
      if (to === front) return;
      blip("flip");
      setAt(to);
    },
    [count, front, blip]
  );
  const waiting = on && heard.state === "waiting" && heard.hint !== "stall";
  const play = useCallback(() => {
    if (!record || !playable(record.url)) return;
    blip(on ? "toggle" : "seat");
    if (!on) hear(songs, front);
    else if (waiting) stop();
    else toggle();
  }, [record, on, waiting, songs, front, blip]);
  // whoever reaches for it finds it ready
  const here = useHeard(record?.url);
  const reach = useCallback(() => prepare(songs[front]), [songs, front]);
  // when a song ends the next one goes on
  const followed = useRef<string | null>(null);
  useEffect(() => {
    const url = heard.song?.url ?? null;
    if (url === followed.current) return;
    const was = followed.current;
    followed.current = url;
    const i = url && was ? records.findIndex((x) => x.url === url) : -1;
    if (i >= 0) queueMicrotask(() => setAt(i));
  }, [heard.song, records]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey || (e.target as Element | null)?.closest?.("input, textarea, [role=dialog], [contenteditable]")) return;
      if (e.key === "ArrowLeft") turn(-1);
      else if (e.key === "ArrowRight") turn(1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [turn]);
  const swipe = useRef<number | null>(null);

  const hint = on ? heard.hint : null;
  const says =
    // (the screen says it itself when nothing came)
    on && (heard.state === "blocked" || (offline && heard.state !== "playing")) ? ""
    : hint ? (hint === "missing" ? "" : h.why[hint])
    : waiting ? h.looking
    : live_ && !on ? h.onAir
    : on && heard.along ? h.along
    : "";
  const label = sounding || hint === "stall" ? l.pause : waiting ? l.stop : on && heard.state === "blocked" ? l.retry : on ? l.resume : live_ ? h.join : l.listen;

  return (
    <section className="scene groove" data-flat={flat || undefined} aria-label={t.shell.apps.now}>
      <h1 className="sr-only">{t.shell.apps.now}</h1>
      <div
        className="scene-ground"
        aria-hidden
        onPointerDown={(e) => {
          swipe.current = e.clientX;
          reach();
        }}
        onPointerUp={(e) => {
          const d = e.clientX - (swipe.current ?? e.clientX);
          swipe.current = null;
          if (Math.abs(d) > 40) turn(d < 0 ? 1 : -1);
          else if (e.clientY > window.innerHeight * 0.45 && here !== false) play();
        }}
      />
      {flat && art && <Flat art={art.canvas} on={sounding || live_} />}
      <article className="sign" key={keyOf(record)} aria-live="polite">
        <h2>{record?.title ?? h.silence}</h2>
        <p>{record?.body ?? h.silenceBody}</p>
        {record && (
          <div>
            {!playable(record.url) ? null : here === false && !on ? (
              // nowhere to be heard on this site
              <a data-main href={record.url} target="_blank" rel="noopener noreferrer">
                Spotify <Out />
              </a>
            ) : (
              <button type="button" data-main onClick={play} onPointerEnter={reach} onFocus={reach} aria-pressed={sounding}>
                {live_ && !on ? <Beat /> : null}
                {label}
              </button>
            )}
            <button type="button" data-round disabled={front === 0} onClick={() => turn(-1)} aria-label={h.previous}>
              <Chevron back />
            </button>
            <button type="button" data-round disabled={front >= count - 1} onClick={() => turn(1)} aria-label={h.next}>
              <Chevron />
            </button>
          </div>
        )}
        {says && (
          <small role="status">
            {says}
            {on && (
              <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
                YouTube
              </a>
            )}
          </small>
        )}
      </article>
    </section>
  );
}

/** three bars, up and down: it's playing right now */
const Beat = () => (
  <svg className="groove-beat" viewBox="0 0 14 14" width="14" height="14" fill="currentColor" aria-hidden>
    <rect x="1" y="2" width="3" height="12" />
    <rect x="5.5" y="2" width="3" height="12" />
    <rect x="10" y="2" width="3" height="12" />
  </svg>
);

/** no 3D: the record, drawn */
function Flat({ art, on }: { art: HTMLCanvasElement; on: boolean }) {
  return (
    <div className="groove-record" data-on={on || undefined} aria-hidden>
      <i style={{ backgroundImage: `url(${art.toDataURL("image/jpeg", 0.86)})` }} />
    </div>
  );
}
