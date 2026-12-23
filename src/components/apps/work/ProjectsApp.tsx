"use client";

import "./pc.css";
import "./screen.css";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppWindow } from "@/components/os/AppWindow";
import { useLive, useSiteData } from "@/components/os/SiteData";
import { useContextMenu, useCopy, type MenuItem } from "@/components/os/context/ContextMenu";
import { useRoom, useRoomStatus } from "@/components/room/stage";
import { useMedia, useReduced } from "@/hooks/env";
import { useI18n } from "@/i18n/client";
import type { RepoInfo } from "@/lib/github";
import { useSound } from "@/lib/sound";
import { SOCIALS } from "@/lib/socials";
import { CodeCity } from "./CodeCity";
import { Disks } from "./Disks";
import { CAUGHT, Flight, type Rect } from "./Flight";
import { facing, HELD, watching } from "./frame";
import { Icon } from "./icons";
import { actionOf, kindOf, plainOf, siteOf, titleOf } from "./kind";
import { fmt } from "./model";
import { useWhere, visit, type Program } from "./place";
import { Project } from "./Project";
import type { Rack } from "./rack";
import { preload } from "./repository";
import { colour } from "./skyline";
import { useKeyboardRoom } from "./useKeyboardRoom";

const TerminalScreen = dynamic(() => import("@/components/os/terminal/View").then((m) => m.TerminalScreen), { ssr: false });

/** the screen goes through a disk before it shows what's on it (ms) */
const READS = 440;
const PROGRAMS: Program[] = ["disks", "city", "terminal"];

/**
 * Projects lives in the old computer. On a wide window its page lies on the
 * glass of the one in the room, with a real rack of disks beside it; anywhere
 * else the page brings an upright computer of its own (pc.css). A project is
 * a disk: choosing one sends it into the drive, and the screen starts it.
 */
export function ProjectsApp() {
  const { repos } = useSiteData();
  const { featuredRepo } = useLive();
  const { t, lang, path } = useI18n();
  const w = t.work;
  const { blip } = useSound();
  const router = useRouter();
  const where = useWhere();
  const room = useRoom();
  const reduced = useReduced();
  const roomy = useMedia("(min-width: 1024px) and (min-height: 560px)");
  // no 3D here: the upright computer, on wide windows too
  const upright = useRoomStatus() === "off";
  const racked = useMedia("(min-width: 1280px) and (min-aspect-ratio: 3/2)") && !upright;
  const root = useRef<HTMLDivElement>(null);
  const rack = useRef<Rack | null>(null);
  const [spots, setSpots] = useState<{ x: number; y: number; w: number; h: number }[]>([]);
  /** the disk on its way to the drive, and the one on its way back to the box */
  const [ride, setRide] = useState<{ repo: RepoInfo; real: boolean; from: Rect | null; caught: boolean } | null>(null);
  const [out, setOut] = useState<{ repo: RepoInfo; from: Rect | null } | null>(null);
  const [language, setLanguage] = useState("");
  /** the building pointed at in the city; its disk stands up in the rack, and the other way round */
  const [focus, setFocus] = useState("");
  useKeyboardRoom(root);

  const all = useMemo(() => {
    const first = featuredRepo?.toLowerCase();
    return [...repos].sort(
      (a, b) =>
        Number(b.name.toLowerCase() === first) - Number(a.name.toLowerCase() === first) ||
        (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
        Date.parse(b.pushedAt) - Date.parse(a.pushedAt)
    );
  }, [repos, featuredRepo]);
  const repo = where.repo ? all.find((r) => r.name.toLowerCase() === where.repo.toLowerCase()) : undefined;
  // with the disks standing beside it the screen is free for the city
  const run: Program = where.run || (racked ? "city" : "disks");
  const at = repo ? "disk" : run;
  const disk = useCallback((r: RepoInfo) => ({ name: r.name, title: titleOf(r), line: w.kinds[kindOf(r)].one, about: plainOf(r, lang), colour: colour(r.language) }), [w, lang]);

  /* ── the rack in the room ── */
  useEffect(() => {
    if (!room || !roomy || !all.length) return;
    let gone = false;
    const place = () => {
      const [W, H] = [window.innerWidth, window.innerHeight];
      rack.current?.fit(W, H);
      setSpots(racked && rack.current ? rack.current.spots(W, H) : []);
    };
    // a new window size prints the labels again, once it has settled
    let timer = 0;
    const resized = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(place, 180);
    };
    void Promise.all([import("./rack"), document.fonts.load("22px EmPixel").catch(() => null)]).then(([m]) => {
      if (gone) return;
      const it = room.fix("disks", (h) => new m.Rack(h, room.tube));
      it.fill(all.map(disk), { taken: w.taken, more: fmt(w.moreOnScreen, { n: all.length - HELD }) });
      it.show(true);
      rack.current = it;
      const now = new URLSearchParams(location.search).get("repo")?.toLowerCase();
      const held = now && all.find((r) => r.name.toLowerCase() === now);
      it.hold(held ? disk(held) : null);
      place();
    });
    window.addEventListener("resize", resized);
    return () => {
      gone = true;
      window.clearTimeout(timer);
      window.removeEventListener("resize", resized);
      rack.current?.show(false);
      rack.current = null;
      setSpots([]);
    };
  }, [room, roomy, racked, all, disk, w]);
  useEffect(() => rack.current?.raise(at === "city" ? focus : ""), [focus, at]);
  // what's in the drive is what's on the screen, however the visitor got there
  useEffect(() => {
    if (!ride) rack.current?.hold(repo ? disk(repo) : null);
  }, [repo, ride, disk]);

  /* ── a disk's way to the drive ── */
  /** ends the ride: at the drive, or (`false`) nowhere */
  const end = useRef<((go?: boolean) => void) | null>(null);
  /** no time to watch: the quickest way there from here */
  const hurry = useRef(() => {});
  /** the step before this one is ours, so Back is the way out */
  const stepped = useRef(false);
  /** where a project lies on the page just now: its disk in the box, its building, the key that offers it */
  const lies = (name: string): Rect | null => {
    const el = root.current?.querySelector(`.pc-prog:not([inert]) [data-repo="${CSS.escape(name)}"]`);
    const r = (el?.querySelector(".floppy") ?? el)?.getBoundingClientRect();
    const glass = root.current?.querySelector(".pc-screen")?.getBoundingClientRect();
    if (!r || !glass || r.bottom < glass.top + 20 || r.top > glass.bottom - 20) return null;
    // anything but a disk is only where one comes from
    const w = el?.querySelector(".floppy") ? r.width : 40;
    return { x: r.x + (r.width - w) / 2, y: r.y + (r.height - w) / 2, w, h: el?.querySelector(".floppy") ? r.height : w };
  };
  const pick = (name: string) => {
    const r = all.find((x) => x.name === name);
    if (!r || r === repo || r === ride?.repo) return;
    if (end.current) {
      // another one while a disk is in the air: that one is back in the box
      end.current(false);
    }
    preload(name);
    const real = !!room && roomy && !!rack.current;
    const timers: number[] = [];
    const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    let undo = () => {};
    const arrive = (go = true) => {
      if (end.current !== arrive) return;
      end.current = null;
      timers.forEach((id) => window.clearTimeout(id));
      undo();
      setRide(null);
      if (!go) return;
      stepped.current = true;
      visit({ repo: name });
    };
    end.current = arrive;
    hurry.current = arrive;
    blip("lift");
    if (reduced) {
      blip("disk");
      return arrive();
    }
    setRide({ repo: r, real, from: real ? null : lies(name), caught: false });
    if (!real) {
      setOut(repo ? { repo, from: null } : null);
      later(CAUGHT - 20, () => {
        blip("disk");
        setRide((now) => now && { ...now, caught: true });
        later(READS, arrive);
      });
      return;
    }
    const it = rack.current!;
    void import("./rack").then(({ readout, BLOCKS }) => {
      if (end.current !== arrive) return;
      const glass = readout(titleOf(r), w.reading);
      const before = room.screen(glass.texture);
      const land = () => (room.moving ? later(30, land) : arrive());
      // back in front of the glass, and the page is there once the camera is
      let homeward = false;
      const home = (lasts: number) => {
        homeward = true;
        room.seat("work", (W, H) => facing(room.tube, W, H), lasts);
        later(50, land);
      };
      room.bared = true;
      room.seat("work", () => watching(room.tube), 0.46);
      undo = () => {
        it.finish();
        if (!homeward) room.seat("work", (W, H) => facing(room.tube, W, H));
        room.bared = false;
        room.screen(before);
        glass.texture.dispose();
      };
      let hurried = false;
      hurry.current = () => {
        if (hurried || homeward) return;
        hurried = true;
        it.finish();
      };
      void it.insert(disk(r)).then(() => {
        if (end.current !== arrive) return;
        blip("disk");
        for (let i = 0; i <= BLOCKS; i++)
          later(hurried ? 0 : i * 34, () => {
            glass.read(i / BLOCKS);
            room.screen(glass.texture);
          });
        if (hurried) home(0.24);
        else later(60, () => home(0.46));
      });
    });
  };
  useEffect(() => () => end.current?.(false), []);
  // whoever is in a hurry taps anywhere, and Escape calls it off; another disk, or something outside the computer, still does what it does
  useEffect(() => {
    if (!ride) return;
    const cut = (e: Event) => {
      const to = e.target as Element;
      const other = to.closest?.<HTMLElement>("[data-repo]")?.dataset.repo;
      if (e.type === "click" && ((other && other !== ride.repo.name) || (to.closest?.("a, button") && !to.closest(".pc")))) return;
      const key = (e as KeyboardEvent).key;
      if (e.type === "keydown" && ((e as KeyboardEvent).repeat || /^(Tab|Shift|Control|Alt|Meta)$/.test(key))) return;
      e.preventDefault();
      e.stopPropagation();
      // the second half of a double click isn't impatience
      if (other && performance.now() - born < 400) return;
      if (key === "Escape") end.current?.(false);
      else hurry.current();
    };
    const born = performance.now();
    window.addEventListener("click", cut, true);
    window.addEventListener("keydown", cut, true);
    return () => {
      window.removeEventListener("click", cut, true);
      window.removeEventListener("keydown", cut, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ride?.repo]);

  /* ── from one thing to another ── */
  const last = useRef<Program | "">("");
  useEffect(() => {
    if (!repo) last.current = where.run;
  }, [repo, where.run]);
  useEffect(() => {
    const f = () => (stepped.current = false);
    window.addEventListener("popstate", f);
    return () => window.removeEventListener("popstate", f);
  }, []);
  const eject = useCallback(() => {
    blip("tap");
    if (stepped.current) history.back();
    else visit({ run: last.current === "terminal" ? "" : last.current });
  }, [blip]);
  const start = (p: Program) => {
    if (at === p) return;
    blip("select");
    stepped.current = false;
    visit({ run: p });
  };
  // the keyboard lands where the eye does: in the project, and back on its disk
  const opened = useRef<RepoInfo | undefined>(undefined);
  useLayoutEffect(() => {
    const was = opened.current;
    opened.current = repo;
    if (repo === was) return;
    const to = root.current?.querySelector<HTMLElement>(repo ? ".disk-page" : `.pc-prog:not([inert]) [data-repo="${CSS.escape(was!.name)}"]`);
    if (!repo) to?.scrollIntoView({ block: "nearest" });
    to?.focus({ preventScroll: true });
    // out of the drive and back where it was, whichever way the visitor left it
    if (!repo && was && !reduced && !rack.current && !end.current) setOut({ repo: was, from: lies(was.name) });
  }, [repo, reduced]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (at === "terminal") return;
      e.preventDefault();
      if (repo) eject();
      else router.push(path("/"), { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [at, repo, eject, router, path]);

  // right-click a project: show it, open what it is, its code, or a link to it
  const copy = useCopy();
  useContextMenu(root, ({ target }) => {
    const name = target.closest<HTMLElement>("[data-repo]")?.dataset.repo;
    const r = name ? all.find((x) => x.name === name) : undefined;
    if (!r) return null;
    const c = t.shell.context;
    const action = actionOf(r, kindOf(r));
    const tab = (href: string) => () => window.open(href, "_blank", "noopener,noreferrer");
    const items: MenuItem[] = [
      { label: c.showProject, onSelect: () => pick(r.name) },
      { label: w.actions[action], onSelect: tab(action === "code" ? r.url : siteOf(r)) },
    ];
    if (action !== "code") items.push({ label: w.actions.code, onSelect: tab(r.url) });
    items.push({ label: c.copyLink, onSelect: () => copy(`${window.location.origin}${path("/work")}?repo=${encodeURIComponent(r.name)}`, c.linkCopied) });
    return { items };
  });

  const inDrive = ride ? (ride.caught ? ride.repo : undefined) : repo;
  /** whose place in the box is empty */
  const away = [ride?.repo.name, repo?.name, out?.from ? out.repo.name : ""];
  return (
    <AppWindow app="work" bare>
      <div ref={root} className="pc" data-ride={ride ? (ride.real ? "real" : "page") : undefined} data-at={at} data-upright={upright || undefined}>
        <div className="pc-case">
          <div className="pc-glass">
            <nav className="pc-bar" aria-label={w.programs}>
              <span className="pc-brand" aria-hidden>
                emOS
              </span>
              {PROGRAMS.map((p) => (
                <button key={p} type="button" className="pc-tab" aria-current={at === p || (at === "disk" && p === "disks") ? "page" : undefined} onClick={() => (at === "disk" && p === "disks" ? eject() : start(p))}>
                  <Icon name={at === "disk" && p === "disks" ? "left" : (({ disks: "disk", city: "city", terminal: "terminal" }) as const)[p]} />
                  <span>{w[p]}</span>
                </button>
              ))}
            </nav>
            <div className="pc-screen">
              {!all.length && at !== "terminal" ? (
                <Offline />
              ) : (
                <>
                  <div className="pc-prog" inert={at !== "disks" || undefined}>
                    <Disks repos={all} away={away} pick={pick} language={language} filter={setLanguage} />
                  </div>
                  {at === "city" && (
                    <div className="pc-prog">
                      <CodeCity all={all} pick={pick} language={language} filter={setLanguage} focus={focus} setFocus={setFocus} />
                    </div>
                  )}
                </>
              )}
              {at === "terminal" && (
                <div className="pc-prog">
                  <TerminalScreen />
                </div>
              )}
              {repo && (
                <div className="pc-prog">
                  <Project
                    key={repo.name}
                    repo={repo}
                    all={all}
                    pick={pick}
                    inCity={() => {
                      setLanguage("");
                      setFocus(repo.name);
                      start("city");
                    }}
                  />
                </div>
              )}
              {ride?.caught && (
                <div className="pc-prog pc-reading" role="status">
                  <p>{w.reading}</p>
                  <strong>{titleOf(ride.repo)}</strong>
                  <i aria-hidden />
                </div>
              )}
            </div>
            <i className="pc-scan" aria-hidden />
          </div>
          <div className="pc-front" data-caught={ride?.caught || undefined}>
            <span className="pc-badge" aria-hidden>
              emOS
            </span>
            <span className="pc-slot" aria-hidden>
              {inDrive && <i key={inDrive.name} style={{ background: colour(inDrive.language) }} />}
            </span>
            <i className="pc-light" data-on={inDrive ? "" : undefined} data-busy={ride?.caught ? "" : undefined} aria-hidden />
            <button type="button" className="pc-eject" disabled={!repo || !!ride} onClick={eject} aria-label={w.eject}>
              <Icon name="eject" />
            </button>
          </div>
          {out && <Flight key={`${out.repo.name} out`} repo={out.repo} from={out.from} back done={() => setOut(null)} />}
          {ride && !ride.real && !ride.caught && <Flight key={ride.repo.name} repo={ride.repo} from={ride.from} />}
        </div>
        {spots.length > 0 && (
          <nav className="pc-rack" aria-label={w.rack} onPointerLeave={() => rack.current?.raise(at === "city" ? focus : "")}>
            {spots.map((s, i) => {
              // the last card stands for all those the rack has no room for
              const r = i < HELD ? all[i] : undefined;
              const show = () => {
                rack.current?.raise(r?.name ?? "");
                if (r && at === "city") setFocus(r.name);
              };
              return (
                <button
                  key={r?.name ?? ""}
                  type="button"
                  data-repo={r?.name}
                  aria-label={r ? fmt(w.openNamed, { title: titleOf(r) }) : w.showAll}
                  aria-current={r && r === repo ? "true" : undefined}
                  style={{ left: s.x, top: s.y, width: s.w, height: s.h }}
                  onPointerEnter={show}
                  onFocus={show}
                  onClick={() => (r ? (r === repo ? eject() : pick(r.name)) : start("disks"))}
                />
              );
            })}
          </nav>
        )}
      </div>
    </AppWindow>
  );
}

function Offline() {
  const w = useI18n().t.work;
  return (
    <div className="pc-prog pc-none">
      <Icon name="disk" px={8} />
      <h2>{w.offlineTitle}</h2>
      <p>{w.offlineBody}</p>
      <a className="pc-key" data-main href={SOCIALS.github} target="_blank" rel="noopener noreferrer">
        {w.openProfile} <Icon name="out" />
      </a>
    </div>
  );
}
