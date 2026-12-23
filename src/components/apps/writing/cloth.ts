import type { GhostPost } from "@/lib/ghost";
import { realImage } from "./util";

/** a post as a book: its subject picks the cloth it's bound in and the print on its cover */

type Bound = Pick<GhostPost, "slug" | "tags" | "feature_image">;

export function design(post: Pick<GhostPost, "slug" | "tags">) {
  const subject = [post.slug, ...post.tags.map((t) => t.slug)].join(" ");
  if (/font|type|design|lettering|typographie/i.test(subject)) return "type";
  if (/travel|photo|ireland|trip|voyage/i.test(subject)) return "coast";
  if (/music|sound|mix/i.test(subject)) return "music";
  if (/game|jeu/i.test(subject)) return "castle";
  if (/linux|arch|laptop|computer|desktop|omarchy/i.test(subject)) return "system";
  const scenes = ["valley", "tent", "coast", "mountain", "city", "clouds"] as const;
  return scenes[Array.from(post.slug).reduce((sum, c) => sum + c.charCodeAt(0), 0) % scenes.length];
}

export const prints: Record<ReturnType<typeof design>, string> = {
  system: "0-1",
  type: "3-0",
  coast: "7-0",
  music: "3-1",
  castle: "5-0",
  tent: "1-0",
  valley: "0-2",
  mountain: "8-0",
  city: "3-2",
  clouds: "2-1",
};

/* strong enough to stand on a wall of any hour's colour */
const cloths: Record<ReturnType<typeof design>, string> = {
  system: "#16337a",
  type: "#a8234a",
  coast: "#0b6b6b",
  music: "#5b2f96",
  castle: "#8a4a10",
  tent: "#1f6a42",
  valley: "#1f6a42",
  mountain: "#1d5b96",
  city: "#b23a22",
  clouds: "#2a63a8",
};

export const clothOf = (post: Pick<GhostPost, "slug" | "tags">) => cloths[design(post)];
export const printOf = (post: Pick<GhostPost, "slug" | "tags">) => `/studio/scene-${prints[design(post)]}.png`;
/** what the title page shows: the post's own picture, or its cover's print */
export const pictureOf = (post: Bound) => realImage(post) ?? printOf(post);

/* ── the lettering ──
   A cover is 500 by 700 units, drawn twice: with CSS on the page (Book.tsx)
   and on a canvas for the room (cover.ts). The lines are broken here, so that
   both say the same thing in the same places. */

/** what a letter takes, in ems, as the site's typeface sets it at this weight */
const WIDTHS: Record<string, string> = { 0.2: "’'", 0.26: " .:!", 0.31: "iljI;îï\",", 0.38: "()“”", 0.48: "-", 0.54: "fLtF", 0.6: "zEZ17É/", 0.65: "ckvyKT23?ç045689", 0.77: "dgBCDGHOQSUVXYÇ«»AÀ", 0.84: "N&", 1: "mwMW", 1.13: "œ" };
const LETTER = new Map(Object.entries(WIDTHS).flatMap(([w, all]) => Array.from(all, (c) => [c, Number(w)] as const)));
/** (set a little tight, as on every sign) */
const wide = (s: string) => Array.from(s).reduce((sum, c) => sum + (LETTER.get(c) ?? 0.68) - 0.02, 0);

/** where the lettering starts, how wide a line may be, and how far down it may go before the picture */
export const LETTERS = { x: 40, y: 44, wide: 424, tall: 312 };
/** below this a small book's title can't be read on a phone: rather fewer words, the sign has them all */
const LEAST = 54;
/** a title as large as its cover takes: the size, and its lines */
export function lettering(title: string) {
  const words = title.trim().split(/\s+/);
  const longest = Math.max(...words.map(wide));
  let [size, lines, most] = [LEAST, [title], 1];
  for (size of [92, 84, 76, 68, 60, LEAST, 48, 42, 36]) {
    if (longest * size > LETTERS.wide && size > 36) continue;
    lines = [];
    for (const word of words) {
      const next = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && wide(next) * size <= LETTERS.wide) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    most = Math.floor(LETTERS.tall / size);
    if (lines.length <= most) return { size, lines };
    if (size <= LEAST) break;
  }
  return { size, lines: [...lines.slice(0, most - 1), `${lines[most - 1].replace(/[,;:]$/, "")}…`] };
}
