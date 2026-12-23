"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SkyStage, useSkyLight } from "@/components/os/SkyStage";
import { useI18n } from "@/i18n/client";
import type { RepoInfo } from "@/lib/github";
import { useSound } from "@/lib/sound";
import { Icon } from "./icons";
import { plainOf, titleOf } from "./kind";
import { Languages } from "./Languages";
import { fmt } from "./model";
import { layout, paint } from "./skyline";

/**
 * Code City: a building for each project. The one chosen steps out from its
 * neighbours; what it is stands under the picture, never over it. Where the
 * city is bigger than the screen, the view slides along with the choice.
 */
export function CodeCity({ all, pick, language, filter }: { all: RepoInfo[]; pick: (name: string) => void; language: string; filter: (l: string) => void }) {
  const { t, lang } = useI18n();
  const w = t.work;
  const { blip } = useSound();
  const light = useSkyLight();
  const under = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const repos = useMemo(() => (language ? all.filter((r) => r.language === language) : all), [all, language]);
  const lots = useMemo(() => layout(repos), [repos]);
  const [focus, setFocus] = useState("");
  const current = repos.find((r) => r.name === focus) ?? repos[0] ?? all[0];
  const lot = lots.find((l) => l.repo === current);

  useEffect(() => {
    const ctx = under.current?.getContext("2d");
    if (ctx) paint(ctx, lots, light);
  }, [lots, light]);
  useEffect(() => {
    const ctx = over.current?.getContext("2d");
    if (ctx) paint(ctx, lots, light, current.name, true);
  }, [lots, light, current]);

  const step = (by: number, focused = false) => {
    const next = repos[(repos.indexOf(current) + by + repos.length) % repos.length];
    blip("tick");
    setFocus(next.name);
    if (focused) plane.current?.querySelector<HTMLElement>(`[data-repo="${CSS.escape(next.name)}"]`)?.focus({ preventScroll: true });
  };

  return (
    <div className="city">
      <header>
        <p className="pc-line">
          <span className="city-long">{w.cityLine}</span>
          <span className="city-short">{w.cityLineShort}</span>
        </p>
        <Languages
          repos={all}
          value={language}
          onChange={(l) => {
            filter(l);
            setFocus("");
          }}
        />
      </header>
      <div className="city-scene">
        <SkyStage scene="bay" />
        <div
          ref={plane}
          className="city-plane"
          style={{ "--cx": (lot?.left ?? 50) / 100, "--cy": (lot?.top ?? 50) / 100 } as React.CSSProperties}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            e.preventDefault();
            step(e.key === "ArrowRight" ? 1 : -1, true);
          }}
        >
          <canvas ref={under} width="1280" height="760" aria-hidden />
          <canvas ref={over} className="city-chosen" width="1280" height="760" aria-hidden />
          {lot && <i key={current.name} className="city-mark" style={{ left: `${lot.left}%`, top: `${lot.top}%` }} aria-hidden><Icon name="down" px={3} /></i>}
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
              onPointerEnter={(e) => e.pointerType === "mouse" && setFocus(repo.name)}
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
      </div>
      <footer>
        {repos.length > 1 && (
          <button type="button" className="pc-key" data-square aria-label={w.prevBuilding} onClick={() => step(-1)}>
            <Icon name="left" />
          </button>
        )}
        <div className="city-about" aria-live="polite">
          <h2>{titleOf(current)}</h2>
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
