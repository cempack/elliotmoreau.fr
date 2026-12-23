"use client";

import { useMemo } from "react";
import { useI18n } from "@/i18n/client";
import type { RepoInfo } from "@/lib/github";
import { useSound } from "@/lib/sound";
import { colour } from "./skyline";

/** The languages with their colours: it reads as the key to the disks and the roofs, and picks one out. */
export function Languages({ repos, value, onChange }: { repos: RepoInfo[]; value: string; onChange: (l: string) => void }) {
  const w = useI18n().t.work;
  const { blip } = useSound();
  const list = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of repos) if (r.language) n.set(r.language, (n.get(r.language) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).map(([l]) => l);
  }, [repos]);
  if (list.length < 2) return null;
  return (
    <div className="pc-langs" role="group" aria-label={w.languages} data-lenis-prevent>
      {["", ...list].map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={l === value}
          onClick={() => {
            blip("select");
            onChange(l === value ? "" : l);
          }}
        >
          {l && <i style={{ background: colour(l) }} />}
          {l || w.all}
        </button>
      ))}
    </div>
  );
}
