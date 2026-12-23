"use client";

import { useI18n } from "@/i18n/client";
import { pxPath } from "@/lib/pxpath";
import { ORDER, profilesOf } from "./Elsewhere";

/** Elliot's other addresses, on a sheet of their own */
export function Addresses() {
  const { t } = useI18n();
  const c = t.contact;
  const all = profilesOf(c);
  return (
    <ul className="tw-list" aria-label={c.elsewhereLabel}>
      {ORDER.map((id) => {
        const p = all[id];
        return (
          <li key={id}>
            <a href={p.href} target="_blank" rel={p.rel ?? "noopener noreferrer"} aria-label={`${p.name}, ${p.handle} ${c.opensNewTab}`}>
              <svg viewBox="0 0 9 9" shapeRendering="crispEdges" fill="currentColor" aria-hidden>
                <path d={pxPath(p.mark.map(([x, y]) => ({ x, y })), 0.02)} />
              </svg>
              <b>{p.name}</b>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
