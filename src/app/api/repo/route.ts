import { screenPath } from "@/lib/repoMedia";
import { isShownRepo } from "@/lib/data";
import { getReadme, getRepoDetail } from "@/lib/github";

/** Tiles use the README only. The inspector asks for the remaining GitHub data on selection. */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const name = params.get("name") ?? "";
  if (!/^[\w.-]{1,100}$/.test(name) || !(await isShownRepo(name)))
    return Response.json({ error: "notfound" }, { status: 404 });
  const headers = { "Cache-Control": "public, max-age=60, s-maxage=300" };
  if (params.get("view") === "readme") {
    const doc = await getReadme(name);
    const readme = doc && {
      ...doc,
      images: doc.images.map((image) => ({ alt: image.alt, url: screenPath(name, image) })),
    };
    return Response.json({ readme }, { headers });
  }
  const [detail, doc] = await Promise.all([getRepoDetail(name), getReadme(name)]);
  if (!detail) return Response.json({ error: "unavailable" }, { status: 503 });
  return Response.json(
    { detail: { ...detail, intro: doc?.intro ?? "", image: doc?.images[0]?.url ?? null } },
    { headers },
  );
}
