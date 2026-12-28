import { SITE_URL } from "@/i18n/config";
import { OLD_BLOG } from "@/lib/posts";
import { cleanPostHtml, postText } from "@/lib/postHtml";
import { getFullPosts } from "@/server/blog";

export const dynamic = "force-dynamic";

/** GET /rss.xml: the newest posts in full, for feed readers. */
const site = SITE_URL.replace(/\/$/, "");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&${{ "&": "amp", "<": "lt", ">": "gt", '"': "quot" }[c]};`).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const absolute = (src: string) => new URL(src, site).toString();

export function GET() {
  const posts = getFullPosts(30);
  // a reader keeps what it has when the feed can't be read; an empty one would clear it
  if (!posts) return new Response(null, { status: 503, headers: { "Retry-After": "600" } });
  const items = posts.map((p) => {
    const link = `${site}/blog/${p.slug}`;
    const cover = p.feature_image ? `<p><img src="${esc(absolute(p.feature_image))}" alt=""></p>` : "";
    const body = cleanPostHtml(p.html, new URL(site).origin, { blog: OLD_BLOG, has: () => true, path: (s) => `/blog/${s}` }).replace(
      /\s(src|href)="(\/[^"]*)"/g,
      (_, attr: string, to: string) => ` ${attr}="${site}${to}"`
    );
    return `<item>
<title>${esc(p.title)}</title>
<link>${link}</link>
<guid isPermaLink="true">${link}</guid>
<pubDate>${new Date(p.published_at).toUTCString()}</pubDate>
${p.tags.map((t) => `<category>${esc(t.name)}</category>`).join("")}<description>${esc(p.excerpt || postText(p.html, 300))}</description>
<content:encoded>${esc(cover + body)}</content:encoded>
</item>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
<title>Elliot Moreau</title>
<link>${site}/blog</link>
<description>${esc("Elliot Moreau’s blog · Le blog d’Elliot Moreau")}</description>
<atom:link href="${site}/rss.xml" rel="self" type="application/rss+xml"/>
${items.join("\n")}
</channel>
</rss>
`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
