import { NextResponse, type NextRequest } from "next/server";
import { sampleAllowed } from "@/lib/deploy";
import { FIXTURE_SPOTIFY, fixtureDay } from "@/lib/fixtures";
import type { Song } from "@/lib/listen/match";
import { songId } from "@/lib/listen/score";
import { getBeat, getDayTracks, getSpotifyStatus } from "@/lib/spotify";
import { everything, known, match } from "@/server/listen";

export const dynamic = "force-dynamic";

/** only what Elliot has just played can be asked for: nobody else gets to spend the day's searches */
async function played(id: string): Promise<Song | null> {
  const [status, day, beat] = await Promise.all([getSpotifyStatus().catch(() => null), getDayTracks().catch(() => null), getBeat().catch(() => null)]);
  const sample = sampleAllowed() && !status;
  const t = [beat?.track, status?.now, status?.recent, ...(day ?? []), ...(sample ? [FIXTURE_SPOTIFY.now, ...fixtureDay().tracks] : [])].find((k) => songId(k?.url) === id);
  return t ? { song: id, title: t.title, artist: t.artist, durationMs: t.durationMs || undefined, isrc: t.isrc } : null;
}

/**
 * Without a question, all the songs whose videos are known: { songs: { <Spotify
 * track id>: [video ids] } }, an empty list for one that can't be heard here.
 * `?song=<id>`: the videos of that one, best first, looked up if need be.
 */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("song");
  if (id === null) return NextResponse.json({ songs: everything() }, { headers: { "Cache-Control": "public, max-age=60" } });
  if (!/^\w{10,40}$/.test(id)) return NextResponse.json({ picks: [] }, { status: 400 });
  const have = known(id);
  if (have?.picks.length) return NextResponse.json({ picks: have.picks }, { headers: { "Cache-Control": "public, max-age=3600" } });
  const song = await played(id).catch(() => null);
  if (!song) return NextResponse.json({ picks: [] }, { status: 404 });
  const picks = await match(song).catch(() => []);
  return NextResponse.json({ picks }, { headers: { "Cache-Control": picks.length ? "public, max-age=3600" : "no-store" } });
}
