"use client";

import "@/components/room/scene.css";
import "@/components/room/sign.css";
import "./slideshow.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chevron, Speaker } from "@/components/Out";
import { listening, stop as stopMusic, toggle as toggleMusic } from "@/components/os/listen/player";
import { useLive, useSiteData } from "@/components/os/SiteData";
import { useRoom, useRoomStatus } from "@/components/room/stage";
import { Picture } from "@/components/ui/Picture";
import { useI18n } from "@/i18n/client";
import type { Found } from "@/lib/github";
import { useSound } from "@/lib/sound";
import { SOCIALS } from "@/lib/socials";
import { actionOf, kindOf, plainOf, siteOf, titleOf } from "./kind";
import { fmt } from "./model";
import { useWhere, visit } from "./place";
import { seat } from "./projector/layout";
import type { Projector } from "./projector/Projector";

/** how far from a slide a finger may land and still mean it, in CSS px */
const REACH = 26;

/**
 * Projects: the room goes dark and the slide projector shows them, one large
 * picture at a time. The slides lie on the light table, one for every project
 * of the site, so a new one is there by itself. Touching the canvas takes you
 * right in front of it. Without 3D it's a list of the pictures.
 */
export function Slideshow() {
  const { repos: listed, sources } = useSiteData();
  // a page made before the pictures were found asks for them itself
  const [found, setFound] = useState<Record<string, Found> | null>(null);
  const lacking = sources.repos === "live" && listed.some((r) => !r.preview);
  useEffect(() => {
    if (!lacking) return;
    let gone = false;
    fetch("/api/repos/pictures", { signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((j: { pictures: Record<string, Found> } | null) => gone || setFound(j?.pictures ?? {}));
    return () => {
      gone = true;
    };
  }, [lacking]);
  const repos = useMemo(() => listed.map((r) => (!r.preview && found?.[r.name] ? { ...r, preview: found[r.name].preview, film: r.film ?? found[r.name].film } : r)), [listed, found]);
  const { featuredRepo } = useLive();
  const { t, lang } = useI18n();
  const w = t.work;
  const { blip } = useSound();
  const where = useWhere();
  const room = useRoom();
  const flat = useRoomStatus() === "off";
  const root = useRef<HTMLElement>(null);
  const machine = useRef<Projector | null>(null);
  const [running, setRunning] = useState(false);
  const [near, setNear] = useState("");
  const [close, setClose] = useState(false);
  /** the film on the canvas has its sound on */
  const [aloud, setAloud] = useState(false);

  const all = useMemo(() => {
    const first = featuredRepo?.toLowerCase();
    return [...repos].sort(
      (a, b) =>
        Number(b.name.toLowerCase() === first) - Number(a.name.toLowerCase() === first) ||
        (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
        (Date.parse(b.pushedAt) || 0) - (Date.parse(a.pushedAt) || 0)
    );
  }, [repos, featuredRepo]);
  const repo = (where.repo ? all.find((r) => r.name.toLowerCase() === where.repo.toLowerCase()) : undefined) ?? all[0];

  const some = all.length > 0;
  useEffect(() => {
    if (!room || !some) return;
    let gone = false;
    room.bare(true);
    const here = room.gather("canvas");
    void import("./projector/Projector").then(({ Projector }) => {
      if (gone) return;
      const it = room.fix("projector", (h) => new Projector(h, room));
      it.show(true);
      it.heard = setAloud;
      machine.current = it;
      setRunning(true);
      here();
    });
    return () => {
      gone = true;
      here();
      machine.current?.show(false);
      machine.current = null;
      room.bare(false);
      setRunning(false);
    };
  }, [room, some]);

  // (given back only when Projects closes: between two places in it the camera walks)
  const given = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!room) return;
    given.current = room.seat("work", (W, H) => seat(W, H, close), 0.7);
  }, [room, close]);
  useEffect(() => () => given.current?.(), [room]);

  // (nothing on the canvas until it's known whether there is a picture)
  const waiting = lacking && !found && !repo?.preview;
  useEffect(() => {
    if (!running) return;
    machine.current?.fill(all.map((r) => ({ name: r.name, src: r.preview ?? null, film: r.film })));
    // (the photo shown while the room loads has the canvas empty: scripts/room/stills.mjs)
    if (repo && !waiting && !sessionStorage.getItem("em-still")) machine.current?.choose(repo.name);
  }, [running, all, repo, waiting]);

  // one thing to listen to at a time: the record waits while a film speaks, and silences it when it goes on
  useEffect(() => {
    if (!aloud) return;
    const { state } = listening.get();
    if (state === "playing") toggleMusic();
    else if (state === "waiting") stopMusic();
    return listening.subscribe(() => listening.get().state === "playing" && machine.current?.hear(false));
  }, [aloud]);

  // the buttons follow the slides, and the canvas, they stand for
  useEffect(() => {
    if (!room || !root.current) return;
    const buttons = Array.from(root.current.querySelectorAll<HTMLElement>("[data-slide]"));
    return room.onFrame(() => {
      for (const el of buttons) {
        const name = el.dataset.slide!;
        const box = name ? machine.current?.box(name) : machine.current?.canvas;
        const b = box && room.rect(box);
        el.style.visibility = b ? "visible" : "hidden";
        if (!b) continue;
        el.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px)`;
        el.style.width = `${b.w.toFixed(1)}px`;
        el.style.height = `${b.h.toFixed(1)}px`;
      }
    });
  }, [room, all]);

  const pick = useCallback(
    (name: string) => {
      if (name === repo?.name) return;
      blip("select");
      visit({ repo: name }, !!where.repo);
      // (without the room, what's said about it stands over the pictures)
      if (flat) window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    },
    [blip, flat, repo, where.repo]
  );
  const along = useCallback(
    (by: number) => {
      const at = all.findIndex((r) => r === repo);
      pick(all[(at + by + all.length) % all.length].name);
    },
    [all, repo, pick]
  );

  // the arrows work wherever the focus is, but for a field or something open on top; Escape first takes you back from the canvas
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.target as Element | null)?.closest?.("input, textarea, select, video, [contenteditable]") || document.querySelector('[role="dialog"], [role="menu"]')) return;
      if (e.key === "Escape" && close) {
        e.stopPropagation();
        setClose(false);
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") along(e.key === "ArrowRight" ? 1 : -1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [along, close]);

  /** the slide under a point of the window, or the one nearest to it */
  const under = (e: React.PointerEvent) => {
    let [best, least] = ["", REACH];
    for (const r of all) {
      const box = machine.current?.box(r.name);
      const b = box && room?.rect(box);
      if (!b) continue;
      const d = Math.hypot(Math.max(b.x - e.clientX, 0, e.clientX - b.x - b.w), Math.max(b.y - e.clientY, 0, e.clientY - b.y - b.h)) + Math.hypot(b.x + b.w / 2 - e.clientX, b.y + b.h / 2 - e.clientY) * 0.01;
      if (d < least) [best, least] = [r.name, d];
    }
    return best;
  };
  const inside = (e: React.PointerEvent, box: Parameters<NonNullable<typeof room>["rect"]>[0] | undefined) => {
    const b = box && room?.rect(box);
    return !!b && e.clientX > b.x && e.clientX < b.x + b.w && e.clientY > b.y && e.clientY < b.y + b.h;
  };
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const wide = () => window.innerWidth / window.innerHeight >= 1.15;

  const action = repo && actionOf(repo, kindOf(repo));
  // (the arrows first: they stay under the pointer whatever the next project's own buttons say)
  const ways = repo && (
    <div>
      <button type="button" data-round onClick={() => along(-1)} aria-label={w.previousProject}>
        <Chevron back />
      </button>
      <button type="button" data-round onClick={() => along(1)} aria-label={w.nextProject}>
        <Chevron />
      </button>
      {action !== "code" && (
        <a href={siteOf(repo)} data-main target="_blank" rel="noopener noreferrer">
          {w.actions[action!]}
          <span className="sr-only"> {fmt(w.openNamed, { title: titleOf(repo) })}</span>
        </a>
      )}
      {repo.url && (
        <a href={repo.url} data-main={action === "code" || undefined} target="_blank" rel="noopener noreferrer">
          {action === "code" ? w.actions.code : w.actions.source}
          <span className="sr-only"> {fmt(w.openNamed, { title: titleOf(repo) })}</span>
        </a>
      )}
      {running && repo.film?.kind === "video" && (
        <button type="button" data-sound aria-pressed={aloud} onClick={() => machine.current?.hear(!aloud)} aria-label={w.sound}>
          <Speaker on={aloud} />
        </button>
      )}
    </div>
  );

  if (!all.length)
    return (
      <section className="scene show" data-flat aria-label={t.shell.apps.work}>
        <div className="sign">
          <h1>{w.offlineTitle}</h1>
          <a href={SOCIALS.github} target="_blank" rel="noopener noreferrer">
            {w.openProfile}
          </a>
        </div>
      </section>
    );

  return (
    <section
      ref={root}
      className="scene show"
      data-flat={flat || undefined}
      data-close={close || undefined}
      aria-label={t.shell.apps.work}
    >
      <h1 className="sr-only">{t.shell.apps.work}</h1>
      <div
        className="scene-ground"
        aria-hidden
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const over = close ? "" : under(e);
          machine.current?.hover(over);
          setNear(over);
          e.currentTarget.toggleAttribute("data-over", !!over || inside(e, machine.current?.canvas) || inside(e, "poupie"));
        }}
        onPointerLeave={() => {
          machine.current?.hover("");
          setNear("");
        }}
        onPointerDown={(e) => {
          swipe.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          const from = swipe.current;
          swipe.current = null;
          if (!from) return;
          const d = e.clientX - from.x;
          if (Math.abs(d) > 40 && Math.abs(d) > Math.abs(e.clientY - from.y)) return along(d < 0 ? 1 : -1);
          const name = close ? "" : under(e);
          if (name) return pick(name);
          if (inside(e, machine.current?.canvas) && wide()) {
            blip("snap");
            return setClose(!close);
          }
          if (close) return setClose(false);
          machine.current?.shadow();
        }}
      />
      {!flat && repo && (
        <button type="button" className="show-canvas" data-slide="" aria-pressed={close} aria-label={w.enlarge} onClick={() => setClose(!close)} />
      )}
      <ul className="show-slides">
        {all.map((r) => (
          <li key={r.name}>
            <button
              type="button"
              data-slide={r.name}
              data-near={(near === r.name && r !== repo) || undefined}
              aria-current={r === repo ? "true" : undefined}
              onClick={() => pick(r.name)}
              onFocus={() => machine.current?.hover(r.name)}
              onBlur={() => machine.current?.hover("")}
            >
              {flat && <Picture src={r.preview ?? null} name={r.name} />}
              <span>{titleOf(r)}</span>
            </button>
          </li>
        ))}
      </ul>
      {repo && (
        <article className="sign" aria-live="polite">
          <header key={repo.name}>
            <h2>{titleOf(repo)}</h2>
            <p>{plainOf(repo, lang)}</p>
          </header>
          {flat && repo.film?.kind === "video" && (
            <video
              key={repo.film.url}
              controls
              playsInline
              preload="none"
              src={repo.film.url}
              poster={repo.preview ? `/_next/image?url=${encodeURIComponent(repo.preview)}&w=1080&q=75` : undefined}
              aria-label={fmt(w.filmOf, { title: titleOf(repo) })}
            />
          )}
          {ways}
        </article>
      )}
    </section>
  );
}
