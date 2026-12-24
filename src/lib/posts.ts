/** A published post, as the pages and the feed read it (written in the admin, kept by src/server/blog). */
export type Post = {
  title: string;
  slug: string;
  excerpt: string;
  published_at: string;
  /** whole minutes, at least 1 */
  reading_time: number;
  /** only where the text is searched */
  plaintext?: string;
  feature_image: string | null;
  tags: { name: string; slug: string }[];
  /** the language it's written in, whichever the page around it is in */
  lang: "en" | "fr";
};

export type FullPost = Post & { html: string };

/** where posts lived when the blog was a site of its own: its links still lead here (next.config.ts) */
export const OLD_BLOG = "https://blog.elliotmoreau.fr";

/** a little under the usual 275, for prose on a screen */
const WORDS_PER_MINUTE = 230;

/** Words in a post's HTML or plain text (markup and entities don't count). */
export function wordCount(text: string | null | undefined): number {
  if (!text) return 0;
  const plain = text
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:rsquo|apos|#39|#x27|#8217);/gi, "’")
    .replace(/&#?\w+;/g, " ");
  return plain.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

export const readingMinutes = (html: string) => Math.max(1, Math.round(wordCount(html) / WORDS_PER_MINUTE));

/** French or English, by the small words neither can do without */
export function langOf(text: string): "en" | "fr" {
  const count = (re: RegExp) => text.match(re)?.length ?? 0;
  const fr = count(/(?<!\p{L})(?:le|la|les|des|une?|est|et|je|pas|que|dans|pour|sur|c[’']est)(?!\p{L})/giu);
  const en = count(/(?<!\p{L})(?:the|an?|is|of|and|to|in|it|that|for|with|my)(?!\p{L})/giu);
  return fr > en ? "fr" : "en";
}

/** a title or a tag as it reads in an address */
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80)
    .replace(/-$/, "");
