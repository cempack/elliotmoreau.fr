"use client";
import { Out, Chevron } from "@/components/Out";
import { useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { loc } from "@/lib/content";
import { useSiteData } from "@/components/os/SiteData";
import { SOCIALS } from "@/lib/socials";
import type { PushHistory } from "@/lib/github";
import { fmtMs, useTrackProgress } from "./lib";
import type { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import type { DayData } from "@/lib/data";
import { useSound } from "@/lib/sound";
import "./receiver.css";

type Signal = { title: string; body: string; url: string; at?: string };
export function Receiver({
  listen,
  day,
  pushes,
}: {
  pushes: PushHistory | null;
  listen: ReturnType<typeof useSpotifyStatus>;
  day: DayData;
}) {
  const { lang, path } = useI18n(),
    fr = lang === "fr";
  const { blip } = useSound();
  const data = useSiteData(),
    { focus, intro, updated } = data.now;
  const { track, playing } = listen;
  const music: Signal[] = day.tracks.map((t) => ({ ...t, body: t.artist }));
  if (track && music[0]?.url !== track.url)
    music.unshift({
      title: track.title,
      body: [track.artist, track.album].filter(Boolean).join("　/　"),
      url: track.url,
      at: track.playedAt,
    });
  const code: Signal[] = day.pushes.map((p) => ({
    title: p.repo,
    body: p.msg || (fr ? "Mise à jour du dépôt" : "Pushed to GitHub"),
    url: path("/work") + "?repo=" + encodeURIComponent(p.repo),
    at: p.at,
  }));
  const latest = data.activity;
  if (!code.length && latest)
    code.push({
      title: latest.repo,
      body: latest.message || latest.type,
      url: latest.repoUrl,
      at: latest.createdAt,
    });
  const days = new Set(code.map((s) => s.at?.slice(0, 10)));
  for (const { repo, n, d, msg } of pushes?.days ?? []) {
    if (days.has(d)) continue;
    const url = data.repos.some((item) => item.name === repo)
      ? path("/work") + "?repo=" + encodeURIComponent(repo)
      : SOCIALS.github + "/" + encodeURIComponent(repo);
    code.push({ title: repo, body: msg || n + " " + (n === 1 ? "push" : "pushes"), at: d, url });
  }
  const writing = data.posts.map((p) => ({
    title: p.title,
    body: p.excerpt,
    url: path("/blog/" + encodeURIComponent(p.slug)),
    at: p.published_at,
  }));
  const status = [
    { title: focus.name, body: loc(focus.title, lang), url: focus.url || SOCIALS.github, at: updated },
    { title: "Toulouse", body: loc(intro, lang), url: path("/contact"), at: updated },
  ];
  const names = fr ? ["Musique", "Code", "Blog", "Statut"] : ["Music", "Code", "Writing", "Status"];
  const [channel, setChannel] = useState(music.length ? 0 : code.length ? 1 : 3);
  const [index, setIndex] = useState(0);
  const signals: Signal[] = [music, code, writing, status][channel];
  const count = signals.length;
  const at = count ? index % count : 0;
  const current = signals[at];
  const progress = useTrackProgress(track, playing, channel === 0 && at === 0);
  const duration = channel === 0 && !at && listen.status?.now && track?.durationMs ? track.durationMs : 0;
  const drag = useRef<{ x: number; y: number; start: number; moved: boolean } | null>(null);
  const step = (delta: number) => {
    if (count > 1) {
      setIndex((at + delta + count) % count);
      blip("select");
    }
  };
  const label =
    channel === 0
      ? playing && !at
        ? fr
          ? "En écoute"
          : "Now playing"
        : fr
          ? "Écoutes"
          : "Listening history"
      : ["", "GitHub", "Ghost", "Elliot Moreau"][channel];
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
          : current?.url.startsWith("/")
            ? "Mail"
            : focus.name;
  return (
    <div
      className="radio-bench"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          step(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <div className="receiver" data-channel={channel}>
        {[0, 1, 2, 3].map((i) => (
          <i
            key={i}
            className="rivet"
            style={{
              left: i % 2 ? "auto" : "2%",
              right: i % 2 ? "2%" : "auto",
              top: i < 2 ? "4%" : "auto",
              bottom: i < 2 ? "auto" : "4%",
            }}
          />
        ))}
        <div className="rx-id">
          <b>emOS / Receiver</b>
          <div className="speaker" />
        </div>
        <div className="display">
          <div className="rx-state">
            <span>
              <i className="green" /> {label}
            </span>
          </div>
          <div className="rx-track" aria-live="polite">
            <div>
              <h2>{current?.title || (fr ? "Aucun signal" : "No signal")}</h2>
              <p>{current?.body || (fr ? "Aucune mise à jour disponible." : "No updates available.")}</p>
            </div>
            {channel === 0 ? (
              <div aria-hidden className="rx-meter" data-live={!!playing && !at}>
                {Array.from({ length: 32 }, (_, i) => (
                  <i
                    key={i}
                    style={{
                      height:
                        Math.round(
                          15 +
                            Math.abs(Math.sin(i * 0.27 + at) * Math.cos(i * 0.13) * 64) +
                            12 * Math.sin(i * 12),
                        ) + "%",
                      animationDelay: -i * 0.18 + "s",
                    }}
                  />
                ))}
              </div>
            ) : (
              count > 1 && (
                <div className="rx-log">
                  {signals
                    .slice(Math.min(at, Math.max(0, count - 3)), Math.min(at, Math.max(0, count - 3)) + 3)
                    .map((s, i) => (
                      <button
                        key={i}
                        aria-pressed={s === current}
                        onClick={() => setIndex(signals.indexOf(s))}
                      >
                        {s.title}
                      </button>
                    ))}
                </div>
              )
            )}
          </div>
          {duration > 0 && (
            <progress className="rx-seek" aria-label="Spotify" max={duration} value={progress ?? 0} />
          )}
          <div className="rx-state">
            <span>
              {duration > 0
                ? fmtMs(progress ?? 0) + " / " + fmtMs(duration)
                : current?.at
                  ? new Intl.DateTimeFormat(fr ? "fr-FR" : "en-GB", {
                      dateStyle: "medium",
                      timeStyle: current.at.includes("T") ? "short" : undefined,
                      timeZone: "Europe/Paris",
                    }).format(new Date(current.at))
                  : ""}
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
        </div>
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
              <small>0{i + 1}</small>
              {name}
            </button>
          ))}
          <div className="vents" />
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
                if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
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
