/** A moving picture: a video plays as it is, a GIF goes through /api/repo/film to be laid out frame by frame. */
export type FilmKind = "video" | "gif";
export type FilmSource = { url: string; kind: FilmKind };

/** An address on the open web, over https: never a machine by its number, nor one on the server's own network. */
export function publicAddress(raw: string, base?: string): string | null {
  try {
    const u = new URL(raw, base);
    const h = u.hostname.toLowerCase();
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    if (!/\.[a-z][a-z0-9-]*$/.test(h) || /\.(?:local|localhost|internal|lan|home|test)$/.test(h)) return null;
    u.hash = "";
    return u.href;
  } catch {
    return null;
  }
}

/** what a film at this address is, going by its name */
export const filmKind = (url: string): FilmKind => (/\.gif$/i.test(url.split(/[?#]/)[0]) ? "gif" : "video");

/** where the browser gets a project's film: this site, whatever the film's own address (which it never learns) */
export const filmPath = (name: string, kind: FilmKind): FilmSource => ({ url: `/api/repo/film?name=${encodeURIComponent(name)}`, kind });

const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i"));
  return (m?.[1] ?? m?.[2] ?? m?.[3])?.replace(/&amp;/g, "&").trim() || undefined;
};
const PLAYS = /\.(?:mp4|m4v|webm|mov)$/i;

/**
 * The picture and the film a project's own page shows itself with: its first
 * video and that video's poster, else the ones it hands out when it's shared.
 * Of a video in several sizes, the one meant for small screens: it lands on a
 * canvas a thousand pixels wide.
 */
export function pageMedia(html: string, base: string): { picture: string | null; film: FilmSource | null } {
  const page = html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>/gi, "");
  const metas = [...page.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const meta = (...names: string[]) => {
    for (const n of names) {
      const at = metas.find((t) => (attr(t, "property") ?? attr(t, "name"))?.toLowerCase() === n);
      const url = at && attr(at, "content");
      if (url) return publicAddress(url, base);
    }
    return null;
  };
  let [poster, film]: (string | null)[] = [null, null];
  for (const [, tag, inner] of page.matchAll(/(<video\b[^>]*>)([\s\S]*?)<\/video>/gi)) {
    const sources = [...inner.matchAll(/<source\b[^>]*>/gi)].map((m) => m[0]);
    const small = sources.find((s) => /max-(?:width|height)/.test(attr(s, "media") ?? ""));
    const src = attr(tag, "src") ?? (small && attr(small, "src")) ?? (sources[0] && attr(sources[0], "src"));
    film = src ? publicAddress(src, base) : null;
    if (!film) continue;
    const still = attr(tag, "poster");
    poster = still ? publicAddress(still, base) : null;
    break;
  }
  const shared = meta("og:video:secure_url", "og:video:url", "og:video");
  // (an og:video is often a page with a player in it)
  film ??= shared && PLAYS.test(new URL(shared).pathname) ? shared : null;
  return { picture: poster ?? meta("og:image:secure_url", "og:image", "twitter:image"), film: film ? { url: film, kind: filmKind(film) } : null };
}
