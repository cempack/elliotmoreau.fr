import type { Migration } from "../db/types";

/**
 * blog_posts: one row per post. `doc` is what the admin is writing (JSON,
 *   see Doc in ./index), `live` the copy visitors read, null until it's
 *   published; so an edit to a published post waits for "Update". `rev` goes
 *   up with every save, and a save made over an older one is refused.
 * blog_slugs: every address a post has had; the old ones redirect.
 * blog_images: pictures put in posts, already scaled and compressed.
 * blog_readers: who asked for the next post by email. `last_post` is the
 *   last one sent to them, so sending again only reaches who's left.
 */
export const blogMigrations: Migration[] = [
  {
    id: "blog-001",
    up: `
        CREATE TABLE blog_posts (
          id           TEXT PRIMARY KEY,
          slug         TEXT UNIQUE,
          doc          TEXT NOT NULL,
          live         TEXT,
          rev          INTEGER NOT NULL DEFAULT 1,
          created_at   TEXT NOT NULL,
          updated_at   TEXT NOT NULL,
          published_at TEXT,
          mailed_at    TEXT
        ) STRICT;
        CREATE TABLE blog_slugs (
          slug    TEXT PRIMARY KEY,
          post_id TEXT NOT NULL REFERENCES blog_posts (id) ON DELETE CASCADE
        ) STRICT;
        CREATE TABLE blog_images (
          name       TEXT PRIMARY KEY,
          width      INTEGER NOT NULL,
          height     INTEGER NOT NULL,
          bytes      BLOB NOT NULL,
          created_at TEXT NOT NULL
        ) STRICT;
        CREATE TABLE blog_readers (
          email      TEXT PRIMARY KEY,
          token      TEXT NOT NULL UNIQUE,
          lang       TEXT NOT NULL,
          created_at TEXT NOT NULL,
          last_post  TEXT
        ) STRICT;
      `,
  },
  // the post the blog opened with, taken down on request
  { id: "blog-002", up: `DELETE FROM blog_posts WHERE id = 'first'` },
];
