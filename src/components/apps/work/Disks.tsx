"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import type { RepoInfo } from "@/lib/github";
import { Floppy } from "./Floppy";
import { Icon } from "./icons";
import { kindOf, plainOf, titleOf } from "./kind";
import { Languages } from "./Languages";
import { fmt, plural } from "./model";

/** Every project as a disk in its box. */
export function Disks({ repos, pick, language, filter }: { repos: RepoInfo[]; pick: (name: string) => void; language: string; filter: (l: string) => void }) {
  const { t, lang } = useI18n();
  const w = t.work;
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const words = plain(query).split(/\s+/).filter(Boolean);
    return repos.filter((r) => {
      if (language && r.language !== language) return false;
      const text = plain([titleOf(r), r.name, r.language, plainOf(r, lang), w.kinds[kindOf(r)].group].join(" "));
      return words.every((x) => text.includes(x));
    });
  }, [repos, language, query, lang, w.kinds]);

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
    <div className="disks" data-lenis-prevent>
      <header>
        <p className="pc-line">{plural(lang, repos.length, w.disksOne, w.disksOther)}</p>
        {repos.length > 6 && (
          <label className="pc-field">
            <Icon name="find" />
            <input type="search" enterKeyHint="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={w.search} aria-label={w.search} />
          </label>
        )}
      </header>
      <Languages repos={repos} value={language} onChange={filter} />
      {shown.length ? (
        <ul className="disks-box" onKeyDown={onKey}>
          {shown.map((r) => (
            <li key={r.name}>
              <button type="button" data-repo={r.name} onClick={() => pick(r.name)} aria-label={fmt(w.openNamed, { title: titleOf(r) })} title={plainOf(r, lang)}>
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
    </div>
  );
}
