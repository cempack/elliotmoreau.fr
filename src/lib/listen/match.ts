import "server-only";
import { unstable_cache } from "next/cache";
import { best, seconds, songId, videoId, type Video, type Wanted } from "./score";
import { getDayTracks, getSpotifyStatus, getBeat } from "../spotify";
import { FIXTURE_SPOTIFY, fixtureDay } from "../fixtures";
import { sampleAllowed } from "../deploy";

/**
 * From a song Elliot played to its official video, on the server.
 *
 * With YOUTUBE_API_KEY it asks YouTube itself (search.list, then videos.list
 * for lengths and whether other sites may show it): 100 searches a day, and
 * an answer is kept four weeks (YouTube allows 30 days). Without a key it
 * looks in two open databases where people have written the video down,
 * Wikidata and MusicBrainz, and has YouTube's public oEmbed say whether it
 * can be shown. That knows the well-known songs only.
 */
export type Pick = { id: string; /** its length, when known */ seconds?: number };
type Song = Wanted & { isrc?: string; song: string };

const DAY = 86_400_000;
const AGENT = { "User-Agent": "turntable/1.0" };

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`${new URL(url).host}: ${res.status}`);
  return (await res.json()) as T;
}

/* ── YouTube's own catalogue ── */
const key = () => process.env.YOUTUBE_API_KEY?.trim() || "";
type Listed = { id: string; snippet?: { title?: string; channelTitle?: string }; contentDetails?: { duration?: string; contentRating?: { ytRating?: string } }; status?: { embeddable?: boolean; privacyStatus?: string } };

/** title, length and permissions of up to 50 videos; only those that may play here */
async function details(ids: string[]): Promise<Video[]> {
  if (!ids.length) return [];
  const q = new URLSearchParams({ part: "snippet,contentDetails,status", id: ids.join(","), key: key() });
  const { items = [] } = await json<{ items?: Listed[] }>(`https://www.googleapis.com/youtube/v3/videos?${q}`);
  return items
    .filter((v) => v.status?.embeddable !== false && v.status?.privacyStatus !== "private" && v.contentDetails?.contentRating?.ytRating !== "ytAgeRestricted")
    .map((v) => ({ id: v.id, title: v.snippet?.title ?? "", channel: v.snippet?.channelTitle ?? "", seconds: seconds(v.contentDetails?.duration) }));
}

async function search(w: Song): Promise<Video[]> {
  const q = new URLSearchParams({ part: "id", type: "video", videoEmbeddable: "true", maxResults: "12", q: `${w.artist.split(",")[0]} ${w.title}`, key: key() });
  const { items = [] } = await json<{ items?: { id?: { videoId?: string } }[] }>(`https://www.googleapis.com/youtube/v3/search?${q}`);
  return details(items.flatMap((i) => i.id?.videoId ?? []));
}

/* ── the open databases ── */
const quoted = (s: string) => JSON.stringify(s.replace(/[\r\n]/g, " "));

/** Wikidata: by the song's number on Spotify, the recording's own number, or its name and who plays it */
async function wikidata(w: Song): Promise<string[]> {
  const lead = w.artist.split(",")[0].trim();
  const query = `SELECT DISTINCT ?v WHERE {
    { ?s wdt:P2207 ${quoted(w.song)} } ${w.isrc ? `UNION { ?s wdt:P1243 ${quoted(w.isrc)} }` : ""}
    UNION { VALUES ?t { ${quoted(w.title)}@en ${quoted(w.title)}@fr } VALUES ?a { ${quoted(lead)}@en ${quoted(lead)}@fr } ?s rdfs:label ?t; wdt:P175 ?p. ?p rdfs:label ?a. }
    ?s wdt:P1651 ?v. } LIMIT 6`;
  const r = await json<{ results: { bindings: { v: { value: string } }[] } }>(`https://query.wikidata.org/sparql?${new URLSearchParams({ format: "json", query })}`, { headers: AGENT });
  return r.results.bindings.map((b) => b.v.value);
}

/** MusicBrainz: the addresses filed under the recording */
async function musicbrainz(w: Song): Promise<string[]> {
  if (!w.isrc) return [];
  type Rel = { url?: { resource?: string } };
  const r = await json<{ recordings?: { relations?: Rel[] }[] }>(`https://musicbrainz.org/ws/2/isrc/${encodeURIComponent(w.isrc)}?inc=url-rels&fmt=json`, { headers: AGENT });
  return (r.recordings ?? []).flatMap((x) => x.relations ?? []).flatMap((x) => videoId(x.url?.resource ?? "") ?? []);
}

/** YouTube says by itself whether a video is there and may be shown elsewhere */
async function shown(id: string): Promise<Video | null> {
  try {
    const url = `https://www.youtube.com/oembed?${new URLSearchParams({ format: "json", url: `https://www.youtube.com/watch?v=${id}` })}`;
    const v = await json<{ title: string; author_name: string }>(url);
    return { id, title: v.title, channel: v.author_name };
  } catch {
    return null;
  }
}

async function open(w: Song): Promise<Video[]> {
  const got = await Promise.allSettled([wikidata(w), musicbrainz(w)]);
  // neither answered: that says nothing about the song, so it isn't remembered
  if (got.every((g) => g.status === "rejected")) throw new Error("no database answered");
  const ids = [...new Set(got.flatMap((g) => (g.status === "fulfilled" ? g.value : [])))].slice(0, 6);
  if (key()) return details(ids);
  return (await Promise.all(ids.map(shown))).filter((v) => v !== null);
}

/* ── one answer per song ── */
const look = unstable_cache(
  async (w: Song, _keyed: boolean, _day: number): Promise<{ picks: Pick[]; at: number }> => {
    void _keyed;
    void _day;
    let found = key() ? best(w, await search(w).catch(() => [])) : [];
    if (!found.length) found = best(w, await open(w));
    return { picks: found.map(({ id, seconds }) => ({ id, seconds })), at: Date.now() };
  },
  ["listen-match-v1"],
  { revalidate: 28 * 86_400 }
);

export async function match(w: Song): Promise<Pick[]> {
  const keyed = !!key();
  const first = await look(w, keyed, 0);
  // not there yet: worth another look once a day
  if (first.picks.length || Date.now() - first.at < DAY) return first.picks;
  return (await look(w, keyed, Math.floor(Date.now() / DAY))).picks;
}

/** only what Elliot has just played can be asked for: nobody else gets to spend the day's searches */
export async function playedSong(id: string): Promise<Song | null> {
  const [status, day, beat] = await Promise.all([getSpotifyStatus().catch(() => null), getDayTracks().catch(() => null), getBeat().catch(() => null)]);
  const sample = sampleAllowed() && !status;
  const known = [beat?.track, status?.now, status?.recent, ...(day ?? []), ...(sample ? [FIXTURE_SPOTIFY.now, ...fixtureDay().tracks] : [])];
  const t = known.find((k) => songId(k?.url) === id);
  return t ? { song: id, title: t.title, artist: t.artist, durationMs: t.durationMs || undefined, isrc: t.isrc } : null;
}
