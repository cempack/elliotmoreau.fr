// Strings for the system part of the shell: the boot, the power-off screen
// and the Terminal app. Owned by its builder: add keys to `en` and the
// type forces the same keys in `fr`. Values must stay serializable (they
// cross the server → client boundary), so interpolation uses {tokens}.
const en = {
  intro: {
    version: "emOS 26.10",
    /** systemd-style lines; {repos} and {posts} drop out when unknown */
    boot: [
      "Starting emOS 26.10",
      "Mounting /home/elliot",
      "Loading {repos} projects from GitHub",
      "Fetching {posts} posts",
      "Syncing the clock with Toulouse",
      "Connecting to Spotify",
      "Painting the wallpaper",
      "Starting the session",
    ],
    skip: "Esc to skip",
    skipTouch: "Tap to skip",
    /** after Shut Down: a dark screen and a power button */
    off: {
      label: "emOS is off",
      power: "Turn emOS on",
      hint: "Press any key to turn emOS back on",
      hintTouch: "Tap to turn emOS back on",
    },
  },
};

const fr: typeof en = {
  intro: {
    version: "emOS 26.10",
    boot: [
      "Démarrage d’emOS 26.10",
      "Montage de /home/elliot",
      "Chargement de {repos} projets depuis GitHub",
      "Récupération de {posts} articles",
      "Synchronisation de l’horloge sur Toulouse",
      "Connexion à Spotify",
      "Peinture du fond d’écran",
      "Ouverture de la session",
    ],
    skip: "Échap pour passer",
    skipTouch: "Touchez pour passer",
    off: {
      label: "emOS est éteint",
      power: "Allumer emOS",
      hint: "Appuyez sur une touche pour rallumer emOS",
      hintTouch: "Touchez pour rallumer emOS",
    },
  },
};

const system = { en, fr };
export default system;
