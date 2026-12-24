import { isShownRepo } from "@/lib/data";
import { getReadme } from "@/lib/github";
import { sameScreen } from "@/lib/repoMedia";

// Request a specific public screenshot listed in the README. The client never supplies
// a URL, and no credentials travel to the raw file host.
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const name = params.get("name") ?? "";
  const path = params.get("file");
  const missing = () => new Response(null, { status: 404 });
  if (!/^[\w.-]{1,100}$/.test(name) || !path || path.length > 1024 || !(await isShownRepo(name))) return missing();
  const shot = (await getReadme(name))?.images.find((i) => sameScreen(new URL(i.url).pathname, path));
  if (!shot) return missing();
  try {
    const file = await fetch(shot.url, {
      redirect: "error",
      signal: AbortSignal.timeout(7000),
      // next/image caches the resized result. Original screenshots often exceed
      // the Next.js data cache limit and should stream directly to the optimizer.
      cache: "no-store",
    });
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
