"use client";
import { Picker } from "@/components/Picker";
import { EmptyResults } from "../EmptyResults";
import { Chevron } from "@/components/Out";
import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import type { RepoInfo } from "@/lib/github";
import { titleOf, plainOf } from "./kind";
import { colour, layout, paint } from "./skyline";
import { SkyStage, useSkyLight } from "@/components/os/SkyStage";
import "./city.css";

export function CodeCity({
  repos,
  all,
  pick,
  query,
  search,
  language,
  filter,
}: {
  repos: RepoInfo[];
  all: RepoInfo[];
  pick: (s: string) => void;
  query: string;
  search: (s: string) => void;
  language: string;
  filter: (s: string) => void;
}) {
  const { lang } = useI18n(),
    fr = lang === "fr";
  const canvas = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const lots = useMemo(() => layout(repos), [repos]);
  const light = useSkyLight();
  const [focus, setFocus] = useState("");
  const current = repos.find((r) => r.name === focus) ?? repos[0];
  const languages = Array.from(new Set(all.map((r) => r.language).filter(Boolean)));
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx) paint(ctx, lots, light);
  }, [lots, light]);
  // the chosen building steps out in front of its neighbours
  const chosen = current?.name;
  useEffect(() => {
    const ctx = over.current?.getContext("2d");
    if (ctx && chosen) paint(ctx, lots, light, chosen, true);
  }, [lots, light, chosen]);
  const step = (dir: number, plane?: HTMLDivElement) => {
    const next = repos[(repos.indexOf(current) + dir + repos.length) % repos.length];
    setFocus(next.name);
    plane?.querySelector<HTMLButtonElement>(`button[data-repo="${CSS.escape(next.name)}"]`)?.focus();
  };
  return (
    <div className="code-city">
      <SkyStage scene="bay" />
      <div className="city-heading">
        <h2 className="scene-title">Code City</h2>
        <div>
          <input
            className="studio-field"
            aria-label={fr ? "Rechercher" : "Find a project"}
            type="search"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              setFocus("");
            }}
            placeholder={fr ? "Rechercher…" : "Find a project…"}
            onKeyDown={(e) => {
              if (e.key === "Enter" && current) pick(current.name);
            }}
          />
          <Picker
            label={fr ? "Langage" : "Language"}
            value={language}
            onChange={(v) => {
              filter(v);
              setFocus("");
            }}
            options={[
              { value: "", label: fr ? "Langage" : "Language" },
              ...languages.map((l) => ({ value: l, label: l })),
            ]}
          />
        </div>
      </div>
      {!current ? (
        <EmptyResults
          kind="projects"
          reset={() => {
            filter("");
            search("");
            setFocus("");
          }}
        />
      ) : (
        <>
          <div
            className="city-plane"
            onKeyDown={(e) => {
              if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
                e.preventDefault();
                step(e.key === "ArrowRight" ? 1 : -1, e.currentTarget);
              }
            }}
          >
            <canvas ref={canvas} width="1280" height="760" data-dim={focus ? "" : undefined} aria-hidden />
            <canvas ref={over} className="city-chosen" width="1280" height="760" aria-hidden />
            {lots.map(({ repo, left, top, scale }) => (
              <button
                type="button"
                key={repo.name}
                data-repo={repo.name}
                data-main={top < 24 ? "" : undefined}
                data-edge={left < 20 ? "left" : left > 80 ? "right" : undefined}
                aria-label={titleOf(repo)}
                aria-pressed={repo === current}
                style={{ left: left + "%", top: top + "%", width: 10 * scale + "%" }}
                onFocus={(e) => {
                  if (e.target.matches(":focus-visible")) setFocus(repo.name);
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setFocus(repo.name);
                }}
                onClick={(e) => {
                  if (e.detail === 0 || matchMedia("(hover:hover)").matches || repo === current)
                    pick(repo.name);
                  else setFocus(repo.name);
                }}
              >
                <span>{titleOf(repo)}</span>
              </button>
            ))}
          </div>
          <dl className="city-key">
            <div>
              <dt>{fr ? "Hauteur" : "Height"}</dt>
              <dd>{fr ? "quantité de code" : "how much code"}</dd>
            </div>
            <div>
              <dt>{fr ? "Toit" : "Roof"}</dt>
              <dd>
                {Array.from(new Set(repos.map((p) => p.language).filter(Boolean)))
                  .slice(0, 6)
                  .map((l) => (
                    <span key={l}>
                      <i style={{ background: colour(l) }} />
                      {l}
                    </span>
                  ))}
              </dd>
            </div>
          </dl>
          <div className="city-pick">
            <button
              disabled={repos.length < 2}
              aria-label={fr ? "Précédent" : "Previous"}
              onClick={() => step(-1)}
            >
              <Chevron back />
            </button>
            <button
              aria-label={(fr ? "Ouvrir " : "Open ") + titleOf(current)}
              className="city-open"
              onClick={() => pick(current.name)}
            >
              <strong>{titleOf(current)}</strong>
              <small>{plainOf(current, lang)}</small>
              <span>{fr ? "Ouvrir" : "Open"}</span>
            </button>
            <button disabled={repos.length < 2} aria-label={fr ? "Suivant" : "Next"} onClick={() => step(1)}>
              <Chevron />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
