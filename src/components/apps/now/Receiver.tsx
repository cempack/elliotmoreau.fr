"use client";
import { Out, Chevron } from "@/components/Out";
import { Fragment, useMemo, useRef, useState, useEffect } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { fmtMs, useTrackProgress } from "./lib";
import { useSound } from "@/lib/sound";
import { icons, localStamp, useChannels, type Sources } from "./signals";
import { RecordDeck } from "./RecordDeck";
import { PixelCover } from "./Cover";
import { ListenButton } from "@/components/os/listen/ListenButton";
import { Courtesy } from "@/components/os/listen/Courtesy";
import { stop } from "@/components/os/listen/player";
import { useExtract, useListening } from "@/components/os/listen/useListening";
import { SkyStage } from "@/components/os/SkyStage";
import "./receiver.css";

/** a song with no artwork gets a sleeve of its own, always the same one */
const sleeve = (s?: { title?: string; body?: string }) => `${s?.title ?? ""} ${s?.body ?? ""}`;

export function Receiver(sources: Sources) {
  const { lang, t } = useI18n(),
    fr = lang === "fr";
  const { blip } = useSound();
  const { names, channels } = useChannels(sources);
  const { track, playing, status } = sources.listen;
  const [channel, setChannel] = useState(channels[0].length ? 0 : channels[1].length ? 1 : 3);
  const [index, setIndex] = useState(0);
  const signals = channels[channel];
  const count = signals.length;
  const at = count ? index % count : 0;
  const current = signals[at];
  const first = channel === 0 && at === 0;
  const live = first && playing;
  const heard = useListening();
  const extract = useExtract(channel === 0 ? current?.url : undefined);
  useEffect(() => stop, []);
  const mine = (s?: { url: string }) => channel === 0 && !!s && heard.state === "playing" && heard.song?.url === s.url;
  const songs = useMemo(() => channels[0].map((s) => ({ title: s.title, artist: s.body, url: s.url, cover: s.cover || s.image })), [channels]);
  const progress = useTrackProgress(track, playing, live);
  const duration = current?.durationMs;
  const progressBar = first && status?.now && !!duration;
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = list.current;
    const active = rail?.querySelectorAll<HTMLElement>("button")[at];
    if (!rail || !active) return;
    if (at === 0) rail.scrollTop = 0;
    else if (active.offsetTop < rail.scrollTop) rail.scrollTop = active.offsetTop;
    else if (active.offsetTop + active.offsetHeight > rail.scrollTop + rail.clientHeight)
      rail.scrollTop = active.offsetTop + active.offsetHeight - rail.clientHeight;
  }, [at, channel]);
  const drag = useRef<{ x: number; y: number; start: number; moved: boolean } | null>(null);
  const step = (delta: number) => {
    if (count > 1) {
      setIndex((at + delta + count) % count);
      blip("select");
    }
  };
  const label = live ? (fr ? "En écoute" : "Now playing") : localStamp(current?.at, fr) || names[channel];
  const open =
    channel === 0
      ? "Spotify"
      : channel === 1
        ? current?.url.startsWith("/")
          ? fr
            ? "Projets"
            : "Projects"
          : "GitHub"
        : channel === 2
          ? fr
            ? "Lire"
            : "Read"
          : at
            ? "Mail"
            : "GitHub";
  const cover = current?.cover || current?.image;
  const dayOf = (s?: { at?: string }) => localStamp(s?.at, fr, "day");
  const empty = fr ? "Aucune mise à jour." : "No updates yet.";
  return (
    <div
      className="radio-bench"
      onKeyDown={(e) => {
        if (!e.altKey && !e.metaKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          e.preventDefault();
          step(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <div className="receiver">
        <div className="rx-display">
          <div className="rx-heading">
            <span>
              <i data-live={live} />
              {label}
            </span>
            {current?.url &&
              (current.url.startsWith("/") ? (
                <Link href={current.url}>{open}</Link>
              ) : (
                <a href={current.url} target="_blank" rel="noopener noreferrer">
                  {open} <Out />
                </a>
              ))}
          </div>
          {/* the balcony: whatever's selected stands on its ledge, over the river */}
          <div className="rx-balcony">
            <SkyStage scene="bay" />
            {channel === 0 ? (
              <div className="rx-stereo" aria-hidden>
                <div className="rx-art">
                  <PixelCover seed={sleeve(current)} n={48} />
                  {cover && (
                    // Spotify already provides the full-size sleeve.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={cover}
                      src={cover}
                      alt=""
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.hidden = true;
                      }}
                    />
                  )}
                </div>
                <RecordDeck live={live || mine(current)} />
              </div>
            ) : (
              <div
                className="rx-illustration"
                style={{ backgroundImage: "url(/desk/" + icons[channel] + "-turn.png)" }}
              />
            )}
          </div>
          <div className="rx-detail">
            <h2 aria-live="polite">{current?.title || names[channel]}</h2>
            <p>{current?.body || empty}</p>
            {current && channel === 0 && (
              <div className="rx-album">
                {current.album && current.album !== current.body && <span>{current.album}</span>}
                {!!duration && (
                  <span>
                    {progressBar && fmtMs(progress ?? 0) + " / "}
                    {fmtMs(duration)}
                  </span>
                )}
              </div>
            )}
            {channel === 0 && !!current && (
              <div className="rx-listen">
                <ListenButton songs={songs} at={at} />
                {!!extract && heard.song?.url === current.url && <Courtesy page={extract.page} />}
              </div>
            )}
            {progressBar && <progress aria-label="Spotify" max={duration} value={progress ?? 0} />}
          </div>
        </div>
        <section className="rx-history">
          <div className="rx-heading">
            <h3>
              {
                [
                  fr ? "Écoutes" : "Listening history",
                  "GitHub",
                  fr ? "Articles" : "Posts",
                  fr ? "Statut" : "Status",
                ][channel]
              }
            </h3>
            <span>{count}</span>
          </div>
          <div className="rx-rail" ref={list} key={channel}>
            {signals.map((item, i) => (
              <Fragment key={i}>
              {!!dayOf(item) && dayOf(item) !== dayOf(signals[i - 1]) && <h4 className="rx-day">{dayOf(item)}</h4>}
              <button
                aria-pressed={i === at}
                onClick={() => {
                  setIndex(i);
                  blip("select");
                }}
              >
                {channel === 0 && (
                  <span className="rx-thumb">
                    <PixelCover seed={sleeve(item)} />
                    {item.image && (
                      // Small Spotify rendition for the rail.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={item.image}
                        src={item.image}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.hidden = true;
                        }}
                      />
                    )}
                  </span>
                )}
                <span className="rx-entry">
                  <strong>{item.title}</strong>
                  <span>{item.body}</span>
                </span>
                <time dateTime={item.at}>
                  {mine(item) || (i === 0 && channel === 0 && playing) ? "♫" : localStamp(item.at, fr, "time")}
                </time>
              </button>
              </Fragment>
            ))}
            {!count && <p>{empty}</p>}
          </div>
        </section>
        <div className="rx-controls">
          {names.map((name, i) => (
            <button
              key={name}
              className={"preset" + (i === channel ? " live" : "")}
              aria-pressed={i === channel}
              onClick={() => {
                setChannel(i);
                setIndex(0);
                blip("toggle");
              }}
            >
              <span
                className="rx-icon"
                aria-hidden
                style={{ backgroundImage: `url(/desk/${icons[i]}.png)` }}
              />
              {name}
            </button>
          ))}

          <div className="rx-tuning">
            <button
              className="dial"
              disabled={count < 2}
              aria-label={fr ? "Tourner le sélecteur" : "Turn the dial"}
              onClick={(e) => {
                if (!e.detail || !drag.current?.moved) step(1);
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY, start: at, moved: false };
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (count < 2 || !d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
                const delta = Math.round((e.clientX - d.x + d.y - e.clientY) / 22);
                if (delta) d.moved = true;
                setIndex((((d.start + delta) % count) + count) % count);
              }}
            >
              <i style={{ transform: "rotate(" + (at * 32 - 40) + "deg)" }} />
            </button>
            <div>
              <button
                disabled={count < 2}
                aria-label={fr ? "Précédent" : "Previous"}
                onClick={() => step(-1)}
              >
                <Chevron back />
              </button>
              {count ? at + 1 : 0}/{count}
              <button disabled={count < 2} aria-label={fr ? "Suivant" : "Next"} onClick={() => step(1)}>
                <Chevron />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
