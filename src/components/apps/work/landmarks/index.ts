import type { Landmark } from "./kit";
import { dragon, hearth, moor, stratus } from "./scenes";
import { airpods, blackboard, bridge, lighthouse, loom, microphone, notebook, shield, truck, vending } from "./tools";

export type { Landmark, Moving } from "./kit";

/**
 * What each project looks like as a building: its own shape, its own colours,
 * and one small thing that moves. Written from what the project is, so the
 * stand reads without a word.
 */
export const LANDMARKS: Record<string, () => Landmark> = {
  "2026_1584_stratus": stratus,
  archloom: loom,
  "cai-monitoring": lighthouse,
  codego: bridge,
  "epitech-dump-arch": truck,
  euclide: blackboard,
  hearth,
  "jeu-du-dragon": dragon,
  omapods: airpods,
  "omarchy-arch-extra": vending,
  "omarchy-dos-moos-theme": moor,
  protonpassplugin: shield,
  songrec: microphone,
  "standard-notes-project": notebook,
};
