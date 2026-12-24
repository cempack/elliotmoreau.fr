import "server-only";
import { pick, query, type Listed, type Wanted } from "./score";

/**
 * From a song Elliot played to thirty seconds of it: the extract Apple gives
 * with each song of its public catalogue (iTunes Search API, no key). Its
 * terms, https://performance-partners.apple.com/search-api: played from their
 * address and never kept, next to a link to the song with their badge, and
 * with "provided courtesy of iTunes" (Groove.tsx). About twenty questions a
 * minute are answered.
 */
export type Extract = { /** the extract */ src: string; /** the song's page */ page: string };
export type Song = Wanted & { song: string };
/** `sure`: everyone has answered, so nothing found means there is nothing */
export type Found = { extract: Extract | null; sure: boolean };

const SHOPS = ["FR", "US"];
const APART = 3300;
const AFTER_A_NO = 60_000;

let line: Promise<unknown> = Promise.resolve();
let rested = 0;
function ask(term: string, country: string): Promise<Listed[]> {
  const turn = line.then(async () => {
    const wait = rested - Date.now();
    if (wait > 0) await new Promise((next) => setTimeout(next, wait));
    rested = Date.now() + APART;
    const res = await fetch(`https://itunes.apple.com/search?${new URLSearchParams({ term, country, media: "music", entity: "song", limit: "50" })}`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) {
      rested = Date.now() + AFTER_A_NO;
      throw new Error(`itunes: ${res.status}`);
    }
    return ((await res.json()) as { results?: Listed[] }).results ?? [];
  });
  line = turn.catch(() => {});
  return turn;
}

/** only what a page may safely link to and play */
const from = (host: RegExp, url = "") => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && host.test(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
};

export async function find(w: Song): Promise<Found> {
  if (!w.durationMs) return { extract: null, sure: true };
  let sure = true;
  for (const shop of SHOPS) {
    const list = await ask(query(w), shop).catch(() => ((sure = false), [] as Listed[]));
    const it = pick(w, list);
    const src = from(/(^|\.)itunes\.apple\.com$/, it?.previewUrl);
    const page = from(/(^|\.)(music|itunes)\.apple\.com$/, it?.trackViewUrl);
    if (src && page) return { extract: { src, page }, sure: true };
  }
  return { extract: null, sure };
}
