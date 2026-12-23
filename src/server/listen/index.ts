import "server-only";
import { db } from "../db";
import { getLive } from "../content";
import { find, type Pick, type Song } from "@/lib/listen/match";
import { songId } from "@/lib/listen/score";
import { freshDay, getBeat, spotifyConfigured } from "@/lib/spotify";

/**
 * The site listens along with Elliot's player all the time, and looks up
 * where each song can be heard as soon as it comes on, so that a visitor who
 * presses Listen doesn't wait for a search. Every song is looked up once; the
 * answer is looked at again after four weeks (YouTube allows its data to be
 * kept for 30 days), and a song nobody knew is asked for again, less and less
 * often.
 */
const MIN = 60_000;
const DAY = 86_400_000;
const KEEP = 28 * DAY;

type Row = { song: string; picks: string; sure: number; tries: number; at: number };
export type Known = { picks: Pick[]; /** worth asking about again by now */ stale: boolean };

export function known(song: string): Known | null {
  const r = db().prepare(`SELECT * FROM listen_songs WHERE song = ?`).get(song) as Row | undefined;
  if (!r) return null;
  const picks = JSON.parse(r.picks) as Pick[];
  const again = picks.length ? KEEP : r.sure ? Math.min(7, r.tries) * DAY : Math.min(6 * 60, 4 ** r.tries) * MIN;
  return { picks, stale: Date.now() - r.at > again };
}

/** everything there is to hear, by song: one answer for the whole crate */
export function everything(): Record<string, string[]> {
  const rows = db().prepare(`SELECT song, picks FROM listen_songs WHERE sure = 1 OR picks <> '[]' ORDER BY at DESC LIMIT 300`).all() as Row[];
  return Object.fromEntries(rows.map((r) => [r.song, (JSON.parse(r.picks) as Pick[]).map((p) => p.id)]));
}

const going = new Map<string, Promise<Pick[]>>();
/** the videos that are this song, from the book or else looked up now */
export function match(w: Song, patient = false): Promise<Pick[]> {
  const have = known(w.song);
  if (have && !have.stale) return Promise.resolve(have.picks);
  const asked = going.get(w.song);
  if (asked) return asked;
  const look = find(w, patient)
    .then(({ picks, sure }) => {
      // no answer at all doesn't undo the one from before
      if (!picks.length && !sure && have?.picks.length) return have.picks;
      const d = db();
      const tries = picks.length ? 0 : ((d.prepare(`SELECT tries FROM listen_songs WHERE song = ?`).get(w.song) as Row | undefined)?.tries ?? 0) + 1;
      d.prepare(`INSERT INTO listen_songs (song, picks, sure, tries, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (song) DO UPDATE SET picks = excluded.picks, sure = excluded.sure, tries = excluded.tries, at = excluded.at`).run(w.song, JSON.stringify(picks), sure ? 1 : 0, tries, Date.now());
      return picks;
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
    await match({ song, title: t.title, artist: t.artist, durationMs: t.durationMs || undefined, isrc: t.isrc }, true).catch(() => null);
  }
  db().prepare(`DELETE FROM listen_songs WHERE at < ?`).run(Date.now() - 30 * DAY);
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
