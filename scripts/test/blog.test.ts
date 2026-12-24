/**
 * The site's own blog: drafts stay private, publishing copies, addresses
 * redirect, two windows can't write over each other, and moving out of Ghost.
 *
 *   npx tsx --conditions=react-server --test scripts/test/blog.test.ts
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blog-"));
process.env.DATABASE_PATH = path.join(dir, "emos.db");
process.env.GHOST_API_URL = "https://ghost.test";
process.env.GHOST_ADMIN_KEY = "abc:00ff";

let blog: typeof import("../../src/server/blog");
let lib: typeof import("../../src/lib/posts");
const realFetch = globalThis.fetch;
before(async () => {
  blog = await import("../../src/server/blog");
  lib = await import("../../src/lib/posts");
});
after(() => {
  globalThis.fetch = realFetch;
  fs.rmSync(dir, { recursive: true, force: true });
});

const doc = (over = {}) => ({ title: "Un été à Toulouse", html: "<p>Bonjour.</p>", excerpt: "", cover: "", tag: "", ...over });
const field = (f: string) => (e: unknown) => (e as { field?: string }).field === f;

test("words: markup, styles and entities out; contractions stay whole", () => {
  assert.equal(lib.wordCount(null), 0);
  assert.equal(lib.wordCount("<p>don&rsquo;t stop&nbsp;now &amp; then</p>"), 4);
  assert.equal(lib.wordCount("<p>l’été, c’est 3 mois</p><style>p { color: red }</style>"), 4);
  assert.equal(lib.readingMinutes("<p>one</p>"), 1);
});

test("the language is told from the text", () => {
  assert.equal(lib.langOf("Du coup mon site c’est une chambre maintenant."), "fr");
  assert.equal(lib.langOf("My site is a room now, and most of it can be clicked."), "en");
});

test("it starts empty, which isn't the same as unreadable", () => {
  assert.deepEqual(blog.getLatestPosts(5), []);
  assert.equal(blog.getPost("anything"), null);
});

test("a draft is private, publishing copies it, edits wait for an update", () => {
  const id = blog.newPost();
  assert.ok(!blog.listPosts().some((p) => p.id === id), "an empty draft isn't listed");
  assert.throws(() => blog.publishPost(id, 1), field("title"));
  let rev = blog.savePost(id, 1, doc());
  assert.equal(blog.getLatestPosts(9)!.length, 0);
  blog.publishPost(id, rev);
  assert.equal(blog.getPost("un-ete-a-toulouse")?.title, "Un été à Toulouse");
  rev = blog.savePost(id, blog.getEntry(id)!.rev, doc({ title: "Deux étés" }));
  assert.equal(blog.getEntry(id)!.changed, true);
  assert.equal(blog.getPost("un-ete-a-toulouse")?.title, "Un été à Toulouse");
  const at = blog.getEntry(id)!.publishedAt;
  blog.publishPost(id, rev, "deux-etes");
  assert.equal(blog.getPost("un-ete-a-toulouse")?.slug, "deux-etes", "the old address leads to the new one");
  assert.equal(blog.getEntry(id)!.publishedAt, at);
  const other = blog.newPost();
  assert.throws(() => blog.publishPost(other, blog.savePost(other, 1, doc()), "deux-etes"), field("slug"));
  blog.deletePost(other);
  blog.unpublishPost(id);
  assert.equal(blog.getPost("deux-etes"), null);
  blog.deletePost(id);
  assert.equal(blog.getEntry(id), null);
});

test("an older copy is never saved over a newer one", () => {
  const id = blog.newPost();
  blog.savePost(id, 1, doc());
  assert.throws(() => blog.savePost(id, 1, doc({ title: "Old" })), field("rev"));
  blog.deletePost(id);
  assert.throws(() => blog.savePost(id, 2, doc()), field("gone"));
});

test("pictures are scaled, stripped and served by name; anything else is refused", async () => {
  const { storeImage, readImage } = await import("../../src/server/blog/images");
  const big = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "#c33" } }).withExif({ IFD0: { Artist: "x" } }).jpeg().toBuffer();
  const kept = (await storeImage(big))!;
  assert.deepEqual([kept.width, kept.height], [2000, 1000]);
  const out = await sharp(readImage(kept.src.replace("/media/", ""))!).metadata();
  assert.equal(out.format, "webp");
  assert.equal(out.exif, undefined);
  assert.equal(await storeImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")), null);
});

test("readers: once each, and a way out", async () => {
  const { addReader, countReaders, removeReader } = await import("../../src/server/blog/readers");
  const { db } = await import("../../src/server/db");
  assert.equal(addReader("a@example.com", "fr"), true);
  assert.equal(addReader("a@example.com", "fr"), false);
  const { token } = db().prepare("SELECT token FROM blog_readers").get() as { token: string };
  assert.equal(removeReader(token), true);
  assert.equal(countReaders(), 0);
});

test("Ghost: posts, drafts, pictures and readers come over once, with a full copy", async () => {
  const png = await sharp({ create: { width: 20, height: 10, channels: 3, background: "#333" } }).png().toBuffer();
  const row = { created_at: "2026-09-06T00:00:00.000Z", updated_at: "2026-09-07T00:00:00.000Z", tags: [{ name: "#hidden" }, { name: "Linux" }], feature_image: null };
  const answers: Record<string, unknown> = {
    posts: [
      { ...row, id: "g0", slug: "coming-soon", title: "Coming soon", html: "<p>x</p>", status: "published", published_at: row.created_at },
      { ...row, id: "g1", slug: "old-one", title: "Old one", html: '<img src="https://ghost.test/content/images/a.png" srcset="x 1w"><p>Hi</p>', status: "published", published_at: row.created_at },
      { ...row, id: "g2", slug: "draft", title: "A draft", html: null, status: "draft", published_at: null },
    ],
    members: [
      { email: "In@example.com", newsletters: [{}], status: "free" },
      { email: "out@example.com", newsletters: [], status: "paid" },
    ],
  };
  globalThis.fetch = (async (url: string) => {
    const what = /admin\/(\w+)\//.exec(url)?.[1];
    return what ? new Response(JSON.stringify({ [what]: answers[what] ?? [] })) : new Response(new Uint8Array(png));
  }) as typeof fetch;
  const { moveFromGhost } = await import("../../src/server/blog/ghost");
  const moved = await moveFromGhost();
  assert.deepEqual([moved.posts, moved.readers, moved.paid, moved.missing.length], [2, 1, 1, 0]);
  const old = blog.getPost("old-one")!;
  assert.match(old.html, /^<img src="\/media\/\w+\.webp">/);
  assert.equal(old.published_at, row.created_at);
  assert.equal(old.tags[0].name, "Linux");
  assert.equal(blog.getPost("draft"), null);
  assert.ok(blog.listPosts().some((p) => p.title === "A draft" && !p.publishedAt));
  assert.equal(JSON.parse(fs.readFileSync(moved.file, "utf8")).members.length, 2);
  assert.equal((await moveFromGhost()).posts, 0);
});
