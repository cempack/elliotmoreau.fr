"use client";

import { useEffect, useMemo, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { useSiteData } from "../os/SiteData";
import { appForPath, APPS } from "../os/apps";
import { useSky } from "../os/sky";
import { useWeather } from "../os/weather";
import { gridFor } from "../os/Wallpaper";
import { pinnedMs, sunScrub, sunSpot } from "../os/wallpaper/sunClock";
import { publishSky } from "../os/wallpaper/publish";
import { sunAt } from "@/lib/sun";
import { toVolumes } from "../apps/writing/cloth";
import type { City, Hit } from "./city";
import { city, status, useCity } from "./stage";
import "./city.css";

/**
 * The 3D city behind everything. It loads after the page is interactive,
 * fades in over the still of the same view, and follows the route: each
 * app is a place the camera travels to.
 *
 * It gives way to the painted wallpaper when there's no WebGL, when the
 * browser would have to draw it in software, or when it turns out to run
 * too slowly here. `?city=on|off` forces either.
 */

const forced = () => {
  const v = new URLSearchParams(window.location.search).get("city");
  try {
    if (v === "on" || v === "off") sessionStorage.setItem("em-city", v);
    return sessionStorage.getItem("em-city");
  } catch {
    return v;
  }
};

function able() {
  const f = forced();
  if (f === "off") return false;
  const cv = document.createElement("canvas");
  const gl = cv.getContext("webgl2", { failIfMajorPerformanceCaveat: f !== "on" });
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return !!gl;
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function CityLayer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const app = appForPath(usePathname()).id;
  const appRef = useRef(app);
  const { repos, posts } = useSiteData();
  const sky = useSky();
  const { mode } = sky;
  const minute = sky.hour == null ? null : Math.round(sky.hour * 60);
  const wx = useWeather();
  const c = useCity();

  // build it once the page has settled
  useEffect(() => {
    let dead = false;
    let made: City | null = null;
    let raf = 0;
    const off: (() => void)[] = [];
    const quit = () => {
      cancelAnimationFrame(raf);
      off.splice(0).forEach((f) => f());
      city.set(null);
      made?.dispose();
      made = null;
      delete document.documentElement.dataset.city;
    };
    const start = async () => {
      const cv = canvas.current;
      if (dead || !cv) return;
      if (!able()) return status.set("off");
      try {
        const { City } = await import("./city");
        if (dead) return;
        const root = document.documentElement;
        let slow = 1;
        const measure = () => {
          const g = gridFor(root.clientWidth, window.innerHeight);
          const cell = g.cell * slow;
          return { W: Math.ceil(root.clientWidth / cell), H: Math.ceil(window.innerHeight / cell), cell };
        };
        const it = (made = new City(cv, appRef.current, calm(), window.innerWidth < window.innerHeight));
        const fit = () => {
          const g = measure();
          it.size(g.W, g.H, g.cell);
          cv.style.width = `${g.W * g.cell}px`;
          cv.style.height = `${g.H * g.cell}px`;
        };
        fit();
        let timer = 0;
        const resized = () => {
          window.clearTimeout(timer);
          timer = window.setTimeout(fit, 120);
        };
        window.addEventListener("resize", resized);
        off.push(() => window.removeEventListener("resize", resized));

        const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
        const lean = (e: PointerEvent) => {
          if (fine.matches && !calm()) it.point((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
        };
        window.addEventListener("pointermove", lean, { passive: true });
        off.push(() => window.removeEventListener("pointermove", lean));

        // sixty frames while the camera moves, thirty while only the river
        // does, none when nobody can see it
        let last = performance.now();
        let shown = 0;
        let late = 0;
        let counted = 0;
        const loop = (now: number) => {
          raf = requestAnimationFrame(loop);
          if (document.hidden || it.hidden) return void (last = now);
          const still = calm();
          if (still ? !it.stale : !it.busy && !it.stale && now - last < 30) return;
          const dt = Math.min(0.1, (now - last) / 1000);
          // too slow for this machine: bigger pixels once, then the painting
          if (!still && ++counted > 30) {
            late += now - last > 58 ? 1 : 0;
            if (counted >= 120) {
              if (late > 60 && forced() !== "on") {
                if (slow > 1) {
                  quit();
                  return status.set("off");
                }
                slow = 1.5;
                fit();
              }
              counted = late = 0;
            }
          }
          last = now;
          if (it.frame(now, dt) && ++shown === (still ? 1 : 2)) {
            status.set("on");
            root.dataset.city = "";
          }
        };
        const lost = (e: Event) => {
          e.preventDefault();
          quit();
          status.set("off");
        };
        cv.addEventListener("webglcontextlost", lost);
        off.push(() => cv.removeEventListener("webglcontextlost", lost));
        city.set(it);
        raf = requestAnimationFrame(loop);
      } catch (e) {
        console.warn("The 3D city could not start:", e);
        quit();
        status.set("off");
      }
    };
    const idle = typeof requestIdleCallback === "function" ? requestIdleCallback(start, { timeout: 900 }) : window.setTimeout(start, 200);
    return () => {
      dead = true;
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle as number);
      else window.clearTimeout(idle as number);
      quit();
    };
  }, []);

  // the light: each minute, on a pinned hour, and every frame while the sun is held
  useEffect(() => {
    if (!c || minute == null) return;
    const base = () => (mode === "auto" ? Date.now() : pinnedMs(mode, new Date()));
    const spot = (ms: number) => {
      if (c.at !== "home") return sunSpot.set(null);
      const s = sunAt(ms);
      const g = gridFor(document.documentElement.clientWidth, window.innerHeight);
      const view = { W: g.W, hz: g.H * 0.6, top: 0, fov: 1, cell: g.cell, at: (e: number, a: number) => c.sun(e, a) };
      const p = c.sun(s.elevation, s.azimuth);
      sunSpot.set({ view, x: p.x * g.cell, y: p.y * g.cell, r: c.sunSize * g.cell, ms });
    };
    const relight = (ms: number) => {
      c.light(ms);
      if (sunScrub.get() == null) publishSky(ms);
      spot(ms);
    };
    relight(sunScrub.get() ?? base());
    let raf = 0;
    const un = sunScrub.subscribe(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => relight(sunScrub.get() ?? base()));
    });
    // the handle waits for the camera to stand still
    const settle = window.setTimeout(() => spot(sunScrub.get() ?? base()), app === "home" ? 1500 : 0);
    return () => {
      un();
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
    };
  }, [c, mode, minute, app]);
  useEffect(() => () => sunSpot.set(null), []);

  useEffect(() => {
    if (!c) return;
    const { kind, weather } = wx;
    const cover = kind === "clear" ? 0.2 : kind === "autan" ? 0.35 : kind === "fog" ? 0.7 : kind === "rain" ? 1 : 0.8;
    c.weather(cover, kind === "rain" ? Math.min(1, 0.45 + (weather?.precip ?? 1) * 0.15) : 0, kind === "fog" ? 1 : kind === "rain" ? 0.45 : 0, (weather?.wind ?? 8) / 60);
  }, [c, wx]);

  useEffect(() => {
    appRef.current = app;
    if (app === "atlas" || app === "home" || app !== "admin") c?.go(app);
  }, [c, app]);

  useEffect(() => c?.repos(repos), [c, repos]);
  const volumes = useMemo(() => toVolumes(posts), [posts]);
  useEffect(() => c?.books(volumes), [c, volumes]);

  // the Dock's icons turn the camera's head
  useEffect(() => {
    if (!c || calm()) return;
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const id = (e.target as Element).closest?.("[data-dock-launch]")?.getAttribute("data-dock-launch");
      c.glance(APPS.find((a) => a.id === id)?.id ?? null);
    };
    document.addEventListener("pointerover", over, { passive: true });
    return () => document.removeEventListener("pointerover", over);
  }, [c]);

  return <canvas ref={canvas} aria-hidden className="city-canvas" />;
}

/**
 * A transparent part of a page that lets the pointer through to the city:
 * hovering names what is under it, a click hands it to the app.
 */
export function CityWindow({ onPick, onHover, label, className = "" }: { onPick: (hit: Hit) => void; onHover?: (hit: Hit | null) => void; label?: (hit: Hit) => string; className?: string }) {
  const c = useCity();
  const tip = useRef<HTMLSpanElement>(null);
  const over = useRef("");
  const down = useRef<[number, number] | null>(null);
  if (!c) return null;
  const show = (hit: Hit | null, e: React.PointerEvent<HTMLDivElement>) => {
    const key = hit ? `${hit.kind}:${hit.name}` : "";
    e.currentTarget.style.cursor = hit ? "var(--cursor-pointer, pointer)" : "";
    const el = tip.current;
    if (el) {
      const text = hit && label ? label(hit) : "";
      el.hidden = !text;
      if (el.textContent !== text) el.textContent = text;
      el.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    }
    if (key === over.current) return;
    over.current = key;
    onHover?.(hit);
  };
  return (
    <div
      className={`city-window ${className}`}
      aria-hidden
      onPointerMove={(e) => e.pointerType === "mouse" && show(c.pick(e.clientX, e.clientY), e)}
      onPointerLeave={(e) => show(null, e)}
      onPointerDown={(e) => (down.current = [e.clientX, e.clientY])}
      onPointerUp={(e) => {
        const d = down.current;
        down.current = null;
        if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 8) return;
        const hit = c.pick(e.clientX, e.clientY);
        if (hit) onPick(hit);
      }}
    >
      <span ref={tip} className="city-tip" hidden />
    </div>
  );
}

/** a link that stays over a thing in the city */
export function CityLink({ what, href, label, children, onHold }: { what: string; href: string; label: string; children?: React.ReactNode; onHold?: (on: boolean) => void }) {
  const c = useCity();
  const ref = useRef<HTMLAnchorElement>(null);
  const router = useRouter();
  const { t } = useI18n();
  void t;
  useEffect(() => (c && ref.current ? c.track(ref.current, what) : undefined), [c, what]);
  if (!c) return null;
  const hold = (on: boolean) => () => onHold?.(on);
  return (
    <a
      ref={ref}
      href={href}
      className="city-link"
      aria-label={label}
      onPointerEnter={hold(true)}
      onPointerLeave={hold(false)}
      onFocus={hold(true)}
      onBlur={hold(false)}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
        e.preventDefault();
        router.push(href, { scroll: false, transitionTypes: ["app-open"] });
      }}
    >
      <span className="city-link-tag">{children ?? label}</span>
    </a>
  );
}
