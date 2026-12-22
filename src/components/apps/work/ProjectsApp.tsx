"use client";
import { Picker } from "@/components/Picker";
import { Bookmark, Out, Chevron } from "@/components/Out";

import "./work.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppWindow } from "@/components/os/AppWindow";
import { useLive, useSiteData } from "@/components/os/SiteData";
import { useI18n } from "@/i18n/client";

import { CodeCity } from "./CodeCity";
import { useSound } from "@/lib/sound";
import { SOCIALS } from "@/lib/socials";
import { EmptyResults } from "../EmptyResults";
import { ART_OFFLINE, PixelArt } from "./glyphs";
import { actionOf, kindOf, shelves as toShelves, siteOf, titleOf } from "./kind";
import { useContextMenu, useCopy, type MenuItem } from "@/components/os/context/ContextMenu";

import "./library.css";
import { Inspector, Thumbnail } from "./ProjectArt";
import { Portrait } from "./Portrait";
import { layout } from "./skyline";
import { plainOf } from "./kind";
const key = "emos.projects.saved";

export function ProjectsApp() {
  const { repos } = useSiteData();
  const { featuredRepo } = useLive();
  const { t, path, lang } = useI18n();
  const w = t.work,
    fr = lang === "fr";
  const { blip } = useSound();
  const copy = useCopy();
  const [language, setLanguage] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [view, setView] = useState(0);
  const [alpha, setAlpha] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const shelves = useMemo(() => toShelves(repos), [repos]);
  const all = useMemo(() => {
    return [...repos].sort(
      (a, b) =>
        Number(b.name.toLowerCase() === featuredRepo?.toLowerCase()) -
          Number(a.name.toLowerCase() === featuredRepo?.toLowerCase()) ||
        (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
        Date.parse(b.pushedAt) - Date.parse(a.pushedAt),
    );
  }, [repos, featuredRepo]);
  const lots = useMemo(() => layout(all), [all]);
  const cats = [
    { id: "", title: fr ? "Tous les projets" : "All projects", count: repos.length },
    {
      id: "saved",
      title: fr ? "Favoris" : "Saved",
      count: repos.filter((r) => saved.includes(r.name)).length,
    },
    ...shelves.map((s) => ({ id: s.kind, title: w.kinds[s.kind].group, count: s.repos.length })),
  ];
  const emptySaved = category === "saved" && !repos.some((r) => saved.includes(r.name));
  const ordered = useMemo(() => {
    const filtered = all.filter(
      (r) =>
        (!language || r.language === language) &&
        (!category || (category === "saved" ? saved.includes(r.name) : kindOf(r) === category)) &&
        [titleOf(r), r.language, r.name, plainOf(r, lang), w.kinds[kindOf(r)].group]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    );
    if (alpha) filtered.sort((a, b) => titleOf(a).localeCompare(titleOf(b), lang));
    return filtered;
  }, [all, alpha, language, lang, category, saved, query, w.kinds]);
  useEffect(() => {
    const url = new URL(location.href);
    const want = url.searchParams.get("repo")?.toLowerCase();
    const id = setTimeout(() => {
      try {
        const names: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
        if (Array.isArray(names)) setSaved(names.filter((n) => typeof n === "string"));
      } catch {}
      if (want) setPicked(repos.find((r) => r.name.toLowerCase() === want)?.name ?? "");
    }, 0);
    return () => clearTimeout(id);
  }, [repos]);
  const pick = (name: string) => {
    blip("select");
    setPicked(name);
    const url = new URL(location.href);
    if (name) url.searchParams.set("repo", name);
    else url.searchParams.delete("repo");
    history.replaceState(history.state, "", url);
  };
  const star = (name: string) => {
    const on = saved.includes(name);
    return (
      <button
        className="save-project"
        type="button"
        aria-label={(fr ? "Favori" : "Save") + " · " + titleOf(all.find((p) => p.name === name)!)}
        aria-pressed={on}
        onClick={() => {
          const next = on ? saved.filter((n) => n !== name) : [...saved, name];
          if (category === "saved" && picked === name && on) pick("");
          setSaved(next);
          try {
            localStorage.setItem(key, JSON.stringify(next));
          } catch {}
          blip("toggle");
        }}
      >
        <Bookmark saved={on} />
      </button>
    );
  };
  // right-click a project: show it, open what it is, its code, or a link to it
  useContextMenu(rootRef, ({ target }) => {
    const name = target.closest<HTMLElement>("button[data-repo]")?.dataset.repo;
    const repo = name ? all.find((r) => r.name === name) : undefined;
    if (!repo) return null;
    const c = t.shell.context;
    const action = actionOf(repo, kindOf(repo));
    const tab = (href: string) => () => window.open(href, "_blank", "noopener,noreferrer");
    const items: MenuItem[] = [
      { label: c.showProject, onSelect: () => pick(repo.name) },
      { label: w.actions[action], onSelect: tab(action === "code" ? repo.url : siteOf(repo)) },
    ];
    if (action !== "code") items.push({ label: w.actions.code, onSelect: tab(repo.url) });
    items.push({
      label: c.copyLink,
      onSelect: () =>
        copy(`${window.location.origin}${path("/work")}?repo=${encodeURIComponent(repo.name)}`, c.linkCopied),
    });
    return { items };
  });

  if (!repos.length) {
    return (
      <AppWindow app="work">
        <div className="app-work app-work--empty">
          <div className="app-work-offline">
            <PixelArt
              rows={ART_OFFLINE}
              palette={{
                a: "var(--color-ink-500)",
                b: "var(--color-ink-700)",
                c: "var(--color-label-3)",
                d: "var(--color-label-3)",
              }}
              cell={6}
            />
            <h2 className="app-work-offline-title">{w.offlineTitle}</h2>
            <p className="app-work-offline-body">{w.offlineBody}</p>
            <a className="app-work-btn" href={SOCIALS.github} target="_blank" rel="noopener noreferrer">
              {w.openProfile}
              <Out />
            </a>
          </div>
        </div>
      </AppWindow>
    );
  }
  const search = fr ? "Rechercher" : "Search projects";
  const back = () => pick("");
  const toolbar = (
    <>
      {picked ? (
        <button className="studio-btn" onClick={back}>
          <Chevron back /> {fr ? "Retour" : "Back"}
        </button>
      ) : (
        <div className="studio-tabs">
          {[fr ? "Ville" : "City", "Index", fr ? "Grille" : "Grid", fr ? "Favoris" : "Saved"].map(
            (label, i) => (
              <button
                key={i}
                aria-pressed={i === view}
                onClick={() => {
                  if (view !== i) blip("select");
                  setView(i);
                  setQuery("");
                  setLanguage("");
                  setCategory(i === 3 ? "saved" : "");
                }}
              >
                {label}
              </button>
            ),
          )}
        </div>
      )}
    </>
  );
  const selected = all.find((r) => r.name === picked);
  const opened = !!selected;

  const detail = selected && (
    <article key={selected.name} className="repo-pane" data-lenis-prevent>
      <Inspector repo={selected} save={star(selected.name)} />
    </article>
  );
  return (
    <AppWindow app="work" toolbar={toolbar}>
      <div
        ref={rootRef}
        className="project-library"
        data-view={view === 2 ? 1 : 2}
        data-open={opened}
        onKeyDown={(e) => {
          if (
            (e.target as Element).closest("input,select,dialog,.app-work-machine") ||
            e.defaultPrevented ||
            e.metaKey ||
            e.altKey ||
            e.ctrlKey
          )
            return;
          if (e.key === "Escape" && opened) {
            e.stopPropagation();
            back();
            return;
          }
          if (
            !ordered.length ||
            !["ArrowUp", "ArrowDown"].includes(e.key) ||
            !(e.target as Element).closest(".repo-index")
          )
            return;
          e.preventDefault();
          const next =
            ordered[
              (ordered.findIndex(
                (r) => r.name === (e.target as HTMLElement).closest<HTMLElement>("[data-repo]")?.dataset.repo,
              ) +
                (e.key === "ArrowUp" ? -1 : 1) +
                ordered.length) %
                ordered.length
            ];

          rootRef.current
            ?.querySelector<HTMLButtonElement>(`button[data-repo="${CSS.escape(next.name)}"]`)
            ?.focus();
        }}
      >
        {opened ? (
          detail
        ) : view === 0 ? (
          <CodeCity
            repos={ordered}
            all={all}
            pick={pick}
            language={language}
            filter={setLanguage}
            query={query}
            search={setQuery}
          />
        ) : (
          <div className="repo-index">
            <div className="repo-filters">
              <label className="studio-input">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                  aria-hidden
                >
                  <circle cx="7" cy="7" r="5" />
                  <path d="M11 11l4 4" />
                </svg>
                <input
                  aria-label={search}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    if (picked) back();
                    setQuery(e.target.value);
                  }}
                  placeholder={search}
                />
              </label>
              <Picker
                label={fr ? "Catégorie" : "Category"}
                value={category}
                onChange={(v) => {
                  back();
                  setCategory(v);
                  if (view === 3) setView(1);
                }}
                options={cats.map((c) => ({ value: c.id, label: c.title, detail: String(c.count) }))}
              />
              <button
                className="sort-projects"
                aria-pressed={alpha}
                onClick={() => setAlpha(!alpha)}
                title={fr ? "Tri alphabétique" : "Sort alphabetically"}
              >
                A–Z
              </button>
            </div>
            <div className="repo-items" data-lenis-prevent>
              {ordered.map((r) => (
                <div key={r.name} className="repo-row">
                  <button data-repo={r.name} onClick={() => pick(r.name)}>
                    {view === 2 ? (
                      <Thumbnail repo={r}>
                        <Portrait lots={lots} name={r.name} />
                      </Thumbnail>
                    ) : (
                      <span className="repo-mini">
                        <Portrait lots={lots} name={r.name} />
                      </span>
                    )}
                    <span>
                      <strong>{titleOf(r)}</strong>
                      <small>
                        {r.language || kindOf(r)}
                        {r.stars > 0 && "　★ " + r.stars}
                      </small>
                      {view === 2 && <span className="repo-desc">{plainOf(r, lang)}</span>}
                    </span>
                    {view !== 2 && <span className="repo-desc">{plainOf(r, lang)}</span>}
                  </button>
                  {star(r.name)}
                </div>
              ))}
              {!ordered.length && (
                <EmptyResults
                  kind="projects"
                  saved={emptySaved}
                  reset={() => {
                    setQuery("");
                    if (category !== "saved" || emptySaved) {
                      setCategory("");
                      if (view === 3) setView(1);
                    }
                  }}
                />
              )}
            </div>
            <a className="repo-profile" target="_blank" rel="noopener noreferrer" href={SOCIALS.github}>
              <i /> Elliot Moreau <Out />
            </a>
          </div>
        )}
      </div>
    </AppWindow>
  );
}
