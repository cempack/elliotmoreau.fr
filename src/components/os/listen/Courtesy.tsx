"use client";

import { useI18n } from "@/i18n/client";
import "./courtesy.css";

/** What Apple asks for beside an extract: its badge, to the song's own page, and a word of thanks. */
export function Courtesy({ page }: { page: string }) {
  const { lang, t } = useI18n();
  const l = t.shell.listen;
  return (
    <p className="courtesy">
      <a href={page} target="_blank" rel="noopener noreferrer" aria-label={l.onApple}>
        {/* the badge as Apple draws it, which may not be redrawn */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/badges/apple-music-${lang}.svg`} width={110} height={32} alt="" />
      </a>
      <span>{l.courtesy}</span>
    </p>
  );
}
