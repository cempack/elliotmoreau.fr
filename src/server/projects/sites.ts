import "server-only";
import type { ProjectNote } from "@/lib/content";
import type { RepoInfo } from "@/lib/github";
import { screenPath } from "@/lib/repoMedia";
import { filmPath, pageMedia } from "@/lib/pageMedia";
import { fetchPublic } from "./fetch";

/** Projects that aren't on GitHub: a note with an address (ProjectNote.site), shown as its own page shows itself. */

type Page = ReturnType<typeof pageMedia>;
const pages = new Map<string, { at: number; page: Page | null; asked?: Promise<Page | null> }>();
const TTL = 30 * 60 * 1000;
/** after a page that didn't answer */
const RETRY = 60 * 1000;

/** The picture and film of a project's own page; what they last were while it's out of reach. */
export async function getPage(address: string): Promise<Page | null> {
  const had = pages.get(address);
  if (had && Date.now() < had.at) return had.page;
  if (had?.asked) return had.asked;
  const asked = (async () => {
    const res = await fetchPublic(address, { signal: AbortSignal.timeout(6000), headers: { Accept: "text/html" }, next: { revalidate: 1800 } });
    const html = res?.ok && /html/.test(res.headers.get("content-type") ?? "") ? (await res.text()).slice(0, 1_000_000) : null;
    return html === null ? null : pageMedia(html, res!.url || address);
  })().catch(() => null);
  pages.set(address, { at: 0, page: had?.page ?? null, asked });
  const got = await asked;
  const page = got ?? had?.page ?? null;
  pages.set(address, { at: Date.now() + (got ? TTL : RETRY), page });
  return page;
}

export function getSites(notes: Record<string, ProjectNote>): Promise<RepoInfo[]> {
  return Promise.all(
    Object.entries(notes).flatMap(([name, note]) =>
      note.site
        ? [
            getPage(note.site).then(
              (page): RepoInfo => ({
                name,
                description: "",
                url: "",
                homepage: note.site!,
                language: "",
                stars: 0,
                forks: 0,
                pushedAt: "",
                topics: [],
                preview: page?.picture ? screenPath(name, { url: page.picture }) : null,
                film: page?.film ? filmPath(name, page.film.kind) : null,
              }),
            ),
          ]
        : [],
    ),
  );
}
