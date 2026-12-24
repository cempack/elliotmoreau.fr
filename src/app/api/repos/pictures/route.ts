import { connection } from "next/server";
import { getSiteData } from "@/lib/data";
import { getPictures } from "@/lib/github";

/**
 * GET /api/repos/pictures: each shown project's picture, by name. A page made
 * right after a deploy may have been built where GitHub was out of reach, and
 * is kept for minutes: Projects asks here for what it's missing.
 */
export async function GET() {
  await connection();
  const { repos } = await getSiteData();
  return Response.json({ pictures: await getPictures(repos) }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
}
