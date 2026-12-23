/** Only public images checked into this repository. Ignore badges, external trackers and decorations. */
export function repoScreens(md: string, base: string, repo: string) {
  const seen = new Set<string>();
  const shots: { url: string; alt: string }[] = [];
  const source = md.replace(/<!--[\s\S]*?-->|```[\s\S]*?```/g, "");
  for (const m of source.matchAll(/!\[([^\]]*)\]\(<?([^\s)>]+)>?[^)]*\)|<img\b[^>]+>/gi)) {
    const raw = m[2] ?? m[0].match(/\bsrc=["']([^"']+)["']/i)?.[1];
    if (!raw || !/\.(?:png|jpe?g|gif|webp|avif)(?:\?|#|$)/i.test(raw)) continue;
    const alt = m[1] ?? m[0].match(/\balt=["']([^"']*)["']/i)?.[1] ?? "";
    const width = Number(m[0].match(/\bwidth=["']?(\d+)/i)?.[1]);
    if (width > 0 && width < 196) continue;
    try {
      const u = new URL(raw, base);
      if (u.origin === "https://github.com") {
        u.hostname = "raw.githubusercontent.com";
        u.pathname = u.pathname.replace(/^([^/]*\/[^/]+\/[^/]+)\/(blob|raw)\//, "$1/");
      }
      if (
        u.origin !== "https://raw.githubusercontent.com" ||
        u.username ||
        u.password ||
        !u.pathname.toLowerCase().startsWith("/cempack/" + repo.toLowerCase() + "/") ||
        /(?:^|[\/._-])(?:badge|icon|logo|subtitle|avatar|favicon)(?:[._-]|$)/i.test(u.pathname)
      )
        continue;
      u.search = u.hash = "";
      if (!seen.has(u.href)) {
        seen.add(u.href);
        shots.push({ url: u.href, alt: alt.slice(0, 160) });
      }
      if (shots.length === 10) break;
    } catch {
      continue;
    }
  }
  return shots;
}

/** Preserve whitespace in shell examples and diagrams. Render these as text only. */
export function readmeExample(md: string) {
  for (const block of md.matchAll(/```[\w.+-]*[ \t]*\r?\n([\s\S]*?)\r?\n```/g)) {
    const sample = block[1].trimEnd();
    if (sample.length >= 18 && !sample.includes("<img"))
      return sample.split("\n").slice(0, 14).join("\n").slice(0, 1300);
  }
  return "";
}

/** Address the file itself so reordering or adding screenshots cannot change a cached thumbnail. */
export function screenPath(name: string, image: { url: string }) {
  const params = new URLSearchParams({ name, file: new URL(image.url).pathname });
  return "/api/repo/screen?" + params;
}

/** A page built without the token calls the default branch HEAD, one made with it calls it by its name: the file is the same. */
export function sameScreen(a: string, b: string) {
  if (a === b) return true;
  const [x, y] = [a.split("/"), b.split("/")];
  if (x[3] !== "HEAD" && y[3] !== "HEAD") return false;
  x[3] = y[3] = "HEAD";
  return x.join("/") === y.join("/");
}
