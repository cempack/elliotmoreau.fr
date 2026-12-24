/** The blog as the admin handles it (server: src/server/blog, screen: components/apps/admin/blog). */

/** what is written */
export type BlogDoc = {
  title: string;
  html: string;
  /** a line under the title in the feed and search results; the post's first words when empty */
  excerpt: string;
  /** "/media/….webp"; empty: the book gets a drawn cover */
  cover: string;
  tag: string;
};

/** a post in the list */
export type BlogRow = {
  id: string;
  /** empty until it has been published once */
  slug: string;
  title: string;
  tag: string;
  cover: string;
  updatedAt: string;
  /** null: a draft */
  publishedAt: string | null;
  /** published, with edits visitors don't see yet */
  changed: boolean;
};

export type BlogEntry = BlogRow & {
  doc: BlogDoc;
  rev: number;
  mailedAt: string | null;
  /** readers it was meant for and hasn't reached yet; null when it wasn't sent */
  mailLeft: number | null;
};

export type BlogImage = { src: string; width: number; height: number };
