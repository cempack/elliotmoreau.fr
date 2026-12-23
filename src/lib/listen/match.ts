import "server-only";
import { best, core, seconds, videoId, type Video, type Wanted } from "./score";

/**
 * From a song Elliot played to its official video, on the server. This only
 * looks; src/server/listen does it ahead of time and keeps the answers.
 *
 * With YOUTUBE_API_KEY it asks YouTube itself (search.list, then videos.list
 * for lengths and whether other sites may show it): 100 searches a day.
 * Without a key it looks in two open databases where people have written the
 * video down, Wikidata and MusicBrainz, and has YouTube's public oEmbed say
 * whether it can be shown. That knows the well-known songs only.
 */
export type Pick = { id: string; /** its length, when known */ seconds?: number };
export type Song = Wanted & { isrc?: string; song: string };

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

/** MusicBrainz answers one question a second, whoever asks; the others wait in line */
let line: Promise<unknown> = Promise.resolve();
function brainz<T>(path: string): Promise<T> {
  const ask = () => json<T>(`https://musicbrainz.org/ws/2/${path}`, { headers: AGENT });
  // it is often busy for a moment
  const turn = line.then(() => ask().catch(() => new Promise((next) => setTimeout(next, 2500)).then(ask)));
  line = turn.catch(() => {}).then(() => new Promise((next) => setTimeout(next, 1100)));
  return turn;
}
type Rel = { url?: { resource?: string } };
type Recording = { id: string; title?: string; length?: number | null; relations?: Rel[] };
const filed = (list: Recording[] | undefined) => (list ?? []).flatMap((x) => x.relations ?? []).flatMap((x) => videoId(x.url?.resource ?? "") ?? []);

/** MusicBrainz: the addresses filed under the recording */
const musicbrainz = async (w: Song) => (w.isrc ? filed((await brainz<{ recordings?: Recording[] }>(`isrc/${encodeURIComponent(w.isrc)}?inc=url-rels&fmt=json`)).recordings) : []);

/** and under the same recording as it's filed for other records and countries: slower, so only when there's time */
async function elsewhere(w: Song): Promise<string[]> {
  const q = `recording:${quoted(core(w.title))} AND artist:${quoted(w.artist.split(",")[0].trim())}`;
  const { recordings = [] } = await brainz<{ recordings?: Recording[] }>(`recording?${new URLSearchParams({ query: q, limit: "25", fmt: "json" })}`);
  const same = recordings.filter((r) => core(r.title ?? "") === core(w.title) && (!w.durationMs || !r.length || Math.abs(r.length - w.durationMs) < 6000)).slice(0, 6);
  const ids: string[] = [];
  for (const r of same) {
    ids.push(...filed([await brainz<Recording>(`recording/${r.id}?inc=url-rels&fmt=json`)]));
    if (ids.length) break;
  }
  return ids;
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

/** `sure`: everyone who could know has answered, so an empty hand means there is none */
export type Found = { picks: Pick[]; sure: boolean };

/** `patient`: nobody is waiting for the answer, so every way is tried */
export async function find(w: Song, patient = false): Promise<Found> {
  let sure = true;
  const ask = <T>(p: Promise<T[]>) => p.catch(() => ((sure = false), [] as T[]));
  const chosen = (videos: Video[]) => best(w, videos).map(({ id, seconds }) => ({ id, seconds }));
  if (key()) {
    const picks = chosen(await ask(search(w)));
    if (picks.length) return { picks, sure };
  }
  const judged = async (ids: string[]) => {
    const some = [...new Set(ids)].slice(0, 6);
    return chosen(key() ? await ask(details(some)) : (await Promise.all(some.map(shown))).filter((v) => v !== null));
  };
  let picks = await judged((await Promise.all([ask(wikidata(w)), ask(musicbrainz(w))])).flat());
  if (!picks.length && patient) picks = await judged(await ask(elsewhere(w)));
  return { picks, sure };
}
