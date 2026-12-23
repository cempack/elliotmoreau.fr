import { NextResponse, type NextRequest } from "next/server";
import { match, playedSong } from "@/lib/listen/match";

/** `?song=<Spotify track id>`: the videos that are this song, best first; none when there isn't one */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("song") ?? "";
  if (!/^\w{10,40}$/.test(id)) return NextResponse.json({ picks: [] }, { status: 400 });
  const song = await playedSong(id).catch(() => null);
  if (!song) return NextResponse.json({ picks: [] }, { status: 404 });
  try {
    const picks = await match(song);
    return NextResponse.json({ picks }, { headers: { "Cache-Control": `public, max-age=${picks.length ? 3600 : 300}` } });
  } catch {
    // nobody could be asked: that isn't a no
    return NextResponse.json({ picks: [] }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
