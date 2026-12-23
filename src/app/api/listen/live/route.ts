import { NextResponse } from "next/server";
import { getBeat, spotifyConfigured, type Beat } from "@/lib/spotify";
import { getLive, markContent } from "@/server/content";
import { sampleAllowed } from "@/lib/deploy";
import { FIXTURE_SPOTIFY } from "@/lib/fixtures";

export const dynamic = "force-dynamic";

/** on a workbench without Spotify, the sample song goes round and round */
function sample(): Beat {
  const track = FIXTURE_SPOTIFY.now!;
  const at = Date.now();
  return { track: { ...track, progressMs: at % track.durationMs }, playing: true, at };
}

/**
 * What Elliot hears, to the second. `clock` is this server's time as the
 * answer leaves, so the visitor's own clock may be wrong.
 */
export async function GET() {
  await markContent();
  const off = !getLive().showSpotify || (!spotifyConfigured() && !sampleAllowed());
  const beat = off ? null : spotifyConfigured() ? await getBeat() : sample();
  if (!beat) return NextResponse.json({ disabled: true }, { headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ ...beat, clock: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}
