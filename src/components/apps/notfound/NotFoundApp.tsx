"use client";

import "@/components/room/pill.css";
import "./notfound.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { stripLocale } from "@/i18n/config";
import { useSound } from "@/lib/sound";
import { APPS } from "@/components/os/apps";
import { useSiteData } from "@/components/os/SiteData";
import { hidden } from "@/components/room/stage";
import type { Aloft } from "./aloft";
import { commandFor, middleTruncate, suggest } from "./suggest";

/** the way home, in ms: the page changes once the window's light is everywhere (aloft.ts, FLIGHT) */
const HOME = 1750;

/**
 * 404: lost, high above the clouds at sunset, with Poupie on the flying rug
 * and the house far ahead, one window lit. "Fly home" flies there: a plain
 * link underneath, so it works before any script does. A picture of the
 * scene (room/aloft-wide, -tall) stands there from the first paint, and
 * stays where the real one can't run.
 *
 * Rendered by app/global-not-found.tsx as a page of its own, and by
 * [lang]/not-found.tsx for a notFound() inside an app.
 */
export function NotFoundApp({ standalone = false }: {
  /** its own document: every way out is a page load (the apps have another root layout) */
  standalone?: boolean;
}) {
  const { t, path, lang } = useI18n();
  const s = t.notfound;
  const router = useRouter();
  const { blip } = useSound();
  const { posts, repos } = useSiteData();
  const canvas = useRef<HTMLCanvasElement>(null);
  const air = useRef<Aloft | null>(null);
  const [live, setLive] = useState(false);
  const [off, setOff] = useState(false);
  const leaving = useRef(0);

  const command = commandFor(stripLocale(usePathname() ?? "/"));
  const meant = useMemo(() => suggest(command, { posts, repos }), [command, posts, repos]);
  const home = path("/");
  const guess = meant && {
    name: meant.kind === "app" ? t.shell.apps[meant.app] : meant.name,
    href: path(meant.kind === "app" ? (APPS.find((a) => a.id === meant.app)?.path ?? "/") : meant.href),
  };

  // the room has nothing to do up here
  useEffect(() => {
    hidden.set(true);
    return () => hidden.set(false);
  }, []);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    let dead = false;
    const stop: (() => void)[] = [];
    void (async () => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: sessionStorage.getItem("em-room") !== "on" });
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
      if (!gl || typeof DecompressionStream !== "function" || sessionStorage.getItem("em-room") === "off") return;
      const { Aloft } = await import("./aloft");
      if (dead) return;
      const it = new Aloft(cv);
      stop.push(() => it.dispose());
      await it.load();
      if (dead) return;
      air.current = it;
      stop.push(() => (air.current = null));
      stop.push(fly(it, cv, calm));
      setLive(true);
    })().catch((e) => console.warn("The clouds could not start:", e));
    return () => {
      dead = true;
      stop.reverse().forEach((f) => f());
    };
  }, []);

  // home is fetched before anyone asks for it
  useEffect(() => {
    if (!standalone) return void router.prefetch(home);
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = home;
    link.as = "document";
    document.head.append(link);
    return () => link.remove();
  }, [home, router, standalone]);
  useEffect(() => () => window.clearTimeout(leaving.current), []);

  const goHome = () => (standalone ? window.location.assign(home) : router.push(home, { transitionTypes: ["app-close"] } as never));
  const flyHome = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    // a second tap doesn't wait for the flight
    if (off) return goHome();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!air.current || still) return goHome();
    blip("whirl");
    setOff(true);
    air.current.home();
    leaving.current = window.setTimeout(goHome, HOME);
  };

  return (
    <div className="nf" data-live={live || undefined} data-off={off || undefined}>
      <div className="nf-sky" aria-hidden>
        <canvas ref={canvas} />
      </div>
      <h1>{s.lost}</h1>
      <p className="sr-only">{s.title.replace("{path}", middleTruncate(command === "/" ? "/" : `/${command}`, 60))}</p>
      <div className="nf-keys">
        <a className="pill" data-main href={home} onClick={flyHome}>
          {s.fly}
        </a>
        {guess && (
          <a
            className="pill nf-guess"
            href={guess.href}
            aria-label={`${s.meant} ${guess.name}`}
            onClick={(e) => {
              if (standalone || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              router.push(guess.href, { transitionTypes: ["app-open"] } as never);
            }}
          >
            <span>{guess.name + (lang === "fr" ? "\u202f?" : "?")}</span>
          </a>
        )}
      </div>
    </div>
  );
}

/** draws the scene for as long as it is there, and hands it the pointer; returns how to stop */
function fly(it: Aloft, cv: HTMLCanvasElement, calm: boolean) {
  const most = Math.min(window.devicePixelRatio || 1, Math.min(window.innerWidth, window.innerHeight) < 700 ? 1.6 : 2);
  let sharp = most;
  const fit = () => {
    it.size(cv.clientWidth, cv.clientHeight, sharp);
    if (calm) it.frame(0);
  };
  fit();
  const watch = new ResizeObserver(fit);
  watch.observe(cv);

  const place = (e: PointerEvent) => [(e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2] as const;
  const move = (e: PointerEvent) => {
    const [x, y] = place(e);
    it.ask(x, y);
    cv.style.cursor = it.touches(x, y) ? "pointer" : "";
  };
  const press = (e: PointerEvent) => {
    move(e);
    if (it.touches(...place(e))) it.pet();
  };
  // a finger that lets go lets the rug go too
  const free = (e: PointerEvent) => e.pointerType !== "mouse" && it.ask(0, 0);
  let raf = 0;
  if (!calm) {
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", free);
    window.addEventListener("pointercancel", free);
    cv.addEventListener("pointerdown", press);
    let last = performance.now();
    let slow = 0;
    let seen = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const gap = now - last;
      last = now;
      if (document.hidden) return;
      it.frame(Math.min(0.05, Math.max(0, gap) / 1000));
      // a machine that can't follow gets a softer picture, not a slower one
      if (gap > 400 || sharp <= most * 0.5) return;
      seen++;
      if (gap > 27) slow++;
      if (seen < 40) return;
      if (slow > 24) {
        sharp *= 0.75;
        fit();
      }
      seen = slow = 0;
    };
    raf = requestAnimationFrame(loop);
  }
  return () => {
    cancelAnimationFrame(raf);
    watch.disconnect();
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", free);
    window.removeEventListener("pointercancel", free);
    cv.removeEventListener("pointerdown", press);
  };
}
