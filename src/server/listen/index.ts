import "server-only";
import { db } from "../db";
import { getLive } from "../content";
import { find, type Extract, type Song } from "@/lib/listen/find";
import { songId } from "@/lib/listen/score";
import { freshDay, getBeat, spotifyConfigured } from "@/lib/spotify";

/**
 * The site listens along with Elliot's player all the time, and looks up the
 * extract of each song as soon as it comes on, so that a visitor who presses
 * Listen hears it at once. Every song is looked up once; the answer is looked
 * at again after two weeks (addresses change), and a song nobody knew is
 * asked for again, less and less often.
 */
const MIN = 60_000;
const DAY = 86_400_000;
const KEEP = 14 * DAY;

type Row = { song: string; src: string; page: string; sure: number; tries: number; at: number };
const read = (r: Row): Extract | null => (r.src ? { src: r.src, page: r.page } : null);
export type Known = { extract: Extract | null; /** worth asking about again by now */ stale: boolean };

export function known(song: string): Known | null {
  const r = db().prepare(`SELECT * FROM listen_extracts WHERE song = ?`).get(song) as Row | undefined;
  if (!r) return null;
  const again = r.src ? KEEP : r.sure ? Math.min(7, r.tries) * DAY : Math.min(6 * 60, 4 ** r.tries) * MIN;
  return { extract: read(r), stale: Date.now() - r.at > again };
}

/** everything there is to hear, by song: one answer for the whole crate */
export function everything(): Record<string, Extract | null> {
  const rows = db().prepare(`SELECT * FROM listen_extracts WHERE sure = 1 OR src <> '' ORDER BY at DESC LIMIT 300`).all() as Row[];
  return Object.fromEntries(rows.map((r) => [r.song, read(r)]));
}

const going = new Map<string, Promise<Extract | null>>();
/** the extract of this song, from the book or else looked up now */
export function match(w: Song): Promise<Extract | null> {
  const have = known(w.song);
  if (have && !have.stale) return Promise.resolve(have.extract);
  const asked = going.get(w.song);
  if (asked) return asked;
  const look = find(w)
    .then(({ extract, sure }) => {
      // no answer at all doesn't undo the one from before
      if (!extract && !sure && have?.extract) return have.extract;
      const d = db();
      const tries = extract ? 0 : ((d.prepare(`SELECT tries FROM listen_extracts WHERE song = ?`).get(w.song) as Row | undefined)?.tries ?? 0) + 1;
      d.prepare(
        `INSERT INTO listen_extracts (song, src, page, sure, tries, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (song) DO UPDATE SET src = excluded.src, page = excluded.page, sure = excluded.sure, tries = excluded.tries, at = excluded.at`
      ).run(w.song, extract?.src ?? "", extract?.page ?? "", sure ? 1 : 0, tries, Date.now());
      return extract;
    })
    .finally(() => going.delete(w.song));
  going.set(w.song, look);
  return look;
}

/* ── listening along ── */
const EVERY = MIN;
/** the list of what was played is only asked for now and then: the song that's on is looked at every time */
const LIST = 10;

async function round(n: number) {
  if (!getLive().showSpotify) return;
  const beat = await getBeat().catch(() => null);
  const list = n % LIST === 0 ? await freshDay().catch(() => null) : null;
  for (const t of [beat?.track, ...(list ?? [])]) {
    const song = songId(t?.url);
    if (!t || !song || known(song)?.stale === false) continue;
    await match({ song, title: t.title, artist: t.artist, album: t.album, durationMs: t.durationMs || undefined }).catch(() => null);
  }
  db().prepare(`DELETE FROM listen_extracts WHERE at < ?`).run(Date.now() - 30 * DAY);
}

/** started with the server (src/server/boot.ts); without Spotify there's nothing to follow */
export function startListening() {
  if (!spotifyConfigured()) return;
  let n = 0;
  const go = async () => {
    await round(n++).catch((err) => console.error("[listen]", err));
    setTimeout(go, EVERY).unref();
  };
  setTimeout(go, 4000).unref();
}
