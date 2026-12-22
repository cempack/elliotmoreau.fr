// Strings for the Atlas app (owner: atlas builder). `en` defines the
// shape; `fr` must match it. Templates use {placeholders}.
const en = {
  /** what can be done with the hand, for whoever can't see it */
  globe: "Globe with a pin for each place. Turn it with the arrow keys, plus and minus bring it closer. The places are in the list.",
  map: "World map on the wall, a red string from home to each place I have been. Arrow keys move it, plus and minus bring it closer.",
  land: "A relief model of {place}, on a board that turns. Arrow keys turn it.",
  views: { label: "What to look at", globe: "Globe", map: "Map", land: "Relief" },
  /** printed under the map without the room */
  sheet: "The world",
  closer: "Closer",
  further: "Further away",
  whole: "All of it",
  recenter: "Back to {place}",
  placesLabel: "Places",
  been: "Been",
  next: "Next",
  status: {
    home: "Home",
    been: "Visited",
    want: "Next up",
  },
  card: {
    label: "About this place",
    /** "6,224 km from Toulouse, heading WNW" */
    far: "{km} km from home, heading {dir}",
    clock: "{time} there",
    trip: "Trip: {from} to {to}",
    prev: "Previous place",
    next: "Next place",
    count: "{i} of {n}",
    list: "All places ({i} of {n})",
    several: "Which one?",
  },
  relief: {
    loading: "Looking for the relief…",
    failed: "The relief couldn’t be loaded.",
    again: "Try again",
    high: "Highest ground {m} m",
    /** the towns are real, the way between them is only drawn */
    route: "The stops, in order. The thread between them is a rough guide.",
    follow: "Follow the trip",
    stopped: "Stop {i} of {n}: {name}",
  },
  passport: {
    title: "Travels",
    close: "Close the list",
    countries: "Countries",
    places: "{n} places",
    place: "1 place",
    furthest: "Furthest",
    continents: "Continents",
    ofSeven: "of 7",
    none: "Nothing yet",
  },
  /** pixel text on the home stamp's value strip (A–Z only) */
  stampHome: "HOME",
  km: "km",
  copied: "Coordinates copied",
  /** display names for place regions (keyed by the English value); a
      region not listed here shows as written in the admin panel */
  regions: {
    europe: "Europe",
    "north america": "North America",
    "south america": "South America",
    atlantic: "Atlantic",
    asia: "Asia",
    africa: "Africa",
    oceania: "Oceania",
  } as Record<string, string>,
  /** 16-point compass rose, clockwise from north */
  compass: ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"],
};

const fr: typeof en = {
  globe: "Globe avec une épingle par lieu. Les flèches le font tourner, plus et moins le rapprochent. Les lieux sont dans la liste.",
  map: "Carte du monde au mur, un fil rouge de chez moi à chaque lieu visité. Les flèches la déplacent, plus et moins la rapprochent.",
  land: "Maquette en relief : {place}, sur un plateau qui tourne. Les flèches le font tourner.",
  views: { label: "Que regarder", globe: "Globe", map: "Carte", land: "Relief" },
  sheet: "Le monde",
  closer: "Rapprocher",
  further: "Éloigner",
  whole: "Tout voir",
  recenter: "Revenir à {place}",
  placesLabel: "Lieux",
  been: "Visités",
  next: "À venir",
  status: {
    home: "Chez moi",
    been: "Visité",
    want: "À venir",
  },
  card: {
    label: "À propos de ce lieu",
    far: "À {km} km de chez moi, cap {dir}",
    clock: "{time} là-bas",
    trip: "Voyage : du {from} au {to}",
    prev: "Lieu précédent",
    next: "Lieu suivant",
    count: "{i} sur {n}",
    list: "Tous les lieux ({i} sur {n})",
    several: "Lequel ?",
  },
  relief: {
    loading: "Je cherche le relief…",
    failed: "Le relief n’a pas pu être chargé.",
    again: "Réessayer",
    high: "Point culminant {m} m",
    route: "Les étapes, dans l’ordre. Le fil entre elles est approximatif.",
    follow: "Suivre le voyage",
    stopped: "Étape {i} sur {n} : {name}",
  },
  passport: {
    title: "Voyages",
    close: "Fermer la liste",
    countries: "Pays",
    places: "{n} lieux",
    place: "1 lieu",
    furthest: "Le plus loin",
    continents: "Continents",
    ofSeven: "sur 7",
    none: "Rien encore",
  },
  stampHome: "MAISON",
  km: "km",
  copied: "Coordonnées copiées",
  regions: {
    europe: "Europe",
    "north america": "Amérique du Nord",
    "south america": "Amérique du Sud",
    atlantic: "Atlantique",
    asia: "Asie",
    africa: "Afrique",
    oceania: "Océanie",
  },
  compass: ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"],
};

const atlas = { en, fr };
export default atlas;
