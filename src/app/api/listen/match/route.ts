import { NextResponse, type NextRequest } from "next/server";
import { sampleAllowed } from "@/lib/deploy";
import { FIXTURE_SPOTIFY, fixtureDay } from "@/lib/fixtures";
import type { Song } from "@/lib/listen/find";
import { songId } from "@/lib/listen/score";
import { getBeat, getDayTracks, getSpotifyStatus } from "@/lib/spotify";
import { everything, known, match } from "@/server/listen";

export const dynamic = "force-dynamic";

/** only what Elliot has just played can be asked for: nobody else gets to spend the catalogue's patience */
async function played(id: string): Promise<Song | null> {
  const [status, day, beat] = await Promise.all([getSpotifyStatus().catch(() => null), getDayTracks().catch(() => null), getBeat().catch(() => null)]);
  const sample = sampleAllowed() && !status;
  const t = [beat?.track, status?.now, status?.recent, ...(day ?? []), ...(sample ? [FIXTURE_SPOTIFY.now, ...fixtureDay().tracks] : [])].find((k) => songId(k?.url) === id);
  return t ? { song: id, title: t.title, artist: t.artist, album: "album" in t ? t.album : undefined, durationMs: t.durationMs || undefined } : null;
}

/**
 * Without a question, all the songs that were looked up: { songs: { <Spotify
 * track id>: { src, page } } }, null for one that can't be heard here.
 * `?song=<id>`: the extract of that one, looked up if need be.
 */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("song");
  if (id === null) return NextResponse.json({ songs: everything() }, { headers: { "Cache-Control": "public, max-age=60" } });
  if (!/^\w{10,40}$/.test(id)) return NextResponse.json({ extract: null }, { status: 400 });
  const have = known(id);
  if (have?.extract) return NextResponse.json({ extract: have.extract }, { headers: { "Cache-Control": "public, max-age=3600" } });
  const song = await played(id).catch(() => null);
  if (!song) return NextResponse.json({ extract: null }, { status: 404 });
  const extract = await match(song).catch(() => null);
  return NextResponse.json({ extract }, { headers: { "Cache-Control": extract ? "public, max-age=3600" : "no-store" } });
}
