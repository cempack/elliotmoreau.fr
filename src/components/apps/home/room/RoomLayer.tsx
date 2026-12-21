"use client";

import { Chevron } from "@/components/Out";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { useFinePointer, useReduced } from "@/hooks/env";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { timeAgo } from "@/lib/format";
import { loc } from "@/lib/content";
import { useSound } from "@/lib/sound";
import { useSky } from "@/components/os/sky";
import { useWeather } from "@/components/os/weather";
import { useSiteData } from "@/components/os/SiteData";
import { roomLoop } from "./round/loop";
import { coverPixels, THINGS, type Rect, type Thing } from "./round/scene";
import { menubarPx } from "../desktop/layout";
import { setRoom } from "./store";

const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
const parisHM = () => {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
  return { hour: Number(p.find((x) => x.type === "hour")?.value ?? 0), minute: Number(p.find((x) => x.type === "minute")?.value ?? 0) };
};

type Spot = { id: Thing; k: string; title: string; sub: string; go: () => void };

export function RoomLayer({ from, leaving, onGone }: { from: { x: number; y: number } | null; leaving: boolean; onGone: () => void }) {
  const { t, path, lang } = useI18n();
  const r = t.home.room;
  const router = useRouter();
  const reduced = useReduced();
  const fine = useFinePointer();
  const { blip } = useSound();
  const sky = useSky();
  const wx = useWeather();
  const data = useSiteData();
  const music = useSpotifyStatus(data.spotify);
  const layerRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const sceneRef = useRef<ReturnType<typeof roomLoop> | null>(null);
  const wakeRef = useRef<() => void>(() => {});
  // where each thing landed on screen (css px), once the room is still; null while it turns
  const [spots, setSpots] = useState<Partial<Record<Thing, Rect>> | null>(null);
  const [named, setNamed] = useState<Thing | null>(null);
  // once a first thing is named, its tag says the rest: the hint steps aside
  const [looked, setLooked] = useState(false);
  const [lights,setLights]=useState<boolean|null>(null);
  const lamp=lights??(sky.phase==="night"||sky.phase==="dusk");
  const [clock, setClock] = useState(parisHM);

  // the clock on the wall keeps time
  useEffect(() => {
    const id = window.setInterval(() => setClock(parisHM()), 20_000);
    return () => window.clearInterval(id);
  }, []);

  const been = data.places.filter((p) => p.status === "been" && !p.home);
  const posts = data.posts;
  const track = music.track;
  // the cover, read back so it can be painted in the room's pixels (Spotify's CDN allows it)
  const [cover, setCover] = useState<{ src: string; img: HTMLImageElement } | null>(null);
  const coverSrc = track?.image ?? "";
  useEffect(() => {
    if (!coverSrc) return;
    let live = true;
    const load = (cors: boolean) => {
      const img = new Image();
      if (cors) img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => live && setCover({ src: coverSrc, img });
      // no CORS: laid on as it is
      img.onerror = () => cors && live && load(false);
      img.src = coverSrc;
    };
    load(true);
    return () => {
      live = false;
    };
  }, [coverSrc]);
  const coverImg = cover && cover.src === coverSrc ? cover.img : null;
  const roomState = useMemo(
    () => ({
      phase: sky.phase,
      lamp,
      rain: wx.kind === "rain",
      posts: posts.length,
      places: been.length,
      hour: clock.hour,
      minute: clock.minute,
      playing: music.playing,
    }),
    [lamp, sky.phase, wx.kind, posts.length, been.length, clock.hour, clock.minute, music.playing]
  );

  // the room: a pixel loop that paints when something changes and while it turns
  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const scene = roomLoop(canvas, reduced, setSpots);
    sceneRef.current = scene;
    wakeRef.current = scene.wake;
    // the band between the menu bar and the Dock, where the room sits
    const fit = () => {
      const dock = document.querySelector("[data-os-dock]")?.getBoundingClientRect();
      const h = host.clientHeight;
      const bottom = dock?.height ? Math.min(h, dock.top) : h;
      const hint = layerRef.current?.querySelector<HTMLElement>(".app-home-room-hint");
      scene.resize(host.clientWidth, h, menubarPx(), Math.min(bottom, hint?.offsetTop ?? h));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(host);

    // drag anywhere to turn it (a press that doesn't move is still a click on a thing)
    let drag: { id: number; x: number; y: number; t: number; moved: boolean } | null = null;
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest(".app-home-room-tag, .app-home-room-back")) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 6) return;
        drag.moved = true;
        host.setPointerCapture(e.pointerId);
        scene.grab();
        setNamed(null);
        setSpots(null);
      }
      const now = performance.now();
      scene.turn(dx, dy, now - drag.t);
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.t = now;
      scene.wake();
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.moved) {
        scene.release(performance.now() - drag.t > 80);
        scene.wake();
        // the click that ends a turn opens nothing
        const swallow = (c: MouseEvent) => {
          c.stopPropagation();
          c.preventDefault();
        };
        window.addEventListener("click", swallow, { capture: true, once: true });
        window.setTimeout(() => window.removeEventListener("click", swallow, true), 0);
      }
      drag = null;
    };
    host.addEventListener("pointerdown", down);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerup", up);
    host.addEventListener("pointercancel", up);
    return () => {
      observer.disconnect();
      host.removeEventListener("pointerdown", down);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerup", up);
      host.removeEventListener("pointercancel", up);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [reduced]);

  // what's live in it (the scene is remade when reduced motion flips, so this runs again then)
  const art = useMemo(() => coverPixels(coverImg), [coverImg]);
  useEffect(() => {
    sceneRef.current?.set(roomState, art);
  }, [roomState, art, reduced]);

  // the named thing lights up
  useEffect(() => {
    if (sceneRef.current?.light(named ? THINGS.indexOf(named) : -1)) wakeRef.current();
  }, [named, reduced]);

  // in through the glass: the city grows toward the window as the room grows out of it
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const origin = from ? `${from.x}px ${from.y}px` : "50% 50%";
    const city = [document.querySelector<HTMLElement>(".os-wallpaper"), document.querySelector<HTMLElement>(".app-home-scene")].filter(Boolean) as HTMLElement[];
    const scene = document.querySelector<HTMLElement>(".app-home-scene");
    scene?.setAttribute("inert", "");
    if (!leaving) {
      backRef.current?.focus({ preventScroll: true });
      const anims = reduced ? [] : city.map((el) => {
        el.style.transformOrigin = origin;
        return el.animate([{ transform: "scale(1)" }, { transform: "scale(1.45)", opacity: 0.4 }], {
          duration: 380, easing: "cubic-bezier(0.5, 0, 0.75, 0)",
        });
      });
      layer.style.transformOrigin = origin;
      const enter = reduced
        ? layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 })
        : layer.animate(
            [
              { transform: "scale(0.22)", opacity: 0 },
              { transform: "scale(0.45)", opacity: 1, offset: 0.35 },
              { transform: "scale(1)", opacity: 1 },
            ],
            { duration: 480, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
          );
      // Drop the city's layers while the opaque room is in front of them.
      enter.onfinish = () => city.forEach((el) => el.setAttribute("data-behind-room", ""));
      return () => {
        enter.onfinish = null;
        enter.cancel();
        anims.forEach((a) => a.cancel());
        city.forEach((el) => {
          el.removeAttribute("data-behind-room");
          el.style.transformOrigin = "";
        });
        scene?.removeAttribute("inert");
      };
    }
    // back out: the room shrinks into the window, the city settles back
    const done = () => {
      scene?.removeAttribute("inert");
      city.forEach((el) => (el.style.transformOrigin = ""));
      onGone();
      const door = document.querySelector<HTMLElement>(".app-home-door");
      door?.focus({ preventScroll: true });
    };
    if (reduced) {
      layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "both" }).finished.then(done, done);
      return;
    }
    city.forEach((el) => {
      el.style.transformOrigin = origin;
      el.animate([{ transform: "scale(1.45)", opacity: 0.4 }, { transform: "scale(1)", opacity: 1 }], { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "none" });
    });
    layer.animate(
      [
        { transform: "scale(1)", opacity: 1 },
        { transform: "scale(0.3)", opacity: 0 },
      ],
      { duration: 380, easing: "cubic-bezier(0.5, 0, 0.75, 0)", fill: "both" }
    ).finished.then(done, done);
    // once per direction
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);

  const leave = () => {
    blip("outside");
    setRoom(false);
  };
  const go = (href: string) => {
    router.push(path(href), { transitionTypes: ["app-open"] });
    setRoom(false);
  };

  // the Dock's Desktop icon goes back out too (it is the Desktop already, so on its own it does nothing)
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest?.('[data-dock-launch="home"]')) return;
      e.preventDefault();
      leave();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  });

  // Esc goes back out; the arrows turn the room
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        setNamed(null);
        sceneRef.current?.nudge(e.key === "ArrowLeft" ? -0.12 : 0.12);
        wakeRef.current();
        return;
      }
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (named && !fine) setNamed(null);
      else leave();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const list: Spot[] = [
    {
      id: "computer",
      k: r.projects,
      title: data.activity?.message ?? t.home.room.projects,
      sub: data.activity ? fill(r.pushed, { repo: data.activity.repo, ago: timeAgo(data.activity.createdAt, lang) }) : "",
      go: () => go("/work"),
    },
    {
      id: "turntable",
      k: r.now,
      title: track?.title ?? r.silent,
      sub: track ? fill(music.playing ? r.playing : r.played, { artist: track.artist }) : "",
      go: () => go("/now"),
    },
    {
      id: "shelf",
      k: r.writing,
      title: posts[0]?.title ?? r.writing,
      sub: posts.length === 1 ? r.postOne : fill(r.posts, { n: posts.length }),
      go: () => go("/blog"),
    },
    {
      id: "board",
      k: r.atlas,
      title: been[0] ? loc(been[0].name, lang) : r.atlas,
      sub: been.length === 1 ? r.placeOne : fill(r.places, { n: been.length }),
      go: () => go("/atlas"),
    },
    { id: "tray", k: r.mail, title: r.write, sub: "", go: () => go("/contact") },
  ];
  // the window first: the desk's things stand in front of it (and stack above it)
  list.unshift({ id: "window", k: r.window, title: r.outside, sub: "", go: leave });

  return (
    <div
      ref={layerRef}
      className="app-home-room"
      role="dialog"
      aria-modal="true"
      aria-label={r.label}
      data-leaving={leaving || undefined}
      onPointerDown={(e) => {
        // (portalled, but still inside the Desktop's React tree: its marquee mustn't start under the room)
        e.stopPropagation();
        if (!(e.target as Element).closest(".app-home-room-thing, .app-home-room-tag")) setNamed(null);
      }}
    >
      {/* first in the tab order: the way out, then each thing in the room */}
      <button ref={backRef} type="button" className="app-home-room-back" aria-label={r.backLabel} onClick={leave}>
        <Chevron back /> {r.back}
      </button>
      <button className="app-home-room-switch" type="button" aria-pressed={lamp}
        onClick={()=>{setLights(!lamp);blip("toggle")}}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M7 14V12L4 9V5L7 2H13L16 5V9L13 12V14ZM7 16H13M9 18H11"/>
        </svg>{lang==="fr"?"Lumières":"Lights"}
      </button>
      <div ref={hostRef} className="app-home-room-stage">
        <canvas ref={canvasRef} className="app-home-room-canvas" aria-hidden />
        {spots &&
          list.map((s) => {
            const q = spots[s.id];
            if (!q) return null;
            const shown = named === s.id;
            const cx = q.x + q.w / 2;
            const vw = typeof window === "undefined" ? 1440 : window.innerWidth;
            return (
              <div key={s.id} className="app-home-room-spot" style={{ left: q.x, top: q.y, width: q.w, height: q.h }}>
                <button
                  type="button"
                  className="app-home-room-thing"
                  aria-label={[s.k, s.title, s.sub].filter(Boolean).join(". ")}
                  data-named={shown || undefined}
                  onPointerEnter={(e) => e.pointerType === "mouse" && e.buttons === 0 && setNamed(s.id)}
                  onPointerLeave={(e) => e.pointerType === "mouse" && setNamed((n) => (n === s.id ? null : n))}
                  onFocus={(e) => {
                    // a tap focuses the button too (Chrome): only keys name a thing on focus there,
                    // or the first tap would already count as the second
                    if (fine || e.currentTarget.matches(":focus-visible")) setNamed(s.id);
                  }}
                  onBlur={() => setNamed((n) => (n === s.id ? null : n))}
                  onClick={(e) => {
                    // touch: the first tap names it, the second goes in
                    const touch = (e.nativeEvent as PointerEvent).pointerType === "touch" || !fine;
                    if (touch && named !== s.id) {
                      setNamed(s.id);
                      setLooked(true);
                      blip("thing", { variant: s.id });
                      return;
                    }
                    if (s.id !== "window") blip("thing", { variant: s.id });
                    s.go();
                  }}
                />
                {shown && (
                  <div
                    className="app-home-room-tag"
                    data-side={q.y + q.h / 2 > (typeof window === "undefined" ? 900 : window.innerHeight) * 0.55 ? "up" : "down"}
                    data-align={cx < 160 ? "start" : cx > vw - 160 ? "end" : undefined}
                    onClick={() => {
                      if (s.id !== "window") blip("thing", { variant: s.id });
                      s.go();
                    }}
                  >
                    <span className="app-home-room-tag-k">{s.k}</span>
                    <span className="app-home-room-tag-t">{s.title}</span>
                    {s.sub && <span className="app-home-room-tag-s">{s.sub}</span>}
                    {!fine && (
                      <span className="app-home-room-tag-open">
                        {s.id === "window" ? r.back : r.open}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
      </div>

      <p className="app-home-room-hint" data-quiet={(looked && !fine) || undefined}>
        {fine ? r.hint : r.hintTouch}
      </p>
    </div>
  );
}
