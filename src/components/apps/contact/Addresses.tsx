"use client";

import { useI18n } from "@/i18n/client";
import { ORDER, profilesOf } from "./Elsewhere";

/** Elliot's other addresses, typed on a sheet of their own: a name, a row of dots, where to find it. */
export function Addresses() {
  const { t } = useI18n();
  const c = t.contact;
  const all = profilesOf(c);
  return (
    <div className="tw-list">
      <h2>{c.elsewhereTitle}</h2>
      <ul aria-label={c.elsewhereLabel}>
        {ORDER.map((id) => {
          const p = all[id];
          return (
            <li key={id}>
              <a href={p.href} target="_blank" rel={p.rel ?? "noopener noreferrer"} aria-label={`${p.name}, ${p.handle}. ${p.note} ${c.opensNewTab}`}>
                <b>{p.name}</b>
                <i aria-hidden />
                <span>{p.handle}</span>
                <small>{p.note}</small>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
