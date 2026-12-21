import "server-only";
import { unstable_cache } from "next/cache";
// Server-only Spotify helper: refresh-token flow, short cache.

const TOKEN_URL = "https://accounts.spotify.com/api/token";
const API = "https://api.spotify.com/v1";

let tokenCache: { access: string; expiresAt: number } | null = null;

export function spotifyConfigured() {
  return Boolean(
    process.env.SPOTIFY_CLIENT_ID &&
      process.env.SPOTIFY_CLIENT_SECRET &&
      process.env.SPOTIFY_REFRESH_TOKEN
  );
}

async function accessToken(): Promise<string | null> {
  if (!spotifyConfigured()) return null;
  if (tokenCache && Date.now() < tokenCache.expiresAt - 60_000) return tokenCache.access;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization:
        "Basic " +
        Buffer.from(
          `${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`
        ).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: process.env.SPOTIFY_REFRESH_TOKEN as string,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return null;
  tokenCache = {
    access: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  };
  return tokenCache.access;
}

async function sp<T>(path: string): Promise<{ status: number; json: T | null }> {
  const token = await accessToken();
  if (!token) return { status: 401, json: null };
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 204) return { status: 204, json: null };
  if (!res.ok) return { status: res.status, json: null };
  return { status: 200, json: (await res.json()) as T };
}

type SpImage = { url?: string; width?: number | null };

/**
 * The smallest of Spotify's renditions (640/300/64 for albums, 640/320/160
 * for artists) that still covers `min` device pixels.
 */
function pick(images: SpImage[] | undefined, min: number) {
  const ok = (images ?? []).filter((i) => i.url);
  const fits = ok.filter((i) => (i.width ?? 0) >= min).sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return (fits[0] ?? ok[0])?.url ?? "";
}

type SpTrack = {
  name?: string;
  artists?: { name?: string }[];
  album?: { name?: string; images?: SpImage[] };
  external_urls?: { spotify?: string };
  duration_ms?: number;
};
type SpNow = { is_playing?: boolean; progress_ms?: number; item?: SpTrack | null };
type SpRecent = { items?: { track?: SpTrack; played_at?: string }[] };
type SpArtists = { items?: { name?: string; images?: SpImage[]; external_urls?: { spotify?: string } }[] };

export type TrackInfo = {
  title: string;
  artist: string;
  album: string;
  image: string;
  cover?: string;
  url: string;
  progressMs: number;
  durationMs: number;
  playedAt?: string;
};

function toTrack(t: SpTrack | undefined, extra?: Partial<TrackInfo>): TrackInfo | null {
  if (!t?.name) return null;
  return {
    title: t.name,
    artist: (t.artists ?? []).map((a) => a.name).filter(Boolean).join(", "),
    album: t.album?.name ?? "",
    cover: pick(t.album?.images, 640),
    image: pick(t.album?.images, 300),
    url: t.external_urls?.spotify ?? "",
    progressMs: 0,
    durationMs: t.duration_ms ?? 0,
    ...extra,
  };
}

export type SpotifyStatus = {
  now: (TrackInfo & { playing: boolean }) | null;
  recent: TrackInfo | null;
  artists: { name: string; image: string; url: string }[];
};

async function fetchStatus(): Promise<SpotifyStatus | null> {
  const [nowRes, recentRes, artistsRes] = await Promise.all([
    sp<SpNow>("/me/player/currently-playing"),
    sp<SpRecent>("/me/player/recently-played?limit=1"),
    sp<SpArtists>("/me/top/artists?limit=6&time_range=medium_term"),
  ]);
  if (nowRes.status === 401 || recentRes.status === 401 || artistsRes.status === 401) return null;

  let now: SpotifyStatus["now"] = null;
  if (nowRes.json?.item) {
    const track = toTrack(nowRes.json.item, {
      progressMs: nowRes.json.progress_ms ?? 0,
    });
    if (track) now = { ...track, playing: nowRes.json.is_playing !== false };
  }
  const recentItem = recentRes.json?.items?.[0];
  const recent = toTrack(recentItem?.track, { playedAt: recentItem?.played_at });
  const artists = (artistsRes.json?.items ?? [])
    .filter((a) => a.name)
    .slice(0, 5)
    .map((a) => ({
      name: a.name as string,
      // crate sleeves reach 136 CSS px on a wide phone
      image: pick(a.images, 272),
      url: a.external_urls?.spotify ?? "",
    }));
  return { now, recent, artists };
}

const cachedStatus = unstable_cache(fetchStatus, ["spotify-status-v2"], { revalidate: 30, tags: ["spotify"] });

/**
 * What's playing, the last track and the top artists, shared for 30 s
 * across every request. Uncached fetches here made every page that shows
 * music (all of them: the menu bar) render on demand instead of from the
 * static cache, and called Spotify four times per visit. The client still
 * polls /api/spotify/status for the live state.
 */
export async function getSpotifyStatus(): Promise<SpotifyStatus | null> {
  if (!spotifyConfigured()) return null;
  return cachedStatus();
}

export type DayTrack = Pick<TrackInfo, "title" | "artist" | "image" | "url" | "cover"> & { at: string; album?: string; durationMs?: number };

async function fetchDay(): Promise<DayTrack[] | null> {
  const res = await sp<SpRecent>("/me/player/recently-played?limit=50");
  if (res.status === 401 || !res.json) return null;
  return (res.json.items ?? [])
    .filter((i) => i.track?.name && i.played_at)
    .map((i) => ({
      at: i.played_at as string,
      title: i.track!.name as string,
      artist: (i.track!.artists ?? []).map((a) => a.name).filter(Boolean).join(", "),
      album: i.track!.album?.name,
      durationMs: i.track!.duration_ms,
      cover: pick(i.track!.album?.images, 640),
      image: pick(i.track!.album?.images, 64),
      url: i.track!.external_urls?.spotify ?? "",
    }));
}

const cachedDay = unstable_cache(fetchDay, ["spotify-day-v2"], { revalidate: 120, tags: ["spotify"] });

/** The last 50 plays with their times (Spotify keeps no more), newest first: the /now page's day. */
export async function getDayTracks(): Promise<DayTrack[] | null> {
  if (!spotifyConfigured()) return null;
  return cachedDay();
}
