"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { appForPath, type AppId } from "../os/apps";
import { useSky } from "../os/sky";
import { pinnedMs, sunScrub } from "../os/wallpaper/sunClock";
import { publishSky } from "../os/wallpaper/publish";
import type { Clear, Place, Room } from "./room";
import { loaded, room, share, status, useRoom } from "./stage";
import { Prints } from "./Prints";
import { Idle } from "./Idle";
import "./room.css";

/**
 * Elliot's room, behind everything. A photo of it is there from the first
 * paint; the real one loads once the page is interactive, takes the
 * photo's place without a jump, and follows the route: each app is an
 * object in the room, and the camera walks over to it.
 *
 * With no WebGL, or on a machine that would have to draw it in software or
 * can't keep up, the photo stays. `?room=on|off` forces either.
 */

const forced = () => {
  const v = new URLSearchParams(window.location.search).get("room");
  try {
    if (v === "on" || v === "off") sessionStorage.setItem("em-room", v);
    return sessionStorage.getItem("em-room");
  } catch {
    return v;
  }
};

function able() {
  const f = forced();
  if (f === "off") return false;
  // seven megabytes is a lot to ask of someone who is counting them
  if (f !== "on" && (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return false;
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: f !== "on" });
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return !!gl && typeof DecompressionStream === "function";
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const PLACE: Record<AppId, Place> = { home: "home", work: "work", writing: "blog", atlas: "atlas", now: "now", contact: "contact", admin: "work" };
/** what each app leaves free for its object (theme.css puts the app in the rest) */
function clearFor(place: Place): Clear {
  const wide = window.innerWidth >= 1024 && window.innerHeight >= 560;
  if (place === "work" && wide) return [0, 0, 1, 1];
  // Mail's sheet is where the machine says it is
  if (place === "contact") return [0, 0, 1, 1];
  // the hi-fi stands in front, to the right of the turntable
  if (place === "now" && wide) return [0, 0, 1, 1];
  if (place === "now") return [0, 0.05, 1, 0.42];
  if (place === "blog" && wide) return [0, 0, 0.96, 1];
  if (place === "blog") return [0, 0.06, 1, 0.4];
  // the Dock covers the foot of the picture
  if (place === "home") return [0, 0, 1, wide ? 0.9 : 0.94];
  if (!wide) return window.innerHeight >= 560 ? [0, 0.05, 1, 0.27] : [0, 0, 1, 1];
  const app = (share.get() ?? Math.min(0.58, 1000 / window.innerWidth)) + 0.03;
  return place === "atlas" ? [app, 0, 1, 0.94] : [0, 0, 1 - app, 0.94];
}
/** sharpness, best first; a machine that can't keep up steps down */
const RATIOS = [2, 1.5, 1.1, 0.8];
/** the folder of this build's files (next.config.ts) */
const BASE = process.env.ROOM_FILES ?? "/room/";

export function RoomLayer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const place = PLACE[appForPath(usePathname()).id];
  const placeRef = useRef(place);
  const { mode, hour } = useSky();
  const minute = hour == null ? null : Math.round(hour * 60);
  const r = useRoom();

  useEffect(() => {
    let dead = false;
    let made: Room | null = null;
    let raf = 0;
    const off: (() => void)[] = [];
    const quit = () => {
      cancelAnimationFrame(raf);
      off.splice(0).forEach((f) => f());
      room.set(null);
      made?.dispose();
      made = null;
      delete document.documentElement.dataset.room;
    };
    const fail = () => {
      quit();
      status.set("off");
    };
    const start = async () => {
      const cv = canvas.current;
      if (dead || !cv) return;
      if (!able()) return status.set("off");
      try {
        const small = Math.min(window.innerWidth, window.innerHeight) < 700 || (navigator.hardwareConcurrency ?? 8) < 4;
        const [{ Room }, { loadRoom }, { loadLayer }] = await Promise.all([import("./room"), import("./load"), import("./surface")]);
        const file = await loadRoom(`${BASE}room.bin`, (p) => loaded.set(p * 0.7));
        let n = 0;
        const layers = await Promise.all(
          file.groups.map(async (g) => {
            const t = await loadLayer(`${BASE}l-${g}${small ? "-s" : ""}.webp`);
            loaded.set(0.7 + (0.3 * ++n) / file.groups.length);
            return t;
          })
        );
        if (dead) return;
        const it = (made = new Room(cv, file, layers, { base: BASE, small, calm: calm() }));
        it.go(placeRef.current, true);

        const best = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
        let step = Math.max(0, RATIOS.findIndex((v) => v <= best));
        const fit = () => {
          it.clear = clearFor(placeRef.current);
          it.size(cv.clientWidth, cv.clientHeight, Math.min(best, RATIOS[step]));
        };
        fit();
        let timer = 0;
        const resized = () => {
          window.clearTimeout(timer);
          timer = window.setTimeout(fit, 120);
        };
        // (the window's own size, and a scrollbar coming or going)
        const watch = new ResizeObserver(resized);
        watch.observe(cv);
        off.push(() => watch.disconnect());

        const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
        const lean = (e: PointerEvent) => {
          if (fine.matches) it.point((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
        };
        window.addEventListener("pointermove", lean, { passive: true });
        off.push(() => window.removeEventListener("pointermove", lean));

        let last = performance.now();
        let shown = 0;
        let late = 0;
        let counted = 0;
        const loop = (now: number) => {
          raf = requestAnimationFrame(loop);
          if (document.hidden) return void (last = now);
          if (calm() && !it.stale) return;
          const gap = now - last;
          // it can't keep up: softer pictures first, the photo last
          if (!calm() && ++counted > 40) {
            if (gap > 26) late++;
            if (counted >= 130) {
              if (late > 45 && forced() !== "on") {
                if (++step >= RATIOS.length || (gap > 90 && step > 2)) return fail();
                fit();
              }
              counted = late = 0;
            }
          }
          last = now;
          if (it.frame(now, Math.min(0.1, gap / 1000)) && ++shown === (calm() ? 1 : 3)) {
            status.set("on");
            document.documentElement.dataset.room = "";
          }
          it.after?.();
        };
        const lost = (e: Event) => {
          e.preventDefault();
          fail();
        };
        cv.addEventListener("webglcontextlost", lost);
        off.push(() => cv.removeEventListener("webglcontextlost", lost));
        room.set(it);
        raf = requestAnimationFrame(loop);
      } catch (e) {
        console.warn("The room could not start:", e);
        fail();
      }
    };
    const idle = typeof requestIdleCallback === "function" ? requestIdleCallback(start, { timeout: 700 }) : window.setTimeout(start, 150);
    return () => {
      dead = true;
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle as number);
      else window.clearTimeout(idle as number);
      quit();
    };
  }, []);

  // the hour's colours, for the interface
  useEffect(() => {
    if (minute != null) publishSky(mode === "auto" ? Date.now() : pinnedMs(mode, new Date()));
  }, [mode, minute]);

  // the light: each minute, on a pinned hour, and every frame while someone turns the day
  useEffect(() => {
    if (!r) return;
    const base = () => (mode === "auto" ? Date.now() : pinnedMs(mode, new Date()));
    r.light(sunScrub.get() ?? base());
    let raf = 0;
    let painter: import("./outside").Outside | null = null;
    let dead = false;
    const paint = () => {
      painter?.paint(sunScrub.get() ?? base());
      if (painter) r.outside(painter.texture);
    };
    import("./outside").then(({ Outside }) => {
      if (dead) return;
      painter = r.view ?? new Outside();
      r.setPainter(painter);
      paint();
    });
    const un = sunScrub.subscribe(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        r.light(sunScrub.get() ?? base());
        paint();
      });
    });
    return () => {
      dead = true;
      un();
      cancelAnimationFrame(raf);
    };
  }, [r, mode, minute]);

  useEffect(() => {
    placeRef.current = place;
    if (!r) return;
    r.free(clearFor(place));
    r.go(place);
    return share.subscribe(() => r.free(clearFor(place)));
  }, [r, place]);

  return (
    <div className="room-layer" data-place={place} aria-hidden>
      <div className="room-photo" />
      <Prints />
      <Idle />
      <canvas ref={canvas} className="room-canvas" />
    </div>
  );
}
