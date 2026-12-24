import "server-only";
import type { BlogDoc, BlogEntry, BlogRow } from "@/lib/blog";
import { langOf, readingMinutes, slugify, type FullPost, type Post } from "@/lib/posts";
import { postText } from "@/lib/postHtml";
import { ContentError } from "../content/errors";
import { db, nowIso, tx, type DB } from "../db";
import { newId } from "../mail/crypto";

/**
 * The blog: posts written in the admin, kept in SQLite. Visitors only ever
 * get `live`, the copy made when a post is published or updated.
 *
 * Reads for the pages never break one: during `next build` (no database) and
 * when it can't be opened they answer null, "couldn't ask". Writes throw a
 * ContentError for what the admin should be told. After a write that visitors
 * can see, call revalidateContent().
 */

type Db = {
  id: string;
  slug: string | null;
  doc: string;
  live: string | null;
  rev: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  mailed_at: string | null;
};

const EMPTY: BlogDoc = { title: "", html: "", excerpt: "", cover: "", tag: "" };
const parse = (json: string): BlogDoc => ({ ...EMPTY, ...(JSON.parse(json) as Partial<BlogDoc>) });
const isBlank = (d: BlogDoc) => !d.title && !d.cover && !/<img|\S/.test(d.html.replace(/<(?!img)[^>]*>/g, ""));

/* ───────────────────────────── what visitors read ───────────────────────────── */

function toPost(r: Db): FullPost {
  const d = parse(r.live!);
  return {
    title: d.title,
    slug: r.slug!,
    excerpt: d.excerpt,
    published_at: r.published_at!,
    reading_time: readingMinutes(d.html),
    feature_image: d.cover || null,
    tags: d.tag ? [{ name: d.tag, slug: slugify(d.tag) }] : [],
    lang: langOf(`${d.title} ${postText(d.html, 2000)}`),
    html: d.html,
  };
}

function ask<T>(what: (d: DB) => T): T | null {
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  try {
    return what(db());
  } catch (err) {
    console.error("[blog] couldn't read the posts:", err instanceof Error ? err.message : err);
    return null;
  }
}

export const getFullPosts = (limit: number): FullPost[] | null =>
  ask((d) => (d.prepare(`SELECT * FROM blog_posts WHERE live IS NOT NULL ORDER BY published_at DESC LIMIT ?`).all(limit) as Db[]).map(toPost));

/** the newest posts, without their bodies; `searchable` adds their text */
export function getLatestPosts(limit = 3, searchable = false): Post[] | null {
  return (
    getFullPosts(limit)?.map(({ html, ...post }) => (searchable ? { ...post, plaintext: postText(html, Infinity) } : post)) ?? null
  );
}

/** a post by any address it has had (its `slug` says where it lives now); null: no such post, undefined: couldn't ask */
export function getPost(slug: string): FullPost | null | undefined {
  const found = ask((d) => ({
    row: d
      .prepare(`SELECT p.* FROM blog_slugs s JOIN blog_posts p ON p.id = s.post_id WHERE s.slug = ? AND p.live IS NOT NULL`)
      .get(slug) as Db | undefined,
  }));
  return found ? (found.row ? toPost(found.row) : null) : undefined;
}

/* ───────────────────────────── the admin's side ───────────────────────────── */

const rowById = (d: DB, id: string) => d.prepare(`SELECT * FROM blog_posts WHERE id = ?`).get(id) as Db | undefined;

function toRow(r: Db): BlogRow {
  const doc = parse(r.doc);
  return {
    id: r.id,
    slug: r.slug ?? "",
    title: doc.title,
    tag: doc.tag,
    cover: doc.cover,
    updatedAt: r.updated_at,
    publishedAt: r.live ? r.published_at! : null,
    changed: r.live !== null && r.live !== r.doc,
  };
}

/** every post, what's being written first; drafts nothing was put in are left out, and swept up after a day */
export function listPosts(): BlogRow[] {
  const d = db();
  const rows = d.prepare(`SELECT * FROM blog_posts ORDER BY live IS NOT NULL, coalesce(published_at, updated_at) DESC, updated_at DESC`).all() as Db[];
  const old = new Date(Date.now() - 86_400_000).toISOString();
  return rows
    .filter((r) => {
      if (r.live || !isBlank(parse(r.doc))) return true;
      if (r.updated_at < old) d.prepare(`DELETE FROM blog_posts WHERE id = ?`).run(r.id);
      return false;
    })
    .map(toRow);
}

export function getEntry(id: string): BlogEntry | null {
  const r = rowById(db(), id);
  if (!r) return null;
  const left = r.mailed_at
    ? (db().prepare(`SELECT count(*) n FROM blog_readers WHERE last_post IS NOT ? AND created_at < ?`).get(r.id, r.mailed_at) as { n: number }).n
    : null;
  return { ...toRow(r), doc: parse(r.doc), rev: r.rev, mailedAt: r.mailed_at, mailLeft: left };
}

export function newPost(): string {
  const id = newId();
  const at = nowIso();
  db().prepare(`INSERT INTO blog_posts (id, doc, created_at, updated_at) VALUES (?, ?, ?, ?)`).run(id, JSON.stringify(EMPTY), at, at);
  return id;
}

const LIMITS: Record<keyof BlogDoc, number> = { title: 200, html: 900_000, excerpt: 400, cover: 500, tag: 40 };

function validate(raw: unknown): BlogDoc {
  if (!raw || typeof raw !== "object") throw new ContentError("Expected a post.", "doc");
  const out = { ...EMPTY };
  for (const k of Object.keys(LIMITS) as (keyof BlogDoc)[]) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v !== "string") throw new ContentError(`Expected text for ${k}.`, k);
    if (v.length > LIMITS[k]) throw new ContentError(`Too long: ${LIMITS[k]} characters at most.`, k);
    out[k] = k === "html" ? v : v.replace(/\s+/g, " ").trim();
  }
  if (out.cover && !/^(\/media\/[a-z0-9]+\.webp|https:\/\/\S+)$/.test(out.cover)) throw new ContentError("That picture can't be used.", "cover");
  return out;
}

/** give a post an address; the ones it had keep leading to it */
function setSlug(d: DB, id: string, slug: string) {
  const taken = d.prepare(`SELECT p.id, p.slug FROM blog_slugs s JOIN blog_posts p ON p.id = s.post_id WHERE s.slug = ?`).get(slug) as
    | { id: string; slug: string | null }
    | undefined;
  if (taken && taken.id !== id) throw new ContentError("Another post has that address.", "slug");
  d.prepare(`INSERT OR IGNORE INTO blog_slugs (slug, post_id) VALUES (?, ?)`).run(slug, id);
  d.prepare(`UPDATE blog_posts SET slug = ? WHERE id = ?`).run(slug, id);
}

const freeSlug = (d: DB, title: string) => {
  const base = slugify(title) || "post";
  for (let n = 1; ; n++) {
    const slug = n > 1 ? `${base}-${n}` : base;
    if (!d.prepare(`SELECT 1 FROM blog_slugs WHERE slug = ?`).get(slug)) return slug;
  }
};

/** the row, if `rev` is still the last save; a second window's older copy never writes over a newer one */
function current(d: DB, id: string, rev: number): Db {
  const r = rowById(d, id);
  if (!r) throw new ContentError("This post was deleted.", "gone");
  if (r.rev !== rev) throw new ContentError("This post was changed somewhere else.", "rev");
  return r;
}

/** keep what's being written; visitors see nothing of it. Returns the new `rev`. */
export function savePost(id: string, rev: number, raw: unknown): number {
  const doc = validate(raw);
  return tx((d) => {
    current(d, id, rev);
    d.prepare(`UPDATE blog_posts SET doc = ?, rev = rev + 1, updated_at = ? WHERE id = ?`).run(JSON.stringify(doc), nowIso(), id);
    return rev + 1;
  });
}

/** put what's written on the site, for the first time or again; `slug` when its address was chosen by hand */
export function publishPost(id: string, rev: number, slug?: string): void {
  tx((d) => {
    const r = current(d, id, rev);
    const doc = parse(r.doc);
    if (!doc.title) throw new ContentError("It needs a title.", "title");
    if (isBlank({ ...doc, title: "", cover: "" })) throw new ContentError("There's nothing in it yet.", "html");
    const wanted = slugify(slug ?? "") || r.slug || freeSlug(d, doc.title);
    if (wanted !== r.slug) setSlug(d, id, wanted);
    d.prepare(`UPDATE blog_posts SET live = doc, rev = rev + 1, published_at = coalesce(published_at, ?) WHERE id = ?`).run(nowIso(), id);
  });
}

/** off the site, back to a draft; it keeps its address and its date */
export function unpublishPost(id: string): void {
  db().prepare(`UPDATE blog_posts SET live = NULL, rev = rev + 1 WHERE id = ?`).run(id);
}

export function deletePost(id: string): void {
  db().prepare(`DELETE FROM blog_posts WHERE id = ?`).run(id);
}

/** a post brought over from another blog, as it was there; false when it's here already */
export function importPost(p: { id: string; slug: string; doc: unknown; publishedAt: string | null; createdAt: string; updatedAt: string }): boolean {
  const json = JSON.stringify(validate(p.doc));
  return tx((d) => {
    if (rowById(d, p.id)) return false;
    d.prepare(`INSERT INTO blog_posts (id, doc, live, created_at, updated_at, published_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      p.id,
      json,
      p.publishedAt ? json : null,
      p.createdAt,
      p.updatedAt,
      p.publishedAt
    );
    const free = !d.prepare(`SELECT 1 FROM blog_slugs WHERE slug = ?`).get(p.slug);
    setSlug(d, p.id, free ? p.slug : freeSlug(d, p.slug));
    return true;
  });
}

/** everything, for the admin's backup (pictures aside: they're in the database file) */
export function exportBlog() {
  return {
    posts: (db().prepare(`SELECT * FROM blog_posts`).all() as Db[]).map((r) => ({ ...r, doc: parse(r.doc), live: r.live ? parse(r.live) : null })),
    readers: db().prepare(`SELECT email, lang, created_at FROM blog_readers`).all(),
  };
}
