"use client";

import "../menubar-panels.css";
import { useMemo, useState, useSyncExternalStore } from "react";
import { encode } from "uqr";
import { useI18n } from "@/i18n/client";
import { copyText } from "@/lib/clipboard";
import { useFullscreen } from "@/lib/fullscreen";
import { useSound } from "@/lib/sound";
import { toggleClassic, useClassic } from "@/components/apps/home/deskMode";
import { DeskMark } from "../DeskMark";
import { shutdownOS } from "../Intro";
import { useSiteData } from "../SiteData";
import { useTerminal } from "../Terminal";
import { FullscreenIcon, GithubIcon, PowerIcon, RestartIcon } from "./glyphs";
import { Knob, useMenu } from "./Panel";
import { SITE_REPO, replayArrival, restartOS } from "./util";

const subscribe = (cb: () => void) => {
  window.addEventListener("popstate", cb);
  return () => window.removeEventListener("popstate", cb);
};
const href = () => window.location.href;

/** This page's address, printed to be read by a phone. */
function PhoneCode() {
  const { t } = useI18n();
  const a = t.shell.about;
  const { blip } = useSound();
  const url = useSyncExternalStore(subscribe, href, () => "");
  const [copied, setCopied] = useState(false);
  const code = useMemo(() => {
    if (!url) return null;
    const qr = encode(url, { ecc: "L", border: 0 });
    return { size: qr.size, d: qr.data.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")).join("")).join("") };
  }, [url]);
  if (!code) return null;
  return (
    <div className="leaf-phone">
      <svg width="82" height="82" viewBox={`0 0 ${code.size} ${code.size}`} shapeRendering="crispEdges" aria-hidden>
        <path d={code.d} fill="#2e2130" />
      </svg>
      <div>
        <b>{a.phoneTitle}</b>
        <p>{a.phoneBody}</p>
        <button
          type="button"
          className="k-link"
          onClick={async () => {
            const ok = await copyText(url);
            blip(ok ? "copy" : "error");
            setCopied(ok);
            window.setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? a.copied : a.copyLink}
        </button>
      </div>
    </div>
  );
}

/** The printed tag on the nameplate: what this is, who made it and with what, and the ways to start it over. */
export function Leaflet() {
  const { t, lang } = useI18n();
  const a = t.shell.about;
  const { blip } = useSound();
  const { activity, repos } = useSiteData();
  const fs = useFullscreen();
  const term = useTerminal();
  const menu = useMenu();
  const classic = useClassic();

  // the latest push to this site's repo
  const updated = useMemo(() => {
    if (activity?.repo === "elliotmoreau.fr") return Date.parse(activity.createdAt);
    return Date.parse(repos.find((x) => x.name === "elliotmoreau.fr")?.pushedAt ?? "");
  }, [activity, repos]);

  const rows: [string, string][] = [
    [a.keys.built, a.values.built],
    [a.keys.host, a.values.host],
    [a.keys.fonts, a.values.fonts],
  ];
  if (Number.isFinite(updated))
    rows.push([a.keys.updated, new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { dateStyle: "long", timeZone: "Europe/Paris" }).format(updated)]);

  return (
    <div className="leaf">
      <Knob />
      <div className="leaf-tag k-paper k-tag">
        <header>
          <DeskMark size={72} />
          <div>
            <h2 className="k-pixel">{a.name}</h2>
            <p>{a.tagline}</p>
          </div>
        </header>
        <div className="leaf-keys">
          <button type="button" className="k-key" data-tone="red" onClick={replayArrival}>
            <svg width="11" height="12" viewBox="0 0 11 12" fill="currentColor" aria-hidden shapeRendering="crispEdges">
              <path d="M1 0h2v1h2v1h2v1h2v1h2v4H9v1H7v1H5v1H3v1H1z" />
            </svg>
            {t.shell.spotlight.arrival}
          </button>
          <a className="k-key" href={SITE_REPO} target="_blank" rel="noopener noreferrer" aria-label={a.sourceLabel}>
            <GithubIcon size={17} /> {a.source}
          </a>
          {/* the shelf has no room for it on a phone */}
          <button
            type="button"
            className="k-key leaf-terminal"
            data-tone="dark"
            onClick={() => {
              menu.close();
              term.setOpen(true);
            }}
          >
            &gt;_ {t.shell.apps.terminal}
          </button>
        </div>
        <dl>
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <PhoneCode />
        <p className="leaf-made">{a.made}</p>
        <div className="leaf-power">
          {fs.supported && (
            <button type="button" className="k-key" aria-pressed={fs.active} onClick={() => (blip("tap"), fs.toggle())}>
              <FullscreenIcon exit={fs.active} />
              {a.fullscreen}
            </button>
          )}
          <button type="button" className="k-key" onClick={() => (blip("tap"), restartOS())}>
            <RestartIcon />
            {a.restart}
          </button>
          <button type="button" className="k-key" onClick={() => (blip("shutdown"), shutdownOS())}>
            <PowerIcon />
            {t.shell.menu.shutdown}
          </button>
        </div>
        <button type="button" className="k-link leaf-classic" onClick={toggleClassic}>
          {classic ? t.shell.control.windowDesk : t.shell.control.classicDesktop}
        </button>
      </div>
    </div>
  );
}
