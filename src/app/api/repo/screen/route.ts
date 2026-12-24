import { projectMedia } from "@/lib/data";
import { sameScreen } from "@/lib/repoMedia";
import { fetchPublic } from "@/server/projects/fetch";

// Request a specific public screenshot listed in the README, or the picture of the project's own page. The client never supplies
// a URL, and no credentials travel to the raw file host.
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const name = params.get("name") ?? "";
  const path = params.get("file");
  const missing = () => new Response(null, { status: 404 });
  if (!/^[\w.-]{1,100}$/.test(name) || !path || path.length > 1024) return missing();
  const shot = (await projectMedia(name))?.pictures.find((url) => sameScreen(new URL(url).pathname, path));
  if (!shot) return missing();
  try {
    // next/image caches the resized result. Original screenshots often exceed
    // the Next.js data cache limit and should stream directly to the optimizer.
    const file = await fetchPublic(shot, {
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
    if (!file) return missing();
    const type = file.headers.get("content-type")?.split(";")[0] ?? "";
    if (
      !file.ok ||
      !/^image\/(?:png|webp|jpeg|gif|avif)$/.test(type) ||
      Number(file.headers.get("content-length")) > 10_000_000
    ) {
      await file.body?.cancel();
      return missing();
    }
    return new Response(file.body, {
      headers: {
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=900, s-maxage=1800",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
