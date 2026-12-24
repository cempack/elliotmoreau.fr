// Strings for the home Desktop (the first screen of `/`). Owned by the
// home-desktop builder: add keys to `en` and the type forces the same keys
// in `fr`. Plain strings only (the dict crosses the server → client
// boundary); templates use {placeholders}.
const en = {
  /** the page heading: the caption on the wallpaper, bottom left */
  name: "Elliot Moreau",
  /** …and the caption's second line */
  role: "Student at Epitech, Toulouse",
  desktop: "Desktop",
  deskLights: "Desk lights",
  /** what the barges on the river carry (spoken, and on hover) */
  barge: { playing: "Now playing", played: "Last played", push: "Last push to {repo}", post: "Latest post", building: "Working on {name}" },
  /** the room: what its objects are, for whoever hears them rather than sees them, and what they say on hover */
  room: {
    label: "Elliot’s room in Toulouse. Each object opens an app.",
    open: "{app}: {thing}. {line}",
    things: { work: "the computer on the desk", blog: "the bookcase", contact: "the red typewriter", now: "the turntable", atlas: "the globe" },
    lines: {
      repos: "{n} projects",
      posts: "{n} posts to read",
      post: "One post to read",
      noPosts: "First post on its way",
      mail: "Write me a letter",
      places: "Everywhere I’ve been",
      playing: "Playing: {title}",
      played: "Last played: {title}",
      quiet: "What I’m up to",
    },
    lamp: "Paper lantern",
    board: "The board on the wall. Show something else",
    dog: "Poupie, a Jack Russell. Say hello",
    ball: "Throw Poupie's ball",
    window: "The window. Change the time of day",
    hint: "Follow the tags",
    look: "Look around the room",
    stops: ["Bookcase and turntable", "Window", "Desk", "Globe and map"],
  },
  widgets: {
    label: "Widgets",
    clock: {
      title: "Toulouse",
      phase: { dawn: "Dawn", day: "Day", dusk: "Dusk", night: "Night" },
      /** the next change of light, Toulouse time */
      events: { sunrise: "Sunrise {time}", sunset: "Sunset {time}", night: "Nightfall {time}" },
      /** the visitor's own time, when it differs */
      you: "Your time {time}",
      /** the sky pinned in Control Center */
      pinnedLine: "Sky pinned: {phase}",
      /** beside the weather glyph */
      temp: "{temp}°",
      /** Toulouse's weather now (the wallpaper shows it too), spoken */
      weather: { clear: "Clear, {temp}°", cloudy: "Cloudy, {temp}°", rain: "Rain, {temp}°", fog: "Fog, {temp}°", autan: "Autan, {wind} km/h" },
      weatherAria: "Weather in Toulouse: {weather}.",
      aria: "Toulouse time {time}, {phase}. {next}.",
      ariaYou: "Your time {time}, {offset} from Toulouse.",
      open: "Open {app}.",
    },
    post: {
      title: "Latest post",
      /** reading time (spoken, then shown) */
      minutes: "{n} min read",
      minutesShort: "{n} min",
      empty: "The first post is on its way.",
      blog: "blog.elliotmoreau.fr",
      aria: "{title}, {minutes}, {date}. Open in the blog.",
      ariaEmpty: "No posts yet. Open the blog.",
      /** the poster's kicker: under a week old, or its tag */
      kickerNew: "New",
      kickerPost: "Post",
      prev: "Previous post",
      next: "Next post",
      hint: "The latest posts, stacked like newsstand posters. Left and right arrows flip through them; Enter opens one.",
    },
    /** the last push: a wall of Toulouse brick, one brick per day */
    push: {
      wall: "Public pushes, last 13 weeks",
      wallRole: "brick wall",
      last: "Last push to {repo}, {ago}",
      hint: "Each brick is a day; the redder, the more pushes. Arrow keys move by day (up and down) and by week (left and right); Enter opens that repo in Projects.",
      none: "No public push that day",
      dayOne: "{date}, 1 push to {repo}",
      dayMany: "{date}, {n} pushes to {repo}",
      dayNone: "{date}",
      empty: "No public pushes in the last 90 days.",
    },
  },
  icons: {
    label: "Desktop icons",
    readme: "README",
    untitled: "Untitled",
    draftHint: "Your unsent letter: open it in Mail",
    hint: "Double-click or press Enter to open. Drag to rearrange.",
    hintTouch: "Tap to open. Touch and hold to move.",
    hintPhone: "Tap to open.",
    /** announced when a sweep or ⌘A selects more than one icon */
    selected: "{n} icons selected",
  },
};

const fr: typeof en = {
  name: "Elliot Moreau",
  role: "Étudiant à Epitech, Toulouse",
  desktop: "Bureau",
  deskLights: "Éclairage du bureau",
  barge: { playing: "En écoute", played: "Dernière écoute", push: "Dernier push sur {repo}", post: "Dernier article", building: "En ce moment sur {name}" },
  room: {
    label: "La chambre d’Elliot à Toulouse. Chaque objet ouvre une app.",
    open: "{app} : {thing}. {line}",
    things: { work: "l’ordinateur sur le bureau", blog: "la bibliothèque", contact: "la machine à écrire rouge", now: "la platine", atlas: "le globe" },
    lines: {
      repos: "{n} projets",
      posts: "{n} articles à lire",
      post: "Un article à lire",
      noPosts: "Premier article bientôt",
      mail: "Écrivez-moi une lettre",
      places: "Partout où je suis allé",
      playing: "En écoute : {title}",
      played: "Dernière écoute : {title}",
      quiet: "Ce que je fais en ce moment",
    },
    lamp: "Lampion en papier",
    board: "Le tableau au mur. Montrer autre chose",
    dog: "Poupie, un Jack Russell. Dites bonjour",
    ball: "Lancer la balle de Poupie",
    window: "La fenêtre. Changer l’heure du jour",
    hint: "Suivez les étiquettes",
    look: "Regarder autour de la chambre",
    stops: ["Bibliothèque et platine", "Fenêtre", "Bureau", "Globe et carte"],
  },
  widgets: {
    label: "Widgets",
    clock: {
      title: "Toulouse",
      phase: { dawn: "Aube", day: "Jour", dusk: "Crépuscule", night: "Nuit" },
      events: { sunrise: "Lever {time}", sunset: "Coucher {time}", night: "Nuit à {time}" },
      you: "Chez vous {time}",
      pinnedLine: "Ciel fixé : {phase}",
      temp: "{temp}°",
      weather: { clear: "Dégagé, {temp}°", cloudy: "Nuageux, {temp}°", rain: "Pluie, {temp}°", fog: "Brouillard, {temp}°", autan: "Autan, {wind} km/h" },
      weatherAria: "Météo à Toulouse : {weather}.",
      aria: "Heure de Toulouse {time}, {phase}. {next}.",
      ariaYou: "Chez vous {time}, {offset} par rapport à Toulouse.",
      open: "Ouvrir {app}.",
    },
    post: {
      title: "Dernier article",
      minutes: "{n} min de lecture",
      minutesShort: "{n} min",
      empty: "Le premier article arrive bientôt.",
      blog: "blog.elliotmoreau.fr",
      aria: "{title}, {minutes}, {date}. Ouvrir dans le blog.",
      ariaEmpty: "Pas encore d’article. Ouvrir le blog.",
      kickerNew: "Nouveau",
      kickerPost: "Article",
      prev: "Article précédent",
      next: "Article suivant",
      hint: "Les derniers articles, empilés comme des affiches de kiosque. Les flèches gauche et droite les feuillettent ; Entrée en ouvre un.",
    },
    push: {
      wall: "Pushs publics, 13 dernières semaines",
      wallRole: "mur de briques",
      last: "Dernier push sur {repo}, {ago}",
      hint: "Chaque brique est un jour ; plus elle est rouge, plus il y a eu de pushs. Les flèches avancent d’un jour (haut et bas) ou d’une semaine (gauche et droite) ; Entrée ouvre le dépôt dans Projets.",
      none: "Aucun push public ce jour-là",
      dayOne: "{date}, 1 push sur {repo}",
      dayMany: "{date}, {n} pushs sur {repo}",
      dayNone: "{date}",
      empty: "Aucun push public ces 90 derniers jours.",
    },
  },
  icons: {
    label: "Icônes du bureau",
    readme: "README",
    untitled: "Sans titre",
    draftHint: "Votre lettre pas encore envoyée : l’ouvrir dans Mail",
    hint: "Double-cliquez ou appuyez sur Entrée pour ouvrir. Faites glisser pour ranger.",
    hintTouch: "Touchez pour ouvrir. Maintenez le doigt pour déplacer.",
    hintPhone: "Touchez pour ouvrir.",
    selected: "{n} icônes sélectionnées",
  },
};

const home = { en, fr };
export default home;
