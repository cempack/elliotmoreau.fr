import type { GhostPost } from "@/lib/ghost";

/** where the three newest posts stand in the room's bookcase: the newest in the middle, where the eye goes first */
export const SLOTS = [1, 0, 2] as const;
export type Slot = (typeof SLOTS)[number];

/** the place of a post on the shelf, if it has one */
export function slotOf(posts: Pick<GhostPost, "slug">[], slug: string): Slot | null {
  const i = posts.findIndex((p) => p.slug === slug);
  return SLOTS[i] ?? null;
}
