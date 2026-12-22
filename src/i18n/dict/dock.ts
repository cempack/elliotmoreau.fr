// Strings for the Dock, the shelf along the foot of the screen. Owned by its
// builder: add keys to `en` and the type forces the same keys in `fr`.
const en = {
  label: "Dock",
  /** brings the shelf back up where it waits at the edge of the screen */
  raise: "Show the Dock",
  /** the names on its front edge: one short word each, six across a phone */
  names: { home: "Room", work: "Projects", writing: "Blog", atlas: "Atlas", now: "Now", contact: "Mail", terminal: "Terminal" },
};

const fr: typeof en = {
  label: "Dock",
  raise: "Afficher le Dock",
  names: { home: "Chambre", work: "Projets", writing: "Blog", atlas: "Atlas", now: "Actu", contact: "Mail", terminal: "Terminal" },
};

const dock = { en, fr };
export default dock;
