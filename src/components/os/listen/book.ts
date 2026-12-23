import type { Extract } from "@/lib/listen/find";
import { songId } from "@/lib/listen/score";

/** Which songs can be heard here, and where their extracts are: our server's list, read once and again when songs have come on since. */
let book: Record<string, Extract | null> = {};
let reading: Promise<void> | null = null;

export const readBook = () =>
  (reading ??= fetch("/api/listen/match")
    .then(async (r) => {
      if (!r.ok) throw new Error(`match: ${r.status}`);
      book = { ...book, ...((await r.json()) as { songs: Record<string, Extract | null> }).songs };
      window.setTimeout(() => (reading = null), 90_000);
    })
    .catch(() => {
      reading = null;
    }));

/** the song's extract; null when there is none, undefined while nobody knows */
export const inBook = (url: string | undefined): Extract | null | undefined => {
  const id = songId(url);
  return id ? book[id] : null;
};

const asked = new Map<string, Promise<void>>();
/** a song that isn't in the list yet: have it looked up */
export function lookUp(url: string): Promise<void> {
  const id = songId(url);
  if (!id || book[id] !== undefined) return Promise.resolve();
  const have = asked.get(id);
  if (have) return have;
  const ask = fetch(`/api/listen/match?song=${id}`, { signal: AbortSignal.timeout(25_000) })
    .then(async (r) => {
      if (r.ok) book[id] = ((await r.json()) as { extract: Extract | null }).extract;
    })
    .catch(() => {})
    // a "no" may only have been a bad moment
    .finally(() => window.setTimeout(() => asked.delete(id), 60_000));
  asked.set(id, ask);
  return ask;
}
