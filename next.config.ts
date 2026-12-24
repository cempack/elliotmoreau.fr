import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { NextConfig } from "next";

/**
 * The 3D room's files (public/room) are baked together and only fit each
 * other and the code of the same build. So the page asks for them under a
 * folder named after their contents: a browser or CDN may keep them for good,
 * and never mixes them with those of another deploy.
 */
const ROOM = (() => {
  const h = createHash("sha256");
  for (const f of readdirSync("public/room").sort()) h.update(f).update(readFileSync(`public/room/${f}`));
  return `/room/v-${h.digest("hex").slice(0, 12)}/`;
})();

const nextConfig: NextConfig = {
  env: { ROOM_FILES: ROOM },
  images: {
    localPatterns: [{ pathname: "/api/repo/screen" }, { pathname: "/**", search: "" }],
    minimumCacheTTL: 1800,
    maximumRedirects: 0,
    maximumResponseBody: 10_000_000,
  },
  experimental: {
    // the root layout lives under [lang], so a 404 can't be composed from
    // layout + not-found: app/global-not-found.tsx renders it, server-side
    globalNotFound: true,
  },
  async headers() {
    // the admin panel: never framed (clickjacking), never indexed, never referred
    const admin = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Referrer-Policy", value: "no-referrer" },
    ];
    // pages and their navigation payloads: a browser may keep them, but only to ask again before using
    // them. Next marks them for CDNs (s-maxage, then a year of stale-while-revalidate), which Chrome reads
    // as leave to serve its copy from an older deploy, naming app code that no longer matches the rest
    // of the page (an app then crashes on text that has since moved)
    const fresh = [{ key: "Cache-Control", value: "private, no-cache" }];
    // every response: no MIME sniffing, no framing by other sites, and none of the
    // device features the site never asks for (later rules, like the admin's, override these)
    const base = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    ];
    return [
      { source: "/:path*", headers: base },
      { source: "/:path*", has: [{ type: "header", key: "rsc" }], headers: fresh },
      { source: "/:path*", has: [{ type: "header", key: "accept", value: "(.*)text/html(.*)" }], headers: fresh },
      { source: `${ROOM}:file`, headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/admin", headers: admin },
      { source: "/:lang(en|fr)/admin", headers: admin },
      { source: "/api/admin/:path*", headers: admin },
    ];
  },
  async redirects() {
    // the Blog used to live at /writing: old links and search results land on the same post
    // …and before that on a domain of its own: its feed, pages and posts are here now
    const old = { has: [{ type: "host" as const, value: "blog.elliotmoreau.fr" }], permanent: true };
    const site = "https://elliotmoreau.fr";
    return [
      { ...old, source: "/rss", destination: `${site}/rss.xml` },
      { ...old, source: "/:slug([a-z0-9-]+)", destination: `${site}/blog/:slug` },
      { ...old, source: "/:path*", destination: `${site}/blog` },
      { source: "/writing/:path*", destination: "/blog/:path*", permanent: true },
      { source: "/:lang(en|fr)/writing/:path*", destination: "/:lang/blog/:path*", permanent: true },
      // the Terminal used to be a program of the computer in Projects
      { source: "/work", has: [{ type: "query", key: "run", value: "terminal" }], destination: "/terminal", permanent: true },
      { source: "/:lang(en|fr)/work", has: [{ type: "query", key: "run", value: "terminal" }], destination: "/:lang/terminal", permanent: true },
    ];
  },
  async rewrites() {
    return {
      // only this build's own folder: another build's files must not be kept under its name
      beforeFiles: [
        { source: `${ROOM}:file`, destination: "/room/:file" },
        // the posts' pictures
        { source: "/media/:name", destination: "/api/media/:name" },
      ],
      // Only a locale may reach the [lang] routes. Paths the proxy lets
      // through untouched (anything with a dot, /_vercel, /apiary…) would
      // otherwise render a 404 for an unknown "lang" and cache it on disk
      // under their own name, one file per stray URL. Moved under /en they
      // match no route and get the ordinary, uncached 404 page. Files and
      // static routes are served before afterFiles rewrites are tried;
      // dynamic routes are not, so every top-level folder with dynamic
      // routes besides [lang] (api/) must be excluded here; bare /api,
      // a favourite of scanners, is caught on its own.
      afterFiles: [
        { source: "/:first((?!(?:en|fr|api|_next)(?:/|$))[^/]+)/:rest*", destination: "/en/:first/:rest*" },
        { source: "/api", destination: "/en/api" },
      ],
      fallback: [],
    };
  },
};

export default nextConfig;
