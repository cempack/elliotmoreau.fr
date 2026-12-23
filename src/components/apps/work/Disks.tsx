"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import type { RepoInfo } from "@/lib/github";
import { useSound } from "@/lib/sound";
import { Floppy } from "./Floppy";
import { Icon } from "./icons";
import { kindOf, plainOf, titleOf } from "./kind";
import { Languages } from "./Languages";
import { fmt, plural } from "./model";
import { colour } from "./skyline";

/** Every project as a disk in its box; the line at the foot of the screen finds one, once there are many. */
export function Disks({ repos, away, pick, language, filter }: { repos: RepoInfo[]; /** out of the box just now */ away: (string | undefined)[]; pick: (name: string) => void; language: string; filter: (l: string) => void }) {
  const { t, lang } = useI18n();
  const w = t.work;
  const { blip } = useSound();
  const [query, setQuery] = useState("");
  const [sorting, setSorting] = useState(false);
  const shown = useMemo(() => {
    const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const words = plain(query).split(/\s+/).filter(Boolean);
    return repos.filter((r) => {
      if (language && r.language !== language) return false;
      const text = plain([titleOf(r), r.name, r.language, plainOf(r, lang), w.kinds[kindOf(r)].group].join(" "));
      return words.every((x) => text.includes(x));
    });
  }, [repos, language, query, lang, w.kinds]);
  const languages = useMemo(() => [...new Set(repos.map((r) => r.language).filter(Boolean))], [repos]);

  // the arrows walk the box row by row
  const onKey = (e: React.KeyboardEvent<HTMLElement>) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key) || e.metaKey || e.ctrlKey || e.altKey) return;
    const list = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("button[data-repo]"));
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    const across = Math.max(1, list.findIndex((b) => b.offsetTop > list[0].offsetTop));
    const to = i + { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across, ArrowUp: -across }[e.key as "ArrowUp"];
    list[to]?.focus();
  };

  return (
    <div className="disks">
      <div className="disks-all" data-lenis-prevent>
        {shown.length ? (
          <ul className="disks-box" onKeyDown={onKey}>
            {shown.map((r) => (
              <li key={r.name}>
                <button type="button" data-repo={r.name} data-away={away.includes(r.name) || undefined} onClick={() => pick(r.name)} aria-label={fmt(w.openNamed, { title: titleOf(r) })} title={plainOf(r, lang)}>
                  <Floppy repo={r} note={w.kinds[kindOf(r)].one} about={plainOf(r, lang)} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="pc-none">
            <p role="status">{w.none}</p>
            <button
              type="button"
              className="pc-key"
              onClick={() => {
                setQuery("");
                filter("");
              }}
            >
              {w.showAll}
            </button>
          </div>
        )}
        {shown.length > 0 && <p className="pc-line">{shown.length < repos.length ? plural(lang, shown.length, w.foundOne, w.foundOther) : plural(lang, repos.length, w.disksOne, w.disksOther)}</p>}
      </div>
      {repos.length > 6 && (
        <footer data-sorting={sorting || undefined}>
          <label className="pc-field">
            <Icon name="find" />
            <input
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key !== "Escape" || !query) return;
                e.preventDefault();
                e.stopPropagation();
                setQuery("");
              }}
              placeholder={w.search}
              aria-label={w.search}
            />
          </label>
          {languages.length > 1 && (
            <>
              <button
                type="button"
                className="disks-sort"
                aria-expanded={sorting}
                aria-label={language ? `${w.languages}: ${language}` : w.languages}
                onClick={() => {
                  blip("select");
                  setSorting(!sorting);
                }}
              >
                {(language ? [language] : languages.slice(0, 4)).map((l) => (
                  <i key={l} style={{ background: colour(l) }} />
                ))}
                {language && <span>{language}</span>}
                <Icon name={sorting ? "down" : "up"} />
              </button>
              <Languages repos={repos} value={language} onChange={filter} />
            </>
          )}
        </footer>
      )}
    </div>
  );
}
