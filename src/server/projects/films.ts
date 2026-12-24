import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FilmSource } from "@/lib/pageMedia";
import { env } from "../env";
import { bytes, fetchPublic } from "./fetch";
import { layOut, type Reel } from "./reel";

/**
 * The projects' films, kept next to the database. The projector paints a film
 * onto its canvas, which browsers only allow with files of this site's own;
 * and Safari only plays a video it can ask for in pieces.
 */
export type Film = { file: string; type: string; size: number; tag: string; reel?: Reel };
type Kept = Omit<Film, "file"> & { src: string; etag: string; at: number };

const DIR = path.join(path.dirname(path.resolve(env.databasePath)), "films");
const MOST = 48_000_000;
/** how long before its owner is asked whether it has changed */
const FRESH = 24 * 3600 * 1000;
/** and before one that couldn't be had is asked for again */
const RETRY = 10 * 60 * 1000;

const under = new Map<string, Promise<Film | null>>();
const missing = new Map<string, number>();

export async function filmOf(name: string, from: FilmSource): Promise<Film | null> {
  const id = createHash("sha256").update(name.toLowerCase()).digest("hex").slice(0, 24);
  const file = path.join(DIR, id);
  const kept = await readFile(`${file}.json`, "utf8").then((s) => JSON.parse(s) as Kept, () => null);
  const have = kept?.src === from.url && (await stat(file).then((s) => s.size === kept.size, () => false)) ? kept : null;
  if (have && Date.now() - have.at < FRESH) return { ...have, file };
  if (!have && Date.now() - (missing.get(from.url) ?? 0) < RETRY) return null;
  let job = under.get(id);
  if (!job) {
    job = bring(file, from, have)
      .catch((err) => (console.error(`[films] ${name}:`, err), null))
      .then((f) => {
        if (!f) missing.set(from.url, Date.now());
        return f;
      })
      .finally(() => under.delete(id));
    under.set(id, job);
  }
  // an older one does while the new one comes
  return have ? { ...have, file } : job;
}

async function bring(file: string, from: FilmSource, have: Kept | null): Promise<Film | null> {
  const res = await fetchPublic(from.url, { cache: "no-store", signal: AbortSignal.timeout(90_000), headers: have?.etag ? { "If-None-Match": have.etag } : {} });
  if (!res) return null;
  const keep = async (k: Kept) => {
    await writeFile(`${file}.json.new`, JSON.stringify(k));
    await rename(`${file}.json.new`, `${file}.json`);
    return { ...k, file };
  };
  if (have && res.status === 304) return keep({ ...have, at: Date.now() });
  const type = res.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  // (GitHub serves the files of a repository without saying what they are)
  const fits = from.kind === "gif" ? type === "image/gif" : /^video\/(?:mp4|webm|quicktime)$/.test(type) || type === "application/octet-stream";
  if (!res.ok || !fits) {
    await res.body?.cancel();
    return null;
  }
  let data = await bytes(res, MOST);
  if (!data) return null;
  let reel: Reel | undefined;
  if (from.kind === "gif") ({ data, reel } = await layOut(data));
  await mkdir(DIR, { recursive: true });
  await writeFile(`${file}.new`, data);
  await rename(`${file}.new`, file);
  return keep({
    src: from.url,
    etag: res.headers.get("etag") ?? "",
    at: Date.now(),
    type: reel ? "image/webp" : container(data),
    size: data.length,
    tag: createHash("sha256").update(data).digest("hex").slice(0, 16),
    reel,
  });
}

/** WebM says so in its first bytes; Safari and Chrome play a .mov as the MP4 it nearly is */
const container = (b: Buffer) => (b.readUInt32BE(0) === 0x1a45dfa3 ? "video/webm" : "video/mp4");
