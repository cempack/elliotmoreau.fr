// Strings for the work app (Projects: what Elliot has made, for anyone).
// Plain strings only: the dict crosses the server → client boundary.
// Templates use {placeholders}; plurals come as `…One` / `…Other` pairs
// (French uses the singular for 0 and 1).
const en = {
  kinds: {
    app: { one: "App", group: "Apps and websites" },
    game: { one: "Game", group: "Games" },
    desktop: { one: "Desktop add-on", group: "For my Linux desktop" },
    tool: { one: "Tool", group: "Tools" },
    lab: { one: "Experiment", group: "Experiments" },
  },
  openNamed: "Open {title}",
  nextProject: "Next project",
  previousProject: "Previous project",
  actions: {
    open: "Open it",
    play: "Play it",
    get: "Get the add-on",
    code: "See it on GitHub",
    /** the second button, when the first one isn't GitHub */
    source: "GitHub",
    newTab: "(opens in a new tab)",
  },
  /** a round button with a loudspeaker on it, pressed or not */
  sound: "Sound",
  filmOf: "The film of {title}",
  pictures: "Pictures",
  prevPicture: "Previous picture",
  nextPicture: "Next picture",
  enlarge: "See the picture up close",
  picture: "Picture {n} of {title}",
  closePicture: "Close the picture",
  offlineTitle: "No disk to read",
  openProfile: "Open my GitHub",
};

const fr: typeof en = {
  kinds: {
    app: { one: "Appli", group: "Applis et sites" },
    game: { one: "Jeu", group: "Jeux" },
    desktop: { one: "Pour le bureau", group: "Pour mon bureau Linux" },
    tool: { one: "Outil", group: "Outils" },
    lab: { one: "Expérience", group: "Expériences" },
  },
  openNamed: "Ouvrir {title}",
  nextProject: "Projet suivant",
  previousProject: "Projet précédent",
  actions: {
    open: "L’ouvrir",
    play: "Y jouer",
    get: "Installer le module",
    code: "Voir sur GitHub",
    source: "GitHub",
    newTab: "(s’ouvre dans un nouvel onglet)",
  },
  sound: "Son",
  filmOf: "Le film de {title}",
  pictures: "Images",
  prevPicture: "Image précédente",
  nextPicture: "Image suivante",
  enlarge: "Voir l’image de près",
  picture: "Image {n} de {title}",
  closePicture: "Fermer l’image",
  offlineTitle: "Aucune disquette à lire",
  openProfile: "Ouvrir mon GitHub",
};

const work = { en, fr };
export default work;
