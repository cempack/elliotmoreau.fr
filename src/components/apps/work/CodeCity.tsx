"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { SkyStage, useSkyLight } from "@/components/os/SkyStage";
import { useReduced } from "@/hooks/env";
import { useI18n } from "@/i18n/client";
import type { RepoInfo } from "@/lib/github";
import { useSound } from "@/lib/sound";
import { Icon } from "./icons";
import { kindOf, plainOf, titleOf } from "./kind";
import { Languages } from "./Languages";
import { fmt } from "./model";
import { colour, layout, paint } from "./skyline";
import { View, VIEW } from "./view";

/**
 * Code City: a building for each project. The one chosen steps out from its
 * neighbours; what it is stands under the picture, never over it. A finger
 * moves the city about and two bring it closer (view.ts).
 */
export function CodeCity({
  all,
  pick,
  language,
  filter,
  focus,
  setFocus,
}: {
  all: RepoInfo[];
  pick: (name: string) => void;
  language: string;
  filter: (l: string) => void;
  focus: string;
  setFocus: (name: string) => void;
}) {
  const { t, lang } = useI18n();
  const w = t.work;
  const { blip } = useSound();
  const light = useSkyLight();
  const reduced = useReduced();
  const under = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const repos = useMemo(() => (language ? all.filter((r) => r.language === language) : all), [all, language]);
  const lots = useMemo(() => layout(repos), [repos]);
  const current = repos.find((r) => r.name === focus) ?? repos[0] ?? all[0];
  const lot = lots.find((l) => l.repo === current);
  const roof = Math.min(96, ...lots.map((l) => l.top * 7.6 - 40));
  const view = useRef<View | null>(null);
  useLayoutEffect(() => {
    const it = (view.current = new View(scene.current!, plane.current!, roof, reduced));
    return () => it.dispose();
  }, [roof, reduced]);
  /** under a mouse the city stays put, or it would run away from it */
  const hovered = useRef("");
  useEffect(() => {
    if (lot && hovered.current !== lot.repo.name) view.current?.show(lot.left * 12.8, lot.top * 7.6);
  }, [lot, roof, reduced]);

  useEffect(() => {
    const ctx = under.current?.getContext("2d");
    if (!ctx) return;
    paint(ctx, lots, light);
    // a step back for all of them, so that the chosen one comes forward
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "#12261f61";
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.globalCompositeOperation = "source-over";
  }, [lots, light]);
  useEffect(() => {
    const ctx = over.current?.getContext("2d");
    if (!ctx) return;
    const own = document.createElement("canvas");
    own.width = VIEW.w;
    own.height = VIEW.h;
    const g = own.getContext("2d")!;
    paint(g, lots, light, current.name, true);
    // its outline: the same shape in cream, two pixels out all round, and the building over that
    ctx.clearRect(0, 0, VIEW.w, VIEW.h);
    for (const [x, y] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2]]) ctx.drawImage(own, x, y);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = "#fff6dd";
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(own, 0, 0);
  }, [lots, light, current]);

  const step = (by: number, focused = false) => {
    const next = repos[(repos.indexOf(current) + by + repos.length) % repos.length];
    blip("tick");
    hovered.current = "";
    setFocus(next.name);
    if (focused) plane.current?.querySelector<HTMLElement>(`[data-repo="${CSS.escape(next.name)}"]`)?.focus({ preventScroll: true });
  };

  return (
    <div className="city">
      <header data-set={language || undefined}>
        <Languages
          repos={all}
          value={language}
          onChange={(l) => {
            filter(l);
            setFocus("");
          }}
        />
      </header>
      <div ref={scene} className="city-scene">
        <SkyStage scene="bay" />
        <div
          ref={plane}
          className="city-plane"
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            step(e.key === "ArrowRight" ? 1 : -1, true);
          }}
        >
          <canvas ref={under} width={VIEW.w} height={VIEW.h} aria-hidden />
          <canvas ref={over} width={VIEW.w} height={VIEW.h} aria-hidden />
          {lot && (
            <i key={current.name} className="city-mark" style={{ left: `${lot.left}%`, top: `${lot.top}%` }} aria-hidden>
              <Icon name="down" px={3} />
            </i>
          )}
          {lots.map(({ repo, left, top, scale }) => (
            <button
              key={repo.name}
              type="button"
              data-repo={repo.name}
              tabIndex={repo === current ? 0 : -1}
              aria-label={fmt(w.openNamed, { title: titleOf(repo) })}
              aria-current={repo === current ? "true" : undefined}
              style={{ left: `${left}%`, top: `${top}%`, width: `${10 * scale}%`, height: `${15 * scale}%` }}
              onFocus={(e) => e.target.matches(":focus-visible") && setFocus(repo.name)}
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse" || e.buttons) return;
                hovered.current = repo.name;
                setFocus(repo.name);
              }}
              onClick={(e) => {
                // a finger points first, and opens with the key below or a second tap
                if (e.detail === 0 || repo === current) pick(repo.name);
                else {
                  blip("tick");
                  setFocus(repo.name);
                }
              }}
            />
          ))}
        </div>
        <p className="city-key">{w.cityLine}</p>
      </div>
      <footer>
        {repos.length > 1 && (
          <button type="button" className="pc-key" data-square aria-label={w.prevBuilding} onClick={() => step(-1)}>
            <Icon name="left" />
          </button>
        )}
        <div className="city-about" aria-live="polite">
          <h2>{titleOf(current)}</h2>
          <p className="disk-kind">
            <i style={{ background: colour(current.language) }} aria-hidden />
            {w.kinds[kindOf(current)].one}
            {current.language && <span>{current.language}</span>}
          </p>
          <p>{plainOf(current, lang)}</p>
        </div>
        <button type="button" className="pc-key" data-main aria-label={fmt(w.openNamed, { title: titleOf(current) })} onClick={() => pick(current.name)}>
          {w.openDisk}
        </button>
        {repos.length > 1 && (
          <button type="button" className="pc-key" data-square aria-label={w.nextBuilding} onClick={() => step(1)}>
            <Icon name="right" />
          </button>
        )}
      </footer>
    </div>
  );
}
