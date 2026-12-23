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

/* lit well enough to stand out from the dark books around them */
const cloths: Record<ReturnType<typeof design>, string> = {
  system: "#2b4a7a",
  type: "#a03a4e",
  coast: "#1f7078",
  music: "#6a4090",
  castle: "#8a5a26",
  tent: "#2f7550",
  valley: "#2f7550",
  mountain: "#2f6396",
  city: "#b04a35",
  clouds: "#3b72ad",
};

export const clothOf = (post: Pick<GhostPost, "slug" | "tags">) => cloths[design(post)];
export const printOf = (post: Pick<GhostPost, "slug" | "tags">) => `/studio/scene-${prints[design(post)]}.png`;
/** what the title page shows: the post's own picture, or its cover's print */
export const pictureOf = (post: Bound) => realImage(post) ?? printOf(post);

/* ── the lettering ──
   A cover is 500 by 700 units, drawn twice: with CSS on the page (Book.tsx)
   and on a canvas for the room (cover.ts). The lines are broken here, so that
   both say the same thing in the same places. */

/** what a letter of EmPixel takes, in ems: nearly all of them are 0.59 */
const NARROW: Record<string, number> = { " ": 0.2, i: 0.22, l: 0.22, î: 0.22, ".": 0.22, ":": 0.22, "!": 0.22, "’": 0.27, ",": 0.27, "'": 0.27, "-": 0.33, "(": 0.37, ")": 0.37, I: 0.4, j: 0.5, a: 0.68, t: 0.68, à: 0.68, m: 0.77, w: 0.77, M: 0.77, W: 0.77, "«": 0.87, "»": 0.87, œ: 0.95 };
const wide = (s: string) => Array.from(s).reduce((sum, c) => sum + (c === "\u200c" ? 0 : NARROW[c] ?? 0.59), 0);

/** where the lettering starts, how wide a line may be, and how far down it may go before the picture */
export const LETTERS = { x: 46, y: 54, wide: 416, tall: 351 };
/** below this a small book's title can't be read on a phone: rather fewer words, the list has them all */
const LEAST = 62;
/** a title as large as its cover takes: the size, and its lines */
export function lettering(title: string) {
  // (EmPixel joins f and i into something that reads as an A)
  const words = title.trim().replace(/f(?=[fil])/g, "f\u200c").split(/\s+/);
  const longest = Math.max(...words.map(wide));
  let [size, lines, most] = [LEAST, [title], 1];
  for (size of [92, 84, 76, 68, LEAST, 54, 48, 42, 36]) {
    if (longest * size > LETTERS.wide && size > 36) continue;
    lines = [];
    for (const word of words) {
      const next = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && wide(next) * size <= LETTERS.wide) lines[lines.length - 1] = next;
      else lines.push(word);
    }
    most = Math.floor(LETTERS.tall / (size * 1.03));
    if (lines.length <= most) return { size, lines };
    if (size <= LEAST) break;
  }
  return { size, lines: [...lines.slice(0, most - 1), `${lines[most - 1].replace(/[,;:]$/, "")}…`] };
}
