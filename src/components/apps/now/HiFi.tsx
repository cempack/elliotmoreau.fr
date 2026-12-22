"use client";

import "./hifi.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { useReduced } from "@/hooks/env";
import { AppWindow } from "@/components/os/AppWindow";
import { Chevron, Out } from "@/components/Out";
import { listen as hear, playable, toggle, type Song } from "@/components/os/listen/player";
import { useListening } from "@/components/os/listen/useListening";
import { PixelCover } from "./Cover";
import { useTrackProgress, fmtMs } from "./lib";
import { localStamp, useChannels, type Signal, type Sources } from "./signals";

/** how many records stand on each side of the one in front */
const REACH = 6;

/** where a record stands, `d` places from the front one: square to you, then turned aside like the rest of the row */
function stand(d: number) {
  const near = Math.max(-1, Math.min(1, d));
  const far = d - near;
  return `translate3d(calc(${(near * 0.74 + far * 0.235).toFixed(4)} * var(--lp)), 0, calc(${(-Math.abs(near) * 0.62 - Math.abs(far) * 0.05).toFixed(4)} * var(--lp))) rotateY(${(-near * 58).toFixed(2)}deg)`;
}

/** with nothing on its left yet, the row starts a little to the left of the middle */
const lead = (at: number) => Math.max(0, 1 - at / 3).toFixed(3);

/**
 * Now: the hi-fi. What Elliot has been playing stands in a row on top of the
 * receiver, in front of the turntable; flip through it, and Listen puts the
 * record on. The receiver's display says what it is and when he played it, and
 * the note on the wall says what else is going on.
 */
export function HiFi(sources: Sources) {
  const { t, lang } = useI18n();
  const h = t.now.hifi;
  const fr = lang === "fr";
  const { blip } = useSound();
  const reduced = useReduced();
  const { channels } = useChannels(sources);
  const [records, code, posts, status] = channels;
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

  /* ── the row: it slides to the record in front, or follows the hand ── */
  const row = useRef<HTMLDivElement>(null);
  const pos = useRef(0);
  const goal = useRef(0);
  const raf = useRef(0);
  const paint = useCallback(() => {
    row.current?.style.setProperty("--from", lead(pos.current));
    row.current?.querySelectorAll<HTMLElement>("[data-i]").forEach((el) => {
      const d = Number(el.dataset.i) - pos.current;
      el.style.transform = stand(d);
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 4));
      el.style.setProperty("--shade", String(Math.min(1, Math.abs(d)).toFixed(3)));
    });
  }, []);
  const slide = useCallback(() => {
    cancelAnimationFrame(raf.current);
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const gap = goal.current - pos.current;
      pos.current = Math.abs(gap) < 0.002 ? goal.current : pos.current + gap * (1 - Math.exp(-11 * dt));
      paint();
      if (pos.current !== goal.current) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }, [paint]);
  useEffect(() => {
    goal.current = front;
    if (reduced) {
      pos.current = front;
      paint();
    } else slide();
    return () => cancelAnimationFrame(raf.current);
  }, [front, count, reduced, paint, slide]);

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

  const drag = useRef<{ id: number; x: number; from: number; moved: boolean; w: number } | null>(null);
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

  const when = record?.at ? `${localStamp(record.at, fr, "day")}, ${localStamp(record.at, fr, "time")}` : "";
  const note = [
    { k: h.building, s: status[0] },
    { k: h.pushed, s: code[0] },
    { k: h.wrote, s: posts[0] },
  ].filter((n) => n.s?.title);

  return (
    <AppWindow app="now" bare>
      <div className="hifi">
        <aside className="hifi-note" aria-label={h.note}>
          <h2>{h.note}</h2>
          <dl>
            {note.map(({ k, s }) => (
              <div key={k}>
                <dt>
                  {k}
                  {s.at && <time dateTime={s.at}>{localStamp(s.at, fr, "day")}</time>}
                </dt>
                <dd>
                  {s.url.startsWith("/") ? (
                    <Link href={s.url}>{s.title}</Link>
                  ) : (
                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                      {s.title}
                    </a>
                  )}
                  {s.body && <span>{s.body}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </aside>

        {count > 0 && (
          <div
            ref={row}
            className="hifi-row"
            style={{ "--from": lead(front) } as React.CSSProperties}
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
              drag.current = { id: e.pointerId, x: e.clientX, from: pos.current, moved: false, w: row.current?.querySelector<HTMLElement>("[data-i]")?.offsetWidth ?? 240 };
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
              cancelAnimationFrame(raf.current);
              pos.current = Math.max(-0.4, Math.min(count - 0.6, d.from - dx / (d.w * 0.42)));
              paint();
            }}
            onPointerUp={(e) => {
              const d = drag.current;
              drag.current = null;
              if (!d?.moved) return;
              swiped.current = true;
              const to = Math.max(0, Math.min(count - 1, Math.round(pos.current - (e.clientX < d.x ? -0.2 : 0.2))));
              goal.current = to;
              if (to !== front) turn(to);
              slide();
            }}
            onPointerCancel={() => {
              drag.current = null;
              slide();
            }}
          >
            {records.map((r, i) => {
              if (Math.abs(i - front) > REACH + 1) return null;
              const art = Math.abs(i - front) <= 2 ? r.cover || r.image : r.image || r.cover;
              const taken = r.url !== "" && heard.song?.url === r.url;
              return (
                <div
                  key={`${r.at ?? "now"}-${r.title}`}
                  id={`record-${i}`}
                  data-i={i}
                  data-front={i === front || undefined}
                  role="option"
                  aria-selected={i === front}
                  aria-label={`${r.title}, ${r.body}`}
                  className="hifi-lp"
                  style={{ transform: stand(i - front), zIndex: 100 - Math.abs(i - front) * 4, "--shade": Math.min(1, Math.abs(i - front)) } as React.CSSProperties}
                  onClick={() => {
                    if (swiped.current) return;
                    if (i === front) play();
                    else turn(i);
                  }}
                >
                  <span className="hifi-disc" data-out={taken || undefined} aria-hidden />
                  <span className="hifi-sleeve">
                    <PixelCover seed={`${r.title} ${r.body}`} n={48} />
                    {art && (
                      // Spotify's own renditions
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={art}
                        src={art}
                        alt=""
                        draggable={false}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.hidden = true;
                        }}
                      />
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className="hifi-set" data-sounding={sounding || undefined}>
          <div className="hifi-face">
            <div className="hifi-glass">
              <p className="hifi-lamps" aria-hidden>
                <span data-on={onAir || undefined}>{h.onAir}</span>
                <span data-on={sounding || undefined}>{h.sounding}</span>
                <span className="hifi-count">{count ? `${String(front + 1).padStart(2, "0")}/${String(count).padStart(2, "0")}` : "--/--"}</span>
              </p>
              <h2 key={record?.title}>
                <span>{record?.title ?? h.silence}</span>
              </h2>
              <p className="hifi-by">
                <span>{record?.body ?? h.silenceBody}</span>
                <span>{onAir ? (progress != null && record?.durationMs ? `${fmtMs(progress)} / ${fmtMs(record.durationMs)}` : "") : when}</span>
              </p>
              <span className="hifi-bars" aria-hidden>
                {Array.from({ length: 14 }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
              <span className="sr-only" aria-live="polite">
                {record ? `${record.title}, ${record.body}. ${onAir ? h.onAirLong : when}` : h.silence}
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
                {sounding ? t.shell.listen.pause : on && heard.state === "paused" ? t.shell.listen.resume : t.shell.listen.listen}
              </button>
              <button type="button" onClick={() => turn(front + 1)} disabled={front >= count - 1} aria-label={h.next}>
                <Chevron />
              </button>
              {record?.url && (
                <a href={record.url} target="_blank" rel="noopener noreferrer">
                  Spotify <Out />
                </a>
              )}
            </div>
          </div>
          <span id="hifi-how" className="sr-only">
            {t.shell.listen.how}
          </span>
        </div>
      </div>
    </AppWindow>
  );
}
