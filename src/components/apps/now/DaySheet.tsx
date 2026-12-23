"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { useRoomEffect } from "@/components/room/stage";
import { WinIcon } from "@/components/os/window/WinIcon";
import { localStamp, type Signal } from "./signals";
import { still, type Stage } from "./useStage";
import type { Box } from "./places";

type Day = { code: Signal[]; writing: Signal[]; status: Signal[]; records: Signal[] };

/**
 * The day, on printer paper: what Elliot codes, writes and plays. Folded, it
 * is a note taped to the wall by the hi-fi, or on a phone the end of the
 * paper hanging out from under it, with the latest of each on it. Pressed, it
 * prints out in full. It never covers the television.
 */
export function DaySheet({ stage, day, open, onOpen, watching, room, onRecord }: { stage: Stage | null; day: Day; open: boolean; onOpen: (yes: boolean) => void; watching: boolean; room: boolean; onRecord: (n: number) => void }) {
  const { t, lang, path } = useI18n();
  const h = t.now.hifi;
  const fr = lang === "fr";
  const { blip } = useSound();
  const sheet = useRef<HTMLElement>(null);
  const tab = useRef<HTMLButtonElement>(null);
  const { code, writing, status, records } = day;
  const focus = status[0];
  const short = [
    { k: h.building, v: focus?.title },
    { k: h.pushed, v: code[0]?.title },
    { k: h.wrote, v: writing[0]?.title },
  ].filter((n): n is { k: string; v: string } => !!n.v);

  const row = stage?.plan.kind === "row";
  // on a wide window the note is printed on the room's own wall
  const words = short.map(({ k, v }) => `${k}\n${v}`).join("\n\n");
  useRoomEffect(
    (r) => {
      if (!row || still()) return r.pin(null);
      let dead = false;
      import("@/components/room/prints")
        .then((p) => p.note(h.note, words.split("\n\n").map((l) => l.split("\n") as [string, string]), h.unfold))
        .then((tex) => (dead ? tex.dispose() : r.pin(tex)));
      return () => {
        dead = true;
      };
    },
    [words, h.note, h.unfold, row]
  );

  useEffect(() => {
    if (!open) return;
    const away = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      onOpen(false);
      tab.current?.focus();
    };
    const out = (e: PointerEvent) => {
      const at = e.target as Element;
      if (at.closest(".hifi-day, .hifi-paper, .tv, .os-menubar, .os-dock, .os-tabbar")) return;
      onOpen(false);
    };
    window.addEventListener("keydown", away);
    window.addEventListener("pointerdown", out);
    sheet.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("keydown", away);
      window.removeEventListener("pointerdown", out);
    };
  }, [open, onOpen]);

  const shut = () => {
    blip("close");
    onOpen(false);
  };
  const stamp = (s: Signal) => (s.at ? `${localStamp(s.at, fr, "short")}${s.at.includes("T") ? `, ${localStamp(s.at, fr, "time")}` : ""}` : "");
  const line = (s: Signal, sub?: string) => {
    const inner = (
      <>
        <b>{s.title}</b>
        {sub && <span>{sub}</span>}
        <time>{stamp(s)}</time>
      </>
    );
    return s.url.startsWith("/") ? (
      <Link href={s.url}>{inner}</Link>
    ) : (
      <a href={s.url} target="_blank" rel="noopener noreferrer">
        {inner}
      </a>
    );
  };

  const at = stage && folded(stage);
  const full = stage && unfolded(stage, watching);
  const fits = at ? Math.max(0, Math.min(short.length, Math.floor((at.h - HEAD) / LINE))) : 0;
  const px = (b: Box) => ({ left: b.x, top: b.y, width: b.w, height: b.h });

  return (
    <>
      {at && (
        <button
          ref={tab}
          type="button"
          className="hifi-paper"
          data-wall={row || undefined}
          data-printed={(row && room) || undefined}
          style={px(at)}
          aria-expanded={open}
          aria-controls="hifi-day"
          onClick={() => {
            blip(open ? "close" : "open");
            onOpen(!open);
          }}
        >
          <span className="hifi-paper-head">
            {h.note}
            <i>{open ? h.close : h.unfold}</i>
          </span>
          {short.slice(0, row ? 3 : fits).map(({ k, v }) => (
            <span key={k} className="hifi-paper-line">
              <i>{k}</i> <b>{v}</b>
            </span>
          ))}
        </button>
      )}
      <section ref={sheet} id="hifi-day" className="hifi-day" role="dialog" aria-label={h.day} tabIndex={-1} hidden={!open} style={full ? px(full) : undefined}>
        <div className="hifi-day-feed" data-lenis-prevent>
          <header>
            <h2>{h.day}</h2>
            <button type="button" className="k-key" aria-label={h.fold} onClick={shut}>
              <WinIcon kind="close" />
            </button>
          </header>
          {focus && (
            <>
              <h3>{h.building}</h3>
              <ul>
                <li>{line({ ...focus, at: undefined }, focus.body)}</li>
              </ul>
            </>
          )}
          <h3>{h.code}</h3>
          <ul>
            {code.slice(0, 8).map((s, i) => (
              <li key={i}>{line(s, s.body)}</li>
            ))}
          </ul>
          {!code.length && <p>{h.noCode}</p>}
          <h3>{h.posts}</h3>
          <ul>
            {writing.slice(0, 3).map((s) => (
              <li key={s.url}>{line(s)}</li>
            ))}
          </ul>
          <p>{writing.length ? <Link className="k-link" href={path("/blog")}>{h.allPosts}</Link> : h.noPosts}</p>
          <h3>{h.played}</h3>
          <ul>
            {records.map((s, i) => (
              <li key={`${s.url}${i}`}>
                <button
                  type="button"
                  onClick={() => {
                    onRecord(i);
                    shut();
                  }}
                >
                  <b>{s.title}</b>
                  <span>{s.body}</span>
                  <time>{stamp(s)}</time>
                </button>
              </li>
            ))}
          </ul>
          {!records.length && <p>{h.noSongs}</p>}
          <p className="hifi-day-small">
            {h.youtube}{" "}
            <a className="k-link" href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">
              {h.terms}
            </a>
            {", "}
            <a className="k-link" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
              {h.privacy}
            </a>
          </p>
        </div>
      </section>
    </>
  );
}

/** the paper is torn off between two lines, never through one: its heading with what's around it, and a line */
const [HEAD, LINE] = [44, 22];

/** the end of the paper that shows */
function folded(s: Stage): Box {
  const { amp, plan: p, free } = s;
  if (p.kind === "row") return s.note;
  const top = amp.y + amp.h + amp.w * 0.028;
  const near = p.kind === "near";
  const room = near ? p.H - top - 8 : p.H - free.bottom - 4 - top;
  const h = HEAD + LINE * Math.max(0, Math.min(3, Math.floor((room - HEAD) / LINE)));
  return near ? { x: amp.x + 6, y: Math.min(top, p.H - h - 4), w: Math.min(268, p.W / 2 - 40 - amp.x), h } : { x: amp.x + 14, y: top, w: amp.w - 28, h };
}
/** all of it, clear of the bars and of the television */
function unfolded(s: Stage, watching: boolean): Box {
  const { plan: p, free, shell } = s;
  const foot = p.H - free.bottom - 6;
  if (p.kind === "row") return { x: Math.max(18, Math.min(s.note.x - 60, shell.x - 440)), y: free.top + 8, w: 400, h: foot - free.top - 8 };
  if (p.kind === "near") return { x: Math.max(10, free.side), y: free.top + 4, w: shell.x - 20 - Math.max(10, free.side), h: foot - free.top - 4 };
  const top = watching ? shell.y + shell.h + 8 : free.top + 2;
  const w = Math.min(560, p.W - 20);
  return { x: (p.W - w) / 2, y: top, w, h: foot - top };
}
