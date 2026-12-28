"use client";

import { groups, normalizeFp } from "./pgp";

/** per group: "ok" up to the first mismatch as it's typed, "bad" for a typed group that differs */
export function groupMatches(fp: string, value: string) {
  const q = normalizeFp(value);
  const gs = groups(fp);
  let broken = false;
  return gs.map((g, i) => {
    const typed = q.slice(i * 4, i * 4 + 4);
    if (broken || !typed) return null;
    if (!g.startsWith(typed)) {
      broken = true;
      return typed.length === 4 || q.length > (i + 1) * 4 ? ("bad" as const) : null;
    }
    return typed.length === 4 ? ("ok" as const) : null;
  });
}
