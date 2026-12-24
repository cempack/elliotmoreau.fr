import "server-only";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { env } from "../env";
import { nowIso } from "../db";
import { importPost } from "./index";
import { storeImage } from "./images";
import { addReader } from "./readers";

/**
 * Moving out of Ghost, once: posts (drafts too) with their pictures, dates
 * and addresses, and the people on its list. Everything Ghost answers is
 * first written to ghost-export.json next to the database, which nothing
 * serves. Run from the admin, while GHOST_API_URL and GHOST_ADMIN_KEY are
 * still set; it can run again, what's here already is left alone.
 */
const API = (process.env.GHOST_API_URL ?? "").replace(/\/$/, "");
const KEY = process.env.GHOST_ADMIN_KEY ?? "";

export const ghostThere = () => Boolean(API && KEY.includes(":"));

/** Ghost's Admin API takes a JWT signed with the key's second half, good for five minutes */
function token() {
  const [id, secret] = KEY.split(":");
  const part = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const iat = Math.floor(Date.now() / 1000);
  const body = `${part({ alg: "HS256", typ: "JWT", kid: id })}.${part({ iat, exp: iat + 300, aud: "/admin/" })}`;
  return `${body}.${createHmac("sha256", Buffer.from(secret, "hex")).update(body).digest("base64url")}`;
}

type Row = Record<string, unknown>;

async function all(what: string, query = ""): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 1; ; page++) {
    const res = await fetch(`${API}/ghost/api/admin/${what}/?limit=100&page=${page}${query}`, {
      headers: { Authorization: `Ghost ${token()}` },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Ghost answered ${res.status} for ${what}`);
    const json = (await res.json()) as Record<string, Row[]> & { meta?: { pagination?: { pages?: number } } };
    out.push(...(json[what] ?? []));
    if (page >= (json.meta?.pagination?.pages ?? 1)) return out;
  }
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
/** what every new Ghost blog is born with */
const STARTERS = ["coming-soon"];

export type GhostMove = { posts: number; readers: number; paid: number; missing: string[]; file: string };

export async function moveFromGhost(): Promise<GhostMove> {
  const [posts, pages, members, tiers, newsletters] = [
    await all("posts", "&formats=html,lexical&include=tags"),
    await all("pages", "&formats=html,lexical&include=tags"),
    await all("members"),
    await all("tiers"),
    await all("newsletters"),
  ];
  const file = path.join(path.dirname(path.resolve(env.databasePath)), "ghost-export.json");
  fs.writeFileSync(file, JSON.stringify({ exportedAt: nowIso(), from: API, posts, pages, members, tiers, newsletters }, null, 2), { mode: 0o600 });

  /** each picture is fetched once; one that can't be keeps its address and is reported */
  const pictures = new Map<string, string>();
  const missing: string[] = [];
  const bring = async (src: string) => {
    const known = pictures.get(src);
    if (known) return known;
    let to = src;
    try {
      const res = await fetch(src, { signal: AbortSignal.timeout(20_000) });
      const kept = res.ok ? await storeImage(Buffer.from(await res.arrayBuffer())) : null;
      if (kept) to = kept.src;
    } catch {}
    if (to === src) missing.push(src);
    pictures.set(src, to);
    return to;
  };
  const isOurs = (src: string) => src.startsWith(`${API}/`) || /^https:\/\/blog\.elliotmoreau\.fr\//.test(src);

  let brought = 0;
  for (const p of posts) {
    if (STARTERS.includes(str(p.slug))) continue;
    // one size of each picture is enough, the site scales it
    let html = str(p.html).replace(/\s(?:srcset|sizes)="[^"]*"/g, "");
    for (const src of new Set([...html.matchAll(/\ssrc="([^"]+)"/g)].map((m) => m[1]))) {
      if (isOurs(src) && /\/content\/images\//.test(src)) html = html.replaceAll(`"${src}"`, `"${await bring(src)}"`);
    }
    const cover = str(p.feature_image);
    const tag = (p.tags as Row[] | undefined)?.map((t) => str(t.name)).find((n) => n && !n.startsWith("#")) ?? "";
    const added = importPost({
      id: str(p.id),
      slug: str(p.slug),
      doc: { title: str(p.title), html, excerpt: str(p.custom_excerpt), cover: cover && !cover.includes("static.ghost.org") ? await bring(cover) : "", tag },
      publishedAt: p.status === "published" ? str(p.published_at) : null,
      createdAt: str(p.created_at) || nowIso(),
      updatedAt: str(p.updated_at) || nowIso(),
    });
    if (added) brought++;
  }
  let readers = 0;
  for (const m of members) {
    // only those who still want the emails
    const wants = Array.isArray(m.newsletters) ? m.newsletters.length > 0 : m.subscribed === true;
    if (wants && str(m.email) && addReader(str(m.email).toLowerCase(), "fr", str(m.created_at) || undefined)) readers++;
  }
  return { posts: brought, readers, paid: members.filter((m) => m.status === "paid").length, missing, file };
}
