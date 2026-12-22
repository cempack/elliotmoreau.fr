import type { GhostPost } from "@/lib/ghost";
import type { Volume } from "@/components/world/city";
import { realImage } from "./util";

/** a post as a book: its subject picks the cloth it's bound in and the print on its cover */

export function design(post: GhostPost) {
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
  valley: "0-1",
  mountain: "8-0",
  city: "3-2",
  clouds: "2-1",
};

const cloths: Record<ReturnType<typeof design>, string> = {
  system: "#24334b",
  type: "#6b2f45",
  coast: "#1f5058",
  music: "#4d2f63",
  castle: "#5a4326",
  tent: "#2f5641",
  valley: "#2f5641",
  mountain: "#2c4668",
  city: "#7a3b30",
  clouds: "#365a86",
};

export const clothOf = (post: GhostPost) => cloths[design(post)];

export const toVolumes = (posts: GhostPost[]): Volume[] =>
  posts.map((p) => ({
    slug: p.slug,
    title: p.title,
    topic: p.tags[0]?.name ?? "",
    cloth: clothOf(p),
    // a photo from Ghost can't be read into a texture without its CORS headers: the print stands in
    art: realImage(p)?.startsWith("/") ? realImage(p)! : `/studio/scene-${prints[design(p)]}.png`,
  }));
