"use client";

import "./hifi.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { useReduced } from "@/hooks/env";
import { AppWindow } from "@/components/os/AppWindow";
import { Chevron } from "@/components/Out";
import { useRoom, useRoomEffect } from "@/components/room/stage";
import { SCREEN, listen as hear, playable, position, stop, toggle, type Song } from "@/components/os/listen/player";
import { live } from "@/components/os/listen/live";
import { tvSeat } from "@/components/os/listen/tvSeat";
import { useListening, useLive, useOffline } from "@/components/os/listen/useListening";
import type { Stand } from "./stand";
import { drawSleeve, looks, type Record } from "./sleeves";
import { localStamp, useChannels, type Signal, type Sources } from "./signals";
import { still, useStage, type Stage } from "./useStage";
import { DaySheet } from "./DaySheet";
import { Digits } from "./Digits";
import { fmtMs } from "./lib";

/** the room's own copy of Now, once it has one */
let stand: Stand | null = null;

/**
 * Now: the hi-fi. What Elliot has been playing stands in a row of real
 * sleeves; flip through it, and Listen takes the record out and plays the
 * whole song, on the little television beside it. The song Elliot is playing
 * this minute is joined where it is, and followed.
 *
 * All of it stands in the room (stand.ts). Here are the words on the display,
 * the keys, and the places to press, laid over the real ones (places.ts).
 */
export function HiFi(sources: Sources) {
  const { t, lang } = useI18n();
  const h = t.now.hifi;
  const l = t.shell.listen;
  const fr = lang === "fr";
  const { blip } = useSound();
  const reduced = useReduced();
  const { channels } = useChannels(sources);
  const [records, code, writing, status] = channels;
  const count = records.length;
  const heard = useListening();
  const beat = useLive();
  const offline = useOffline();
  const playing = beat ? beat.playing : sources.listen.playing;
  const r = useRoom();
  const stage = useStage(!!r);

  /* ── the record in front ── */
  const [at, setAt] = useState(0);
  const front = Math.min(at, Math.max(0, count - 1));
  const record: Signal | undefined = records[front];
  // a new song goes in front of the others: whoever was looking at another record keeps it
  const first = records[0] ? keyOf(records[0]) : "";
  const [newest, setNewest] = useState(first);
  if (first !== newest) {
    setNewest(first);
    if (at > 0 && records[1] && keyOf(records[1]) === newest) setAt(at + 1);
  }
  const songs: Song[] = useMemo(() => records.map((s) => ({ title: s.title, artist: s.body, url: s.url, cover: s.cover || s.image })), [records]);
  const sleeves: Record[] = useMemo(() => {
    // counted from the oldest, so a new one on top changes none of the others
    const look = looks(songs.slice().reverse()).reverse();
    return songs.map((s, i) => ({ key: `${keyOf(records[i])}#${look[i]}`, title: s.title, artist: s.artist, cover: s.cover, look: look[i] }));
  }, [songs, records]);

  const on = !!record && heard.song?.url === record.url && record.url !== "";
  const sounding = on && heard.state === "playing";
  const paused = on && heard.state === "paused";
  const onAir = front === 0 && playing;
  /** the television is out: a visitor is listening */
  const watching = SCREEN === "tv" && !!heard.song;
  /** whose record is on the turntable */
  const platter = heard.song?.url ?? (playing ? records[0]?.url : undefined) ?? null;

  /* ── the room ── */
  useRoomEffect(
    (room) => {
      let dead = false;
      let leave = () => {};
      void import("./stand").then(({ Stand }) => {
        if (dead) return;
        const s = (stand = room.fix("now", (host) => new Stand(host)));
        window.clearTimeout(going);
        s.here(true);
        window.dispatchEvent(new Event("em-stand"));
        leave = () => {
          s.tv(false);
          s.shine(false);
          // the camera has turned away before anything changes
          going = window.setTimeout(() => {
            s.here(false);
            room.receiver(1);
          }, 900);
        };
      });
      return () => {
        dead = true;
        leave();
        stand = null;
      };
    },
    []
  );
  const p = stage?.plan;
  useRoomEffect(
    (room) => {
      if (!p) return;
      room.receiver(p.tall);
      return room.seat("now", () => p.shot);
    },
    [p]
  );
  useStandEffect((s) => p && s.place(p), [p]);
  const before = useRef("");
  useStandEffect(
    (s) => {
      if (still()) return;
      s.records(sleeves);
      // the new one comes in from behind the one that was in front
      if (before.current && sleeves[1]?.key === before.current && front === 0) s.front(1, true);
      before.current = sleeves[0]?.key ?? "";
      s.front(front);
    },
    [sleeves]
  );
  useStandEffect((s) => s.front(front), [front]);
  useStandEffect((s) => s.tv(watching), [watching]);
  useStandEffect((s) => s.shine(watching && heard.state === "playing"), [watching, heard.state]);
  useRoomEffect(
    (room) => {
      const move = () => {
        const p = position();
        const b = live.get();
        // (up on its rest until there is something to hear)
        if (heard.song) room.needle(p?.of ? Math.min(1, p.at / p.of) : null);
        else if (playing) room.needle(b?.durationMs ? live.at() / (b.durationMs / 1000) : 0.2);
      };
      move();
      const id = window.setInterval(move, reduced ? 6000 : 2000);
      return () => window.clearInterval(id);
    },
    [heard.song, playing, reduced]
  );
  // another record goes on: out of its sleeve and over to the turntable, and the last one back
  const spun = useRef<string | null>(null);
  useStandEffect(
    (s) => {
      const last = spun.current;
      spun.current = platter;
      if (!platter || !last || platter === last) return;
      const i = records.findIndex((x) => x.url === last);
      s.fly(sleeves[i]?.key ?? null);
      // (a visitor's own record moves the arm by itself: Prints.tsx)
      if (!heard.song) r?.swap();
    },
    [platter]
  );

  /* ── the camera is there, and so is the television ── */
  const [there, setThere] = useState(false);
  const [clear, setClear] = useState(false);
  const watchingNow = useRef(watching);
  useEffect(() => {
    watchingNow.current = watching;
  }, [watching]);
  useEffect(() => {
    if (!r) return;
    return r.onFrame(() => {
      const here = r.at === "now" && !r.moving;
      setThere(here);
      setClear(here && (!stand || !watchingNow.current || stand.clear));
    });
  }, [r]);
  const ready = !!stage && (!r || there);
  const tvAt = useMemo(() => {
    if (!stage) return null;
    const real = !!r || (stage.plan.kind === "row" && stage.tv.h > 204.5);
    return { hole: stage.tv, shell: stage.shell, real };
  }, [stage, r]);
  useEffect(() => {
    if (SCREEN !== "tv") return;
    tvSeat.set(stage && tvAt && (!r || clear) ? tvAt : "wait");
  }, [r, clear, stage, tvAt]);
  useEffect(() => () => tvSeat.set(null), []);

  /* ── what the visitor does ── */
  const turn = useCallback(
    (to: number) => {
      const next = Math.max(0, Math.min(count - 1, to));
      if (next === front) return stand?.front(front);
      setAt(next);
      blip("flip");
    },
    [count, front, blip]
  );
  const play = () => {
    if (!record || !playable(record.url)) return;
    blip(on ? "toggle" : "seat");
    if (!on) hear(songs, front);
    // still looking, or waiting for a tap on the screen: the key calls it off
    else if (heard.state === "waiting" && heard.hint !== "stall") stop();
    else toggle();
  };
  // when a song ends the next one goes on: its record comes to the front
  const followed = useRef<string | null>(null);
  useEffect(() => {
    const url = heard.song?.url ?? null;
    if (url === followed.current) return;
    const was = followed.current;
    followed.current = url;
    const i = url && was ? records.findIndex((x) => x.url === url) : -1;
    if (i >= 0) queueMicrotask(() => setAt(i));
  }, [heard.song, records]);

  const row = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; t: number; at: number; /** records a second */ speed: number; moved: boolean } | null>(null);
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
  }, [count, stage]);

  /* ── what the display says ── */
  const when = record?.at ? `${localStamp(record.at, fr, "short")}, ${localStamp(record.at, fr, "time")}` : "";
  const hint = on ? heard.hint : null;
  const says =
    on && offline && heard.state !== "playing" ? h.offline
    : on && heard.state === "blocked" ? h.blocked
    : hint ? h.why[hint]
    : on && heard.state === "waiting" ? h.looking
    : sounding ? (heard.along ? h.along : heard.by === "clip" && SCREEN === "tv" ? h.clip : h.sounding)
    : paused ? h.paused
    : onAir ? h.onAir
    : front === 0 && beat && !beat.playing && beat.track.url === record?.url ? h.why.elliot
    : when;
  const joins = onAir && SCREEN === "tv";
  const busy = on && heard.state === "waiting" && hint !== "stall";
  const key = sounding || hint === "stall" ? l.pause : busy ? l.stop : on && heard.state === "blocked" ? l.retry : paused ? l.resume : joins ? h.join : l.listen;
  const lit = sounding || onAir || !!hint;

  const [open, setOpen] = useState(false);
  const day = { code, writing, status, records };
  const box = (b: { x: number; y: number; w: number; h: number }) => ({ left: b.x, top: b.y, width: b.w, height: b.h });

  return (
    <AppWindow app="now" bare>
      <div className="hifi" data-kind={p?.kind} data-ready={ready || undefined} data-photo={!r || undefined} onPointerDownCapture={() => stand?.land()}>
        {stage && !r && <PhotoSleeves stage={stage} sleeves={sleeves} front={front} watching={watching} />}

        {stage && count > 0 && (
          <div
            ref={row}
            className="hifi-row"
            role="listbox"
            tabIndex={0}
            aria-label={h.records}
            aria-activedescendant={`record-${front}`}
            style={box(rowOf(stage))}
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
              drag.current = { id: e.pointerId, x: e.clientX, t: e.timeStamp, at: front, speed: 0, moved: false };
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
              // the sleeve stays under the finger; past the ends it gives a little
              const raw = front - dx / (stage.sleeve(0, 0).w * 0.55);
              const at = raw < 0 ? raw * 0.2 : raw > count - 1 ? count - 1 + (raw - count + 1) * 0.2 : raw;
              const s = Math.max(0.004, (e.timeStamp - d.t) / 1000);
              d.speed += ((at - d.at) / s - d.speed) * Math.min(1, s * 22);
              d.t = e.timeStamp;
              d.at = at;
              stand?.front(at, true);
            }}
            onPointerUp={(e) => {
              const d = drag.current;
              drag.current = null;
              if (!d?.moved) return;
              swiped.current = true;
              // let go while moving, they fall on in the direction of the hand: a flick turns a few
              const speed = e.timeStamp - d.t > 90 ? 0 : Math.max(-22, Math.min(22, d.speed));
              const to = Math.max(0, Math.min(count - 1, Math.round(d.at + speed * 0.17)));
              stand?.front(to, false, speed);
              turn(to);
            }}
            onPointerCancel={() => {
              drag.current = null;
              stand?.front(front);
            }}
          >
            {places(stage, front, count, watching).map(({ n, x, y, w, h: tall }) => (
              <div
                key={n}
                id={`record-${n}`}
                role="option"
                aria-selected={n === front}
                aria-label={`${records[n].title}, ${records[n].body}`}
                title={n === front ? undefined : `${records[n].title}, ${records[n].body}`}
                style={{ left: x, top: y, width: w, height: tall }}
                onClick={() => {
                  if (swiped.current) return;
                  // put away beside the television, they are leafed through; otherwise the one in front goes on
                  if (n !== front) turn(n);
                  else if (watching && stage.plan.rests && stage.plan.ledge != null) turn(front + 1 < count ? front + 1 : 0);
                  else play();
                }}
              />
            ))}
          </div>
        )}

        {stage && (
          <div className="hifi-set" style={{ ...box(stage.amp), "--u": `${stage.amp.w / 100}px` } as React.CSSProperties} data-lit={lit || undefined}>
            <div className="hifi-glass k-screen">
              <p className="hifi-says">
                <Words text={says} />
                {count > 1 && <Digits text={`${front + 1}/${count}`} />}
              </p>
              <h2 key={record?.title}>{record ? <Words text={record.title} /> : h.silence}</h2>
              <p className="hifi-by">
                <span>{record?.body ?? h.silenceBody}</span>
                <Clock mine={on} his={onAir && !on} of={record?.durationMs} brief={p?.kind !== "row"} />
              </p>
              <span className="sr-only" aria-live="polite">
                {record ? `${record.title}, ${record.body}. ${says}` : h.silence}
              </span>
            </div>
            <div className="hifi-keys">
              <button type="button" className="k-key hifi-play" data-tone="red" onClick={play} disabled={!playable(record?.url)} title={l.how} aria-describedby="hifi-how" aria-pressed={sounding}>
                <svg viewBox="0 0 12 12" width="12" height="12" shapeRendering="crispEdges" fill="currentColor" aria-hidden>
                  {busy ? <path d="M2 2h8v8H2z" /> : sounding || hint === "stall" ? <path d="M2 1h3v10H2zM7 1h3v10H7z" /> : <path d="M2 0h2v1h2v1h2v1h2v2h1v2h-1v2H8v1H6v1H4v1H2z" />}
                </svg>
                <span>{key}</span>
              </button>
              <button type="button" className="k-key" onClick={() => turn(front - 1)} disabled={front === 0} aria-label={h.previous}>
                <Chevron back />
              </button>
              <button type="button" className="k-key" onClick={() => turn(front + 1)} disabled={front >= count - 1} aria-label={h.next}>
                <Chevron />
              </button>
            </div>
            <span id="hifi-how" className="sr-only">
              {l.how}
            </span>
          </div>
        )}

        <DaySheet stage={stage} day={day} open={open} onOpen={setOpen} watching={watching} room={!!r} onRecord={(n) => setAt(n)} />
      </div>
    </AppWindow>
  );
}

let going = 0;
const keyOf = (s: Signal) => s.url || `${s.title} ${s.body}`;

/** run something against what stands in the room, now or as soon as it's there, and whenever `deps` change */
function useStandEffect(run: (s: Stand) => void, deps: React.DependencyList) {
  const last = useRef(run);
  useEffect(() => {
    last.current = run;
  });
  useEffect(() => {
    if (stand) return void last.current(stand);
    const come = () => stand && last.current(stand);
    window.addEventListener("em-stand", come, { once: true });
    return () => window.removeEventListener("em-stand", come);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** the strip of the screen that turns the records when it's swiped */
function rowOf(s: Stage) {
  const f = s.sleeve(0, 0);
  if (s.plan.kind === "stack") return { x: 0, y: Math.max(s.free.top, f.y - 12), w: s.plan.W, h: f.h + 12 + f.y - Math.max(s.free.top, f.y - 12) - 12 };
  const last = s.sleeve(3, 0);
  return { x: f.x, y: f.y, w: Math.min(s.plan.W, last.x + last.w) - f.x, h: f.h };
}
/** where each record in sight can be pressed: the front one whole, the others by the edge that shows */
function places(s: Stage, front: number, count: number, watching: boolean) {
  const w = watching && s.plan.kind !== "row" ? 1 : 0;
  const row = rowOf(s);
  const f = s.sleeve(0, w);
  const out = [{ n: front, x: f.x - row.x, y: f.y - row.y, w: f.w, h: f.h }];
  if (s.plan.kind === "stack") {
    if (w && s.plan.rests) {
      const x = s.shell.x + s.shell.w + 4;
      return [{ ...out[0], x: x - row.x, w: s.plan.W - x }];
    }
    if (front > 0) out.push({ n: front - 1, x: 0, y: f.y - row.y, w: f.x - row.x, h: f.h });
    if (front < count - 1) out.push({ n: front + 1, x: f.x + f.w - row.x, y: f.y - row.y, w: row.w - f.x - f.w, h: f.h });
    return out;
  }
  let edge = f.x + f.w;
  for (let d = 1; d < 4 && front + d < count; d++) {
    const b = s.sleeve(d, w);
    if (edge > s.plan.W - 24) break;
    out.push({ n: front + d, x: edge - row.x, y: b.y - row.y, w: b.x + b.w - edge, h: b.h });
    edge = b.x + b.w;
  }
  return out;
}

/** a title on the display: its figures in a face where a 5 can't be taken for a 2 */
function Words({ text }: { text: string }) {
  return (
    <span>
      {text.split(/(\d+)/).map((s, i) =>
        i % 2 ? (
          <b key={i} className="hifi-fig">
            {s}
          </b>
        ) : (
          s
        )
      )}
    </span>
  );
}

/** where the song is: the visitor's, or Elliot's */
function Clock({ mine, his, of, brief }: { mine: boolean; his: boolean; of?: number; brief: boolean }) {
  const [now, setNow] = useState("");
  useEffect(() => {
    if (!mine && !his) return;
    const read = () => {
      const p = mine ? position() : null;
      const known = his && live.get();
      const [a, b] = p ? [p.at, p.of] : known ? [live.at(), (of ?? 0) / 1000] : [null, 0];
      setNow(a == null ? "" : `${fmtMs(a * 1000)}${brief || !b ? "" : ` / ${fmtMs(b * 1000)}`}`);
    };
    read();
    const id = window.setInterval(read, 500);
    return () => window.clearInterval(id);
  }, [mine, his, of, brief]);
  if (!mine && !his) return of ? <Digits text={fmtMs(of)} /> : null;
  return now ? <Digits text={now} /> : null;
}

/** without the 3D room: the sleeves, standing where they stand on the photo */
function PhotoSleeves({ stage, sleeves, front, watching }: { stage: Stage; sleeves: Record[]; front: number; watching: boolean }) {
  if (still()) return null;
  const w = watching && stage.plan.ledge != null ? 1 : 0;
  const around = stage.plan.kind === "stack" ? [3, 2, 1, -1, 0] : [3, 2, 1, 0];
  return (
    <div className="hifi-sleeves" aria-hidden>
      {around
        .filter((d) => sleeves[front + d])
        .map((d) => {
          const b = stage.sleeve(d, w);
          return <PhotoSleeve key={sleeves[front + d].key + (front + d)} sleeve={sleeves[front + d]} reads={d === 0 && !w} style={{ left: 0, top: 0, width: b.w, height: b.h, translate: `${b.x}px ${b.y}px`, zIndex: 9 - Math.abs(d) }} />;
        })}
    </div>
  );
}
function PhotoSleeve({ sleeve, reads, style }: { sleeve: Record; /** the one in front says what it is */ reads: boolean; style: React.CSSProperties }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dead = false;
    void drawSleeve(sleeve, 480).then((c) => !dead && el.current?.replaceChildren(...[c.art, c.words].filter((x) => x !== null)));
    return () => {
      dead = true;
    };
  }, [sleeve]);
  return <div ref={el} className="hifi-sleeve" data-reads={reads || undefined} style={style} />;
}
