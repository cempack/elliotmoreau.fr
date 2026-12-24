import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { projectMedia } from "@/lib/data";
import { filmOf } from "@/server/projects/films";

/**
 * GET /api/repo/film?name=<project>: its video, or its GIF laid out frame by
 * frame with the way to read it in X-Reel. The browser names a project, never
 * an address. Safari plays nothing it can't ask for in ranges; Next leaves
 * Content-Length out, and Cloudflare can't cut a file of unknown length into
 * them, so the address has no extension, which has it pass each one on.
 */
export async function GET(req: Request) {
  const name = new URL(req.url).searchParams.get("name") ?? "";
  const media = /^[\w.-]{1,100}$/.test(name) ? await projectMedia(name) : null;
  const film = media?.film && (await filmOf(name, media.film));
  if (!film) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const etag = `"${film.tag}"`;
  const headers = new Headers({
    "Content-Type": film.type,
    "Accept-Ranges": "bytes",
    ETag: etag,
    "Cache-Control": "private, max-age=86400",
    ...(film.reel ? { "X-Reel": JSON.stringify(film.reel) } : {}),
  });
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });

  let [from, to] = [0, film.size - 1];
  const asked = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  const same = req.headers.get("if-range");
  const part = !!asked && (asked[1] || asked[2]) !== "" && (!same || same === etag);
  if (part) {
    if (asked[1]) [from, to] = [Number(asked[1]), asked[2] ? Math.min(Number(asked[2]), to) : to];
    else from = Math.max(0, film.size - Number(asked[2]));
    if (from > to) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${film.size}` } });
    headers.set("Content-Range", `bytes ${from}-${to}/${film.size}`);
  }
  const body = Readable.toWeb(createReadStream(film.file, { start: from, end: to })) as ReadableStream;
  return new Response(body, { status: part ? 206 : 200, headers });
}
