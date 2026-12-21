"use client";

import "../menubar-panels.css";

import { useMemo } from "react";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { useTheme } from "@/hooks/useTheme";
import { ChevronRight, FullscreenIcon, GithubIcon, PowerIcon, RestartIcon } from "./glyphs";
import { useFullscreen } from "@/lib/fullscreen";
import { SITE_REPO, replayArrival, restartOS } from "./util";
import { shutdownOS } from "../Intro";
import { PhoneTicket } from "./PhoneTicket";
import { useSiteData } from "../SiteData";
import { DeskMark } from "../DeskMark";

/** the theme's colours, as one strip */
const SWATCHES = [
  "var(--color-ink-600)",
  "var(--color-label-3)",
  "var(--color-label)",
  "var(--color-signal)",
  "var(--color-ion)",
  "var(--color-lilac)",
  "var(--color-ember)",
  "var(--color-flare)",
];

export function AboutPanel() {
  const { t, lang } = useI18n();
  const a = t.shell.about;
  const { blip } = useSound();
  const { meta } = useTheme();
  const { activity, repos } = useSiteData();
  const fs = useFullscreen();

  // last updated: the latest push to this site's repo
  const updated = useMemo(() => {
    if (activity && activity.repo === "elliotmoreau.fr") return Date.parse(activity.createdAt);
    const r = repos.find((x) => x.name === "elliotmoreau.fr");
    return r?.pushedAt ? Date.parse(r.pushedAt) : NaN;
  }, [activity, repos]);

  const rows: [string, React.ReactNode][] = [
    [a.keys.built, a.values.built],
    [a.keys.host, a.values.host],
    [
      a.keys.theme,
      <a
        key="theme"
        className="os-about-link"
        href={`https://github.com/${meta.repo}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        {meta.name}
        {meta.sha ? <span className="os-about-dim"> · {meta.sha}</span> : null}
      </a>,
    ],
    [a.keys.fonts, a.values.fonts],
  ];
  if (Number.isFinite(updated)) {
    rows.push([
      a.keys.updated,
      <a
        key="updated"
        className="os-about-link"
        href={`${SITE_REPO}/commits`}
        target="_blank"
        rel="noopener noreferrer"
      >
        {new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", {
          dateStyle: "long",
          timeZone: "Europe/Paris",
        }).format(updated)}
      </a>,
    ]);
  }

  return (
    <div className="os-about">
      <header className="os-about-head">
        <DeskMark size={72} />
        <div>
          <h2>{a.name}</h2>
          <p>{a.tagline}</p>
          <p className="os-about-made">{a.made}</p>
        </div>
      </header>
      <div className="os-about-links">
        <button type="button" className="studio-replay" onClick={replayArrival}>
          <svg width="12" height="14" viewBox="0 0 12 14" fill="currentColor" aria-hidden>
            <path d="M1 1v12l10-6z" />
          </svg>
          {t.shell.spotlight.arrival}
        </button>
        <a href={SITE_REPO} target="_blank" rel="noopener noreferrer" aria-label={a.sourceLabel}>
          <GithubIcon size={16} /> {a.source}
        </a>
      </div>
      <details className="os-about-card">
        <summary>
          {a.details}
          <ChevronRight size={16} />
        </summary>
        <dl className="os-about-specs">
          {rows.map(([k, v]) => (
            <div key={k} className="os-about-row">
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="os-about-palette" role="img" aria-label={a.palette}>
          {SWATCHES.map((c) => (
            <span key={c} style={{ background: c }} />
          ))}
        </div>
      </details>

      <PhoneTicket />

      <div className="os-about-actions">
        {fs.supported && (
          <button
            type="button"
            className="os-about-fs"
            aria-pressed={fs.active}
            onClick={() => {
              blip("tap");
              fs.toggle();
            }}
          >
            <FullscreenIcon exit={fs.active} />
            <span>{a.fullscreen}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            blip("shutdown");
            shutdownOS();
          }}
        >
          <PowerIcon />
          <span>{t.shell.menu.shutdown}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            blip("tap");
            restartOS();
          }}
        >
          <RestartIcon />
          <span>{a.restart}</span>
        </button>
      </div>
    </div>
  );
}
