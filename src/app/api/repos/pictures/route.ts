import { connection } from "next/server";
import { getSiteData } from "@/lib/data";
import { getPictures } from "@/lib/github";

/**
 * GET /api/repos/pictures: each shown project's picture and film, by name. A page made
 * right after a deploy may have been built where GitHub was out of reach, and
 * is kept for minutes: Projects asks here for what it's missing.
 */
export async function GET() {
  await connection();
  const { repos } = await getSiteData();
  const found = await getPictures(repos.filter((r) => r.url));
  // (what the admin panel or a project's own page says is already in there)
  for (const r of repos) if (r.preview || r.film) found[r.name] = { preview: found[r.name]?.preview ?? r.preview, film: r.film ?? found[r.name]?.film ?? null };
  return Response.json({ pictures: found }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
}
