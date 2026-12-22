"use client";

import "./notfound.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { stripLocale } from "@/i18n/config";
import { useSound } from "@/lib/sound";
import { usePalette } from "@/components/ui/palette";
import { APPS } from "@/components/os/apps";
import { useSiteData } from "@/components/os/SiteData";
import { room, useRoomEffect } from "@/components/room/stage";
import type { Clear } from "@/components/room/room";
import type { Sign } from "./sign";
import { commandFor, middleTruncate, suggest } from "./suggest";

/** how long the light gets to come back before the page goes home, in ms */
const LIGHT = 1000;

/**
 * 404: a power cut. The room is dark whatever the hour, the neon that
 * spells the name spells 404, and by the light of it hangs a note with
 * what the address probably meant. The switch beside it brings the light
 * back and leads home: a plain link underneath, so it works before any
 * script does. A photo of the dark room (room/still-404) stands there
 * from the first paint, with the sign already on it.
 *
 * Rendered by app/global-not-found.tsx as a page of its own, and by
 * [lang]/not-found.tsx for a notFound() inside an app.
 */
export function NotFoundApp({ standalone = false }: {
  /** its own document: every way out is a page load (the apps have another root layout) */
  standalone?: boolean;
}) {
  const { t, path } = useI18n();
  const s = t.notfound;
  const router = useRouter();
  const palette = usePalette();
  const { blip } = useSound();
  const { posts, repos } = useSiteData();
  const [lit, setLit] = useState(false);
  const leaving = useRef(0);

  const command = commandFor(stripLocale(usePathname() ?? "/"));
  const meant = useMemo(() => suggest(command, { posts, repos }), [command, posts, repos]);
  const home = path("/");
  const guess = meant && {
    name: meant.kind === "app" ? t.shell.apps[meant.app] : meant.name,
    href: path(meant.kind === "app" ? (APPS.find((a) => a.id === meant.app)?.path ?? "/") : meant.href),
  };

  // the room itself: no power, the camera in front of the sign, and the wrong thing on it
  useRoomEffect(
    (r) => {
      if (lit) return;
      let sign: Sign | null = null;
      let gone = false;
      r.short(true, 0.3);
      const leave = r.seat(r.at, (W, H) => seat(W, H, r.clear));
      import("./sign").then(({ makeSign }) => {
        if (gone) return;
        sign = r.fix("404", makeSign);
        sign.fail((v) => r.short(true, v));
      });
      return () => {
        gone = true;
        sign?.mend();
        r.short(false);
        leave();
      };
    },
    [lit]
  );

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
  const flip = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    // a second tap doesn't wait for the show
    if (lit) return goHome();
    blip("on");
    setLit(true);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    leaving.current = window.setTimeout(goHome, still ? 120 : room.get() ? LIGHT : 420);
  };

  return (
    <div className="nf" data-lit={lit || undefined}>
      <div className="nf-note k-paper">
        <i className="nf-tape" aria-hidden />
        <h1>
          {s.title.split("{path}")[0]}
          <bdi>{middleTruncate(command === "/" ? "/" : `/${command}`, 34)}</bdi>
          {s.title.split("{path}")[1]}
        </h1>
        <p>{guess ? s.meant : s.body}</p>
        <div className="nf-keys">
          {guess && (
            <a
              className="k-key nf-guess"
              data-tone="green"
              href={guess.href}
              onClick={(e) => {
                if (standalone || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                router.push(guess.href, { transitionTypes: ["app-open"] } as never);
              }}
            >
              <span>{guess.name}</span>
            </a>
          )}
          <button type="button" className="k-key" onClick={palette.open}>
            {s.search}
          </button>
        </div>
      </div>
      <a className="nf-switch" href={home} onClick={flip}>
        <span className="nf-plate" aria-hidden>
          <i />
        </span>
        <span className="k-label">
          {s.light}
          <small>{s.home}</small>
        </span>
      </a>
    </div>
  );
}

/**
 * In front of the sign: across a third of a wide window with the desk
 * under it, two thirds of a phone's width, and to the left of the note on
 * a phone held sideways.
 */
function seat(W: number, H: number, [l, t, r, b]: Clear) {
  const fov = 34;
  const a = W / H;
  const high = Math.max(2.35, 1.95 / a);
  const far = high / 2 / Math.tan((fov * Math.PI) / 360);
  const flat = H < 500 && a > 1.2;
  // how far down the window the sign's middle hangs
  const down = flat ? 0.42 : a > 1 ? 0.225 : 0.2;
  // (the picture is slid along to whatever part of the window the place under it leaves clear)
  const y = 2.21 - (0.5 - down + (t + b) / 2 - 0.5) * high;
  const x = 1.95 + (flat ? 0.24 * high * a : 0) + ((l + r) / 2 - 0.5) * high * a;
  return { eye: [x, y, far] as [number, number, number], look: [x, y, 0] as [number, number, number], fov, lean: 0.12, gain: 1 };
}
