"use client";

import "@/components/room/scene.css";
import "@/components/room/sign.css";
import "./town.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chevron } from "@/components/Out";
import { useLive, useSiteData } from "@/components/os/SiteData";
import { overRug } from "@/components/room/rug";
import { useRoom, useRoomStatus } from "@/components/room/stage";
import { useI18n } from "@/i18n/client";
import type { RepoInfo } from "@/lib/github";
import { useSound } from "@/lib/sound";
import { SOCIALS } from "@/lib/socials";
import type { City } from "./city";
import { actionOf, kindOf, plainOf, siteOf, titleOf } from "./kind";
import { fmt } from "./model";
import { useWhere, visit } from "./place";


/**
 * Projects: the rug's pixels rise into a city with a quarter for every
 * project. Choosing one sends Poupie over there; its name, a sentence and
 * the way in are written on the bare floor. Without 3D the names are a list.
 */
export function Town() {
  const { repos } = useSiteData();
  const { featuredRepo } = useLive();
  const { t, lang } = useI18n();
  const w = t.work;
  const { blip } = useSound();
  const where = useWhere();
  const room = useRoom();
  const flat = useRoomStatus() === "off";
  const root = useRef<HTMLElement>(null);
  const city = useRef<City | null>(null);
  const [greeted, setGreeted] = useState("");
  const [risen, setRisen] = useState(false);
  const [near, setNear] = useState("");

  const all = useMemo(() => {
    const first = featuredRepo?.toLowerCase();
    return [...repos].sort(
      (a, b) =>
        Number(b.name.toLowerCase() === first) - Number(a.name.toLowerCase() === first) ||
        (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
        Date.parse(b.pushedAt) - Date.parse(a.pushedAt)
    );
  }, [repos, featuredRepo]);
  const asked = where.repo ? all.find((r) => r.name.toLowerCase() === where.repo.toLowerCase()) : undefined;
  const repo = asked ?? all.find((r) => r.name === greeted);

  useEffect(() => {
    if (!room || !all.length) return;
    let gone = false;
    let timer = 0;
    room.bare(true);
    const give = room.seat("work", (W, H) => overRug(W, H, 0.2), 0.9);
    void import("./city").then(({ City }) => {
      if (gone) return;
      const it = room.fix("city", (h) => new City(h, room));
      const much = (r: RepoInfo) => Math.log(1 + (r.size ?? (r.stars + 1) * 200) / 35);
      const top = Math.max(...all.map(much));
      it.fill(all.map((r, i) => ({ name: r.name, weight: Math.min(1, 0.25 + 0.6 * (much(r) / top) + (i ? 0 : 0.25)) })));
      it.show(true);
      city.current = it;
      // the first one says hello once the town stands
      timer = window.setTimeout(() => {
        setRisen(true);
        setGreeted((v) => v || all[0].name);
      }, room.calm ? 0 : 1750);
    });
    return () => {
      gone = true;
      window.clearTimeout(timer);
      city.current?.show(false);
      city.current = null;
      room.bare(false);
      give();
      setRisen(false);
    };
  }, [room, all]);

  useEffect(() => {
    if (!risen || !repo || !room) return;
    city.current?.choose(repo.name);
    const b = city.current?.box(repo.name);
    if (b && window.innerWidth / window.innerHeight < 1.15) return void room.seat("work", (W, H) => overRug(W, H, (b[0] + b[3]) / 2), 0.7);
  }, [risen, repo, room]);

  // the buttons follow the quarters they stand for
  useEffect(() => {
    if (!room || !root.current) return;
    const buttons = Array.from(root.current.querySelectorAll<HTMLElement>("[data-lot]"));
    return room.onFrame(() => {
      for (const el of buttons) {
        const box = city.current?.box(el.dataset.lot!);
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
      blip("lift");
      visit({ repo: name }, !!where.repo);
    },
    [blip, where.repo]
  );
  // the next one along the street, for a swipe or an arrow key
  const along = useCallback(
    (by: number) => {
      const x = (n: string) => city.current?.box(n)?.[0] ?? 0;
      const street = all.map((r) => r.name).sort((a, b) => x(a) - x(b));
      const at = street.indexOf(repo?.name ?? "");
      pick(street[(at + by + street.length) % street.length]);
    },
    [all, repo, pick]
  );
  const swipe = useRef<number | null>(null);
  const point = (e: React.PointerEvent) => city.current?.at((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2) ?? "";

  const action = repo && actionOf(repo, kindOf(repo));
  return (
    <section ref={root} className="scene town" data-flat={flat || undefined} aria-label={t.shell.apps.work}>
      <h1 className="sr-only">{t.shell.apps.work}</h1>
      <div
        className="scene-ground"
        aria-hidden
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const over = point(e);
          city.current?.hover(over);
          setNear(over);
          e.currentTarget.toggleAttribute("data-over", !!over);
        }}
        onPointerLeave={() => {
          city.current?.hover("");
          setNear("");
        }}
        onPointerDown={(e) => {
          swipe.current = e.clientX;
        }}
        onPointerUp={(e) => {
          const d = e.clientX - (swipe.current ?? e.clientX);
          swipe.current = null;
          if (Math.abs(d) > 40 && e.pointerType !== "mouse") return along(d < 0 ? 1 : -1);
          const name = point(e);
          if (name) pick(name);
        }}
      />
      {all.length ? (
        <ul
          className="town-lots"
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            along(e.key === "ArrowRight" ? 1 : -1);
          }}
        >
          {all.map((r) => (
            <li key={r.name}>
              <button type="button" data-lot={r.name} data-near={(near === r.name && r !== repo) || undefined} aria-current={r === repo ? "true" : undefined} onClick={() => pick(r.name)} onFocus={() => city.current?.hover(r.name)} onBlur={() => city.current?.hover("")}>
                <span>{titleOf(r)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="sign">
          <h2>{w.offlineTitle}</h2>
          <a href={SOCIALS.github} target="_blank" rel="noopener noreferrer">
            {w.openProfile}
          </a>
        </div>
      )}
      {repo && (
        <article className="sign" key={repo.name} aria-live="polite">
          <h2>{titleOf(repo)}</h2>
          <p>{plainOf(repo, lang)}</p>
          <div>
            {action !== "code" && (
              <a href={siteOf(repo)} data-main target="_blank" rel="noopener noreferrer">
                {w.actions[action!]}
                <span className="sr-only"> {fmt(w.openNamed, { title: titleOf(repo) })}</span>
              </a>
            )}
            <a href={repo.url} data-main={action === "code" || undefined} target="_blank" rel="noopener noreferrer">
              {action === "code" ? w.actions.code : w.actions.source}
              <span className="sr-only"> {fmt(w.openNamed, { title: titleOf(repo) })}</span>
            </a>
            <button type="button" data-round onClick={() => along(-1)} aria-label={w.previousProject}>
              <Chevron back />
            </button>
            <button type="button" data-round onClick={() => along(1)} aria-label={w.nextProject}>
              <Chevron />
            </button>
          </div>
        </article>
      )}
    </section>
  );
}
