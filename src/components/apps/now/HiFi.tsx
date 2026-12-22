"use client";

import "./hifi.css";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { useMedia, useReduced } from "@/hooks/env";
import { AppWindow } from "@/components/os/AppWindow";
import { Chevron } from "@/components/Out";
import { useRoom, useRoomEffect } from "@/components/room/stage";
import { listen as hear, playable, toggle, type Song } from "@/components/os/listen/player";
import { useListening } from "@/components/os/listen/useListening";
import { PixelCover } from "./Cover";
import { useTrackProgress, fmtMs } from "./lib";
import { localStamp, useChannels, type Signal, type Sources } from "./signals";

/** the records standing on the cabinet: the front one whole, the others by their edge */
const ROW = 5;
const APART = 9.5;
const WHOLE = 31.2;
const ALL = WHOLE + APART * (ROW - 1);

/**
 * Now: the hi-fi. What Elliot has been playing leans in a row beside the
 * turntable; flip through it, and Listen puts the record on. All of it stands
 * in the room: here are the words on the receiver's display and its keys, laid
 * over the real ones, and the places to press. On a narrow screen, or with a
 * photo for a room, the receiver comes to the foot of the page instead.
 */
export function HiFi(sources: Sources) {
  const { t, lang } = useI18n();
  const h = t.now.hifi;
  const fr = lang === "fr";
  const { blip } = useSound();
  const reduced = useReduced();
  const { channels } = useChannels(sources);
  const [records, code, , status] = channels;
  const { track, playing } = sources.listen;
  const count = records.length;
  const [at, setAt] = useState(0);
  const front = Math.min(at, Math.max(0, count - 1));
  const record: Signal | undefined = records[front];
  const heard = useListening();
  const songs: Song[] = useMemo(() => records.map((s) => ({ title: s.title, artist: s.body, url: s.url, cover: s.cover || s.image })), [records]);
  /** on the turntable by the visitor's hand */
  const on = !!record && heard.song?.url === record.url && record.url !== "";
  const sounding = on && heard.state === "playing";
  const onAir = front === 0 && playing;
  const progress = useTrackProgress(track, playing, onAir);

  /* ── the room: its sleeves, and where things land on the screen ── */
  const r = useRoom();
  const narrow = useMedia("(max-width: 1023px)");
  const root = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);
  useRoomEffect(
    (room) => {
      room.records(count);
      return () => {
        room.flip(0);
        room.forgetSleeves();
      };
    },
    [count, records]
  );
  useRoomEffect(
    (room) => {
      let dead = false;
      room.flip(front, reduced);
      import("@/components/room/prints").then(async ({ sleeve }) => {
        for (const n of [front, front + 1, front + 2, front + 3, front + 4, front + 5, front - 1, front - 2]) {
          const s = records[n];
          if (!s || room.hasSleeve(n)) continue;
          const tex = await sleeve(s.cover || s.image, `${s.title} ${s.body}`);
          if (dead) return tex.dispose();
          room.sleeve(n, tex);
        }
      });
      return () => {
        dead = true;
      };
    },
    [front, records, reduced]
  );
  useEffect(() => {
    if (!r) return;
    return r.onFrame(() => {
      const there = r.at === "now" && !r.moving;
      root.current?.toggleAttribute("data-there", there);
      if (!there) return;
      for (const el of root.current?.querySelectorAll<HTMLElement>("[data-over]") ?? []) {
        const b = r.rect(el.dataset.over as "amp" | "row" | "wall");
        if (!b) continue;
        el.style.setProperty("--x", `${b.x.toFixed(1)}px`);
        el.style.setProperty("--y", `${b.y.toFixed(1)}px`);
        el.style.setProperty("--w", `${b.w.toFixed(1)}px`);
        el.style.setProperty("--h", `${b.h.toFixed(1)}px`);
      }
    });
  }, [r]);

  const turn = (to: number) => {
    const next = Math.max(0, Math.min(count - 1, to));
    if (next === front) return;
    setAt(next);
    blip("flip");
  };
  const play = () => {
    if (!record || !playable(record.url)) return;
    blip(on ? "toggle" : "seat");
    if (on && heard.state !== "waiting") toggle();
    else hear(songs, front);
  };

  // when a song ends the next one goes on: its record comes to the front
  const followed = useRef<string | null>(null);
  useEffect(() => {
    const url = heard.song?.url ?? null;
    if (url === followed.current) return;
    const before = followed.current;
    followed.current = url;
    const i = url && before ? records.findIndex((r) => r.url === url) : -1;
    if (i >= 0) queueMicrotask(() => setAt(i));
  }, [heard.song, records]);

  const drag = useRef<{ id: number; x: number; to: number; moved: boolean } | null>(null);
  const swiped = useRef(false);
  const wheel = useRef(0);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    // sideways on a trackpad; up and down still belongs to the page
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      wheel.current += e.deltaX;
      if (Math.abs(wheel.current) < 40) return;
      const by = Math.sign(wheel.current);
      wheel.current = 0;
      setAt((v) => Math.max(0, Math.min(count - 1, v + by)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [count]);

  const when = record?.at ? `${localStamp(record.at, fr, "short")}, ${localStamp(record.at, fr, "time")}` : "";
  const note = [
    { k: h.building, s: status[0] },
    { k: h.pushed, s: code[0] },
  ].filter((n) => n.s?.title);
  const paused = on && heard.state === "paused";
  const says = sounding ? h.sounding : paused ? h.paused : onAir ? h.onAir : when ? h.played.replace("{when}", when) : "";

  // one receiver at a time: on a narrow window it's the one at the foot of the page
  useRoomEffect(
    (room) => {
      room.receiver(!narrow);
      return () => room.receiver(true);
    },
    [narrow]
  );
  const words = note.map(({ k, s }) => `${k}\n${s.title}`).join("\n\n");
  useRoomEffect(
    (room) => {
      if (narrow) return room.pin(null);
      let dead = false;
      import("@/components/room/prints")
        .then((p) => p.note(h.note, words.split("\n\n").map((l) => l.split("\n") as [string, string])))
        .then((tex) => (dead ? tex.dispose() : room.pin(tex)));
      return () => {
        dead = true;
      };
    },
    [words, h.note, narrow]
  );

  return (
    <AppWindow app="now" bare>
      <div ref={root} className="hifi" data-room={!!r || undefined} data-panel={!r || narrow || undefined}>
        <aside className="hifi-note" data-over="wall" aria-label={h.note}>
          <h2>{h.note}</h2>
          <dl>
            {note.map(({ k, s }) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>
                  {s.url.startsWith("/") ? (
                    <Link href={s.url}>{s.title}</Link>
                  ) : (
                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                      {s.title}
                    </a>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </aside>

        {count > 0 && (
          <div
            ref={row}
            className="hifi-row"
            data-over="row"
            role="listbox"
            tabIndex={0}
            aria-label={h.records}
            aria-activedescendant={`record-${front}`}
            onKeyDown={(e) => {
              if (e.altKey || e.metaKey || e.ctrlKey) return;
              const to = { ArrowLeft: front - 1, ArrowRight: front + 1, Home: 0, End: count - 1 }[e.key];
              if (to != null) turn(to);
              else if (e.key === "Enter" || e.key === " ") play();
              else return;
              e.preventDefault();
            }}
            onPointerDown={(e) => {
              if (e.button) return;
              swiped.current = false;
              drag.current = { id: e.pointerId, x: e.clientX, to: front, moved: false };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || d.id !== e.pointerId) return;
              const dx = e.clientX - d.x;
              if (!d.moved) {
                if (Math.abs(dx) < 8) return;
                d.moved = true;
                e.currentTarget.setPointerCapture(e.pointerId);
              }
              // the row follows the hand, one record for every tenth of its width
              const at = Math.max(0, Math.min(count - 1, front - (dx / e.currentTarget.offsetWidth) * 5));
              d.to = Math.round(at + (dx < 0 ? 0.25 : -0.25));
              r?.flip(at, true);
            }}
            onPointerUp={() => {
              const d = drag.current;
              drag.current = null;
              if (!d?.moved) return;
              swiped.current = true;
              const to = Math.max(0, Math.min(count - 1, d.to));
              if (to === front) r?.flip(front);
              else turn(to);
            }}
            onPointerCancel={() => {
              drag.current = null;
              r?.flip(front);
            }}
          >
            {records.slice(front, front + ROW).map((s, d) => (
              <div
                key={`${s.at ?? "now"}-${s.title}`}
                id={`record-${front + d}`}
                role="option"
                aria-selected={d === 0}
                aria-label={`${s.title}, ${s.body}`}
                title={d ? `${s.title}, ${s.body}` : undefined}
                style={{ left: `${d ? ((WHOLE + APART * (d - 1)) / ALL) * 100 : 0}%`, width: `${((d ? APART : WHOLE) / ALL) * 100}%` }}
                onClick={() => {
                  if (swiped.current) return;
                  if (d) turn(front + d);
                  else play();
                }}
              />
            ))}
          </div>
        )}

        <div className="hifi-set" data-over="amp" data-sounding={sounding || undefined}>
          {record && (
            <span className="hifi-thumb" aria-hidden>
              <PixelCover seed={`${record.title} ${record.body}`} n={48} />
              {record.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={record.image} src={record.image} alt="" decoding="async" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.hidden = true)} />
              )}
            </span>
          )}
          <div className="hifi-glass" data-lit={sounding || onAir || undefined}>
            <p className="hifi-says">
              <span>{says}</span>
              <span className="hifi-bars" aria-hidden>
                {Array.from({ length: 9 }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
              {!sounding && onAir && progress != null && record?.durationMs ? <span className="hifi-num">{`${fmtMs(progress)} / ${fmtMs(record.durationMs)}`}</span> : null}
            </p>
            <h2 key={record?.title}>
              <span>{record?.title ?? h.silence}</span>
            </h2>
            <p className="hifi-by">
              <span>{record?.body ?? h.silenceBody}</span>
              {count > 1 && <span className="hifi-num" aria-hidden>{`${front + 1}/${count}`}</span>}
            </p>
            <span className="sr-only" aria-live="polite">
              {record ? `${record.title}, ${record.body}. ${says}` : h.silence}
            </span>
          </div>
          <div className="hifi-keys">
            <button type="button" onClick={() => turn(front - 1)} disabled={front === 0} aria-label={h.previous}>
              <Chevron back />
            </button>
            <button type="button" className="hifi-play" onClick={play} disabled={!playable(record?.url)} title={t.shell.listen.how} aria-describedby="hifi-how">
              <svg viewBox="0 0 12 12" width="13" height="13" shapeRendering="crispEdges" fill="currentColor" aria-hidden>
                {sounding ? <path d="M2 1h3v10H2zM7 1h3v10H7z" /> : <path d="M2 0h2v1h2v1h2v1h2v2h1v2h-1v2H8v1H6v1H4v1H2z" />}
              </svg>
              {sounding ? t.shell.listen.pause : paused ? t.shell.listen.resume : t.shell.listen.listen}
            </button>
            <button type="button" onClick={() => turn(front + 1)} disabled={front >= count - 1} aria-label={h.next}>
              <Chevron />
            </button>
          </div>
          <span id="hifi-how" className="sr-only">
            {t.shell.listen.how}
          </span>
        </div>
      </div>
    </AppWindow>
  );
}
