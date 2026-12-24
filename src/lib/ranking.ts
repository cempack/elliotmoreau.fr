/**
 * The order Projects shows its slides in: the one set by hand in the admin
 * panel, then this one, the most impressive first, for whatever it leaves
 * out. A project in neither follows, the most recently worked on first.
 */
const BEST_FIRST = [
  "jeu-du-dragon",
  "euclide",
  "2026_1584_stratus",
  "facteur",
  "lethe",
  "omarchy-dos-moos-theme",
  "omarchy-paros-theme",
  "songrec",
  "omapods",
  "hearth",
  "archloom",
  "epitech-toolkit",
  "protonpassplugin",
  "flarespeed",
  "cai-monitoring",
  "codego",
  "omarchy-zipline",
  "omarchy-nextdns",
  "epitech.nvim",
  "epi",
  "omarchy-arch-extra",
  "standard-notes-project",
];

/** every ranked project's place, keyed by its lowercased name */
export const ranking = (order: string[]) => new Map([...new Set([...order, ...BEST_FIRST])].map((name, i) => [name, i]));
