"use client";

import { breathe, turn } from "./breathe";
import { wear } from "./tint";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { appForPath, type AppId } from "../os/apps";
import { useSky } from "../os/sky";
import { pinnedMs, sunScrub } from "../os/wallpaper/sunClock";
import { publishSky } from "../os/wallpaper/publish";
import type { Clear, Place, Room } from "./room";
import { hidden, hold, holding, loaded, room, share, status, useRoom } from "./stage";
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
  return typeof WebGL2RenderingContext === "function" && typeof DecompressionStream === "function";
}

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const PLACE: Record<AppId, Place> = { home: "home", work: "work", writing: "blog", atlas: "atlas", now: "now", contact: "contact", terminal: "home", admin: "work" };
/** what each app leaves free for its object (theme.css puts the app in the rest) */
function clearFor(place: Place): Clear {
  const wide = window.innerWidth >= 1024 && window.innerHeight >= 560;
  // the rug has the whole window (room/rug.ts)
  if (place === "now" || place === "atlas") {
    // on a short phone it moves up, clear of the words
    const { innerWidth: w, innerHeight: h } = window;
    return [0, 0, 1, w / h < 1.15 ? 1 - Math.max(0, 0.9 * (800 - h)) / h : 1];
  }
  // Mail's sheet and the projector's canvas are where their machines say they are
  if (place === "contact" || place === "work") return [0, 0, 1, 1];
  if (place === "blog" && wide) return [0, 0, 0.96, 1];
  if (place === "blog") return [0, 0.06, 1, 0.4];
  // the Dock covers the foot of the picture
  if (place === "home") return [0, 0, 1, wide ? 0.9 : 0.94];
  return share.get() ?? [0, 0, 1, 1];
}
/** sharpness, as a part of the best: a machine that can't keep up steps down */
const SOFTER = [1, 0.8, 0.64, 0.5];
/** more points than this while things move and even a good laptop's fan starts */
const MOST = 3.4e6;
/** once they stand still it can take its time: up to all the points of a 4K screen */
const FINEST = 8.3e6;
/** how the way there divides: the room, its layers of light, then the pictures and getting it all ready to be drawn */
const [BIN, LIGHT] = [0.55, 0.1];
/** no longer than this for the last things the room wears, in ms */
const LAST = 12000;
/** the folder of this build's files (next.config.ts) */
const BASE = process.env.ROOM_FILES ?? "/room/";

/**
 * Watches how fast pictures follow each other while the room is being drawn,
 * and says how sharp they should be. A phone saving its battery draws 30 a
 * second whatever we do: if softer pictures don't come any faster, the sharp
 * ones are back, until things get clearly slower than that.
 */
function keepUp() {
  let gaps: number[] = [];
  let spent = 0;
  let before = 0;
  /** how many times in a row it was hopeless: a photo is for good, so not on a bad moment */
  let hopeless = 0;
  /** as fast as it goes, as far as we know */
  let floor = 22;
  return (drawing: boolean, gap: number, step: number): number | "photo" => {
    if (!drawing || gap > 700) return step;
    gaps.push(gap);
    spent += gap;
    // a second or so of drawing, however few pictures that was
    if (spent < 1100 || gaps.length < 6) return step;
    // the middle one: a single hiccup says nothing
    const mid = gaps.sort((a, b) => a - b)[gaps.length >> 1];
    gaps = [];
    spent = 0;
    if (before) {
      const helped = mid < before * 0.88;
      if (!helped) {
        floor = Math.max(floor, before * 1.3);
        before = 0;
        return step - 1;
      }
      before = 0;
    }
    if (step < SOFTER.length - 1 || mid <= 220) hopeless = 0;
    else if (++hopeless > 5) return "photo";
    if (mid <= floor) return step;
    if (step >= SOFTER.length - 1) {
      floor = mid * 1.3;
      return step;
    }
    before = mid;
    return step + 1;
  };
}

export function RoomLayer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const place = PLACE[appForPath(usePathname()).id];
  const placeRef = useRef(place);
  const { mode, hour } = useSky();
  const modeRef = useRef(mode);
  const minute = hour == null ? null : Math.round(hour * 60);
  const r = useRoom();
  /** how many times the room was taken away and had to be made again */
  const [life, setLife] = useState(0);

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
      wear(null);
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
        const small = life > 0 || Math.min(window.innerWidth, window.innerHeight) < 700 || (navigator.hardwareConcurrency ?? 8) < 4;
        const [{ Room, pencil }, { loadRoom }, { loadLayer, loadTiny, ahead, refine }] = await Promise.all([import("./room"), import("./load"), import("./surface")]);
        // Poupie as she is at this hour comes with the room
        const [now, then] = document.documentElement.dataset.sky === "night" ? ["nap", "dog"] : ["dog", "nap"];
        const [file, poupie] = await Promise.all([loadRoom(`${BASE}room.bin`, (p) => loaded.set(p * BIN)), loadRoom(`${BASE}${now}.bin`), loadTiny(`${BASE}tiny.bin`)]);
        file.parts.push(...poupie.parts);
        let n = 0;
        const layers = await Promise.all(
          file.groups.map(async (g) => {
            const t = await loadLayer(`${BASE}l-${g}-s.webp`);
            loaded.set(BIN + (LIGHT * ++n) / file.groups.length);
            return t;
          })
        );
        if (dead) return;
        // (a machine that would have to draw it in software has none: the photo stays)
        const gl = pencil(cv, forced() !== "on");
        await breathe();
        if (dead) return gl.dispose();
        const it = (made = new Room(gl, file, layers, { base: BASE, small, calm: calm() }));
        it.go(placeRef.current, true);
        // the globe's map (world/print.ts) comes with the rest, not after it
        ahead(`${BASE}t-world.webp`);

        let step = Math.min(life, SOFTER.length - 1);
        const fit = () => {
          it.clear = clearFor(placeRef.current);
          const [w, h] = [cv.clientWidth, cv.clientHeight];
          const own = window.devicePixelRatio || 1;
          const fine = Math.min(own, small ? 2.5 : own, Math.sqrt(FINEST / Math.max(1, w * h)));
          const best = Math.min(own, small ? 1.8 : 2, Math.sqrt(MOST / Math.max(1, w * h)));
          it.size(w, h, fine, Math.min(1, Math.max(Math.min(best, 0.75), best * SOFTER[step]) / fine));
        };
        fit();
        const time = () => (modeRef.current === "auto" ? Date.now() : pinnedMs(modeRef.current, new Date()));
        it.light(time());
        await it.ready((p) => loaded.set(BIN + LIGHT + p * (1 - BIN - LIGHT)), () => dead);
        if (dead) return;
        // How long does one picture take here? Asked behind the photo, so the first
        // walk through the room already has the sharpness this machine can do.
        if (forced() !== "on") {
          const ms = await it.trial(time(), () => dead);
          if (dead) return;
          while (step < SOFTER.length - 1 && ms * SOFTER[step] ** 2 > 20) step++;
          it.slow(ms * Math.max(1, (window.devicePixelRatio || 1) / 1.8) ** 2);
          if (step) fit();
        }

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
        // the eye leans towards the pointer; towards a finger for as long as it is down
        const lean = (e: PointerEvent) => {
          if (e.pointerType === "mouse" ? fine.matches : e.isPrimary) it.point((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
        };
        const back = (e: PointerEvent) => void (e.pointerType !== "mouse" && e.isPrimary && it.point(0, 0));
        const ears = { pointermove: lean, pointerdown: lean, pointerup: back, pointercancel: back };
        for (const [k, f] of Object.entries(ears)) window.addEventListener(k, f as EventListener, { passive: true });
        off.push(() => Object.entries(ears).forEach(([k, f]) => window.removeEventListener(k, f as EventListener)));

        let last = performance.now();
        let shown = 0;
        const since = last;
        /** what was hung in it since is ready to be drawn too: 0 not yet, 1 on its way, 2 yes */
        let dressed = 0;
        // the room takes the photo's place once it wears everything, and has been drawn like that
        const settled = (now: number) => {
          if (status.get() === "on" || now - since < 250 || (holding() && now - since < LAST)) return;
          if (!dressed) {
            dressed = 1;
            void it.prepare().finally(() => (dressed = 2));
          }
          if (dressed < 2) return;
          if (!shown++) return void (it.stale = true);
          if (shown < (calm() ? 2 : 4)) return;
          status.set("on");
          it.unseen = false;
          document.documentElement.dataset.room = "";
          // the rest at leisure: the full-size pictures, and Poupie's other self
          window.setTimeout(() => {
            void refine(it.gl, () => dead, () => void (it.stale = true), () => it.quiet(), small);
            // (big screens see the light's own grain; phones have what they need)
            if (!small)
              Promise.all(file.groups.map((g) => loadLayer(`${BASE}l-${g}.webp`))).then(
                (sharp) => (dead ? undefined : it.sharpen(sharp, () => dead)),
                () => {}
              );
            loadRoom(`${BASE}${then}.bin`)
              .then((more) => it.quiet().then(() => dead || it.add(more)))
              .catch(() => {});
          }, 1200);
        };
        const pace = keepUp();
        let sharp = step;
        let drawn = 0;
        const loop = (now: number) => {
          raf = requestAnimationFrame(loop);
          if (document.hidden) return void (last = now);
          settled(now);
          // (nobody sees it yet, and not everything is in it)
          if (status.get() === "wait" && dressed < 2) return void (last = now);
          // ready and still covered by the opening: leave the machine to it
          if ((status.get() === "on" && document.documentElement.dataset.introUp) || hidden.get()) return void (last = now);
          if (calm() && !it.stale) return;
          // (a picture's own time can be a little before the moment the room was ready)
          const gap = Math.max(0, now - last);
          last = now;
          const drew = it.frame(now, Math.min(0.05, gap / 1000));
          it.tell();
          if (calm() || forced() === "on" || it.resting) return;
          if (drew) drawn = now;
          // (only half of them are drawn when nothing travels: the ones between count too)
          const to = pace(status.get() === "on" && now - drawn < 60, gap, step);
          if (to === "photo") return fail();
          step = to;
          // (another sharpness is seen, and takes a moment: not on the way somewhere)
          if (step !== sharp && !it.busy) {
            sharp = step;
            fit();
          }
        };
        const lost = (e: Event) => {
          e.preventDefault();
          // A phone short of memory takes it back at any time: a new one is made,
          // lighter, on a canvas of its own. The photo stands in, for good if that goes on.
          if (life >= 2) return fail();
          quit();
          dead = true;
          loaded.set(0);
          status.set("wait");
          window.setTimeout(() => setLife(life + 1), 1200);
        };
        cv.addEventListener("webglcontextlost", lost);
        off.push(() => cv.removeEventListener("webglcontextlost", lost));
        it.onFloor = wear;
        // (for scripts/room/opening/map.mjs, which measures it)
        if (sessionStorage.getItem("em-still")) Object.assign(window, { emRoom: it });
        room.set(it);
        raf = requestAnimationFrame(loop);
      } catch (e) {
        console.warn("The room could not start:", e);
        fail();
      }
    };
    const begin = () => {
      if (!hidden.get()) return void start();
      const un = hidden.subscribe(() => {
        if (hidden.get()) return;
        un();
        void start();
      });
      off.push(un);
    };
    const idle = typeof requestIdleCallback === "function" ? requestIdleCallback(begin, { timeout: 700 }) : window.setTimeout(begin, 150);
    return () => {
      dead = true;
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(idle as number);
      else window.clearTimeout(idle as number);
      quit();
    };
  }, [life]);

  // the hour's colours, for the interface
  useEffect(() => {
    modeRef.current = mode;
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
    void hold(
      import("./outside").then(async ({ Outside }) => {
        const view = r.view ?? (await Outside.make());
        await turn(view);
        if (dead) return;
        painter = view;
        r.setPainter(painter);
        paint();
      })
    );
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
      <canvas key={life} ref={canvas} className="room-canvas" />
    </div>
  );
}
