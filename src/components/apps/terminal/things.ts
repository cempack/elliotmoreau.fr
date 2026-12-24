import type { Lamp, Named } from "@/components/room/room";
import type { AppId } from "@/components/os/apps";
import type { SoundKind } from "@/lib/sfx/kinds";
import type { Locale } from "@/i18n/config";

/**
 * Everything in the room that answers to its name. The first word is the one
 * it goes by; both languages are understood, whichever the site is in.
 */
export type Thing = Named & {
  id: string;
  en: readonly string[];
  fr: readonly string[];
  /** its box, where the parts alone don't say (metres) */
  box?: readonly number[];
  /** which of a phone's four views it is in */
  view: number;
  /** what Enter does with it */
  open?: AppId;
  lamp?: Lamp;
  act?: "pet" | "hour" | "eat";
  sound?: SoundKind;
};

// (big ones first: a small thing in front of a big one is the one that gets pointed at)
export const THINGS: readonly Thing[] = [
  { id: "window", en: ["window", "toulouse", "garonne", "outside", "sky", "river", "balcony", "france"], fr: ["fenêtre", "toulouse", "garonne", "dehors", "ciel", "balcon", "france"], box: [-1.62, 0.03, -8, 0.92, 2.81, 0.19], shines: ["view"], view: 1, act: "hour" },
  { id: "books", en: ["blog", "books", "posts", "articles", "shelf", "read", "writing"], fr: ["blog", "livres", "articles", "bibliothèque", "étagère", "lire"], spot: "blog", view: 0, open: "writing" },
  { id: "rug", en: ["rug", "carpet"], fr: ["tapis"], parts: ["rug"], view: 1, sound: "fold" },
  { id: "chair", en: ["armchair", "chair", "sit"], fr: ["fauteuil", "chaise"], parts: ["prop.mid_century_lounge_chair"], view: 0, sound: "seat" },
  { id: "board", en: ["name", "elliot", "board"], fr: ["nom", "elliot", "tableau"], spot: "board", parts: ["board"], shines: ["dots", "tube"], view: 2, lamp: "board" },
  { id: "lantern", en: ["lantern", "ceiling"], fr: ["lampion", "plafond"], parts: ["lantern"], shines: ["lantern"], view: 1, lamp: "lantern" },
  { id: "plant", en: ["plant"], fr: ["plante"], parts: ["prop.potted_plant_02"], view: 0, sound: "tap" },
  { id: "globe", en: ["atlas", "globe", "trips", "travel", "world", "earth", "map"], fr: ["atlas", "globe", "voyages", "monde", "terre", "carte"], box: [2.06, 0.01, 1.62, 2.88, 1.14, 2.4], view: 3, open: "atlas" },
  { id: "records", en: ["now", "music", "records", "vinyl", "turntable", "song", "spotify"], fr: ["actu", "musique", "disques", "vinyle", "platine", "chanson", "spotify"], parts: ["amp", "turntable", "disc", "label", "arm", "lp0", "lp1", "lp2", "lp3"], view: 0, open: "now" },
  { id: "typewriter", en: ["mail", "typewriter", "letter", "write", "contact", "email", "message"], fr: ["mail", "machine", "lettre", "écrire", "contact", "message", "courrier"], parts: ["typewriter", "keys", "carriage", "lever", "guide", "letter"], view: 2, open: "contact" },
  { id: "computer", en: ["projects", "computer", "work", "code", "github", "screen"], fr: ["projets", "ordinateur", "code", "github", "écran"], parts: ["monitor", "screen", "keyboard", "mouse"], shines: ["screen"], view: 2, open: "work" },
  { id: "lamp", en: ["lamp", "light"], fr: ["lampe", "lumière"], parts: ["prop.desk_lamp_arm_01"], view: 2, lamp: "desk" },
  { id: "mushroom", en: ["mushroom"], fr: ["champignon"], parts: ["mushroom"], shines: ["lampglow"], view: 0, lamp: "shelf" },
  { id: "poupie", en: ["poupie", "dog", "puppy"], fr: ["poupie", "chien", "chienne"], spot: "poupie", view: 1, act: "pet" },
  { id: "camera", en: ["camera", "photo"], fr: ["appareil", "photo"], parts: ["prop.Camera_01"], view: 0, sound: "snap" },
  { id: "film", en: ["camcorder", "film", "video"], fr: ["caméra", "film", "vidéo"], parts: ["prop.vintage_video_camera"], view: 0, sound: "whirl" },
  { id: "cassette", en: ["cassette", "walkman", "tape"], fr: ["cassette", "walkman"], parts: ["prop.portable_cassette_player"], view: 0, sound: "flip" },
  { id: "duck", en: ["duck", "quack"], fr: ["canard", "coin"], parts: ["prop.rubber_duck_toy"], view: 0, sound: "chime" },
  { id: "croissant", en: ["croissant", "breakfast", "eat"], fr: ["croissant", "manger"], parts: ["prop.croissant"], view: 1, act: "eat" },
  { id: "ball", en: ["ball"], fr: ["balle"], spot: "poupie", view: 1, act: "pet" },
];

export type Order = "night" | "day" | "dawn" | "dusk" | "dark" | "light" | "play" | "pause" | "next" | "help" | "exit" | "admin" | "en" | "fr" | "clear";
const ORDERS: Record<Order, readonly string[]> = {
  night: ["night", "nuit"],
  day: ["day", "jour", "midi", "noon"],
  dawn: ["dawn", "aube", "matin", "morning"],
  dusk: ["dusk", "soir", "evening", "sunset"],
  dark: ["dark", "off", "noir"],
  light: ["on", "lights", "allume"],
  play: ["play", "listen", "joue"],
  pause: ["pause", "stop", "silence"],
  next: ["next", "suivant"],
  help: ["help", "?", "ls", "aide", "man"],
  exit: ["exit", "quit", "home", "room", "chambre", "bye", "quitter"],
  admin: ["admin", "sudo", "login"],
  en: ["english", "anglais"],
  fr: ["french", "francais"],
  clear: ["clear", "reset"],
};

export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** the word it goes by */
export const nameOf = (t: Thing, lang: Locale) => t[lang][0];

/** the thing (or order) meant by what's typed so far */
export function meant(typed: string, lang: Locale): { thing?: Thing; order?: Order } {
  const q = plain(typed);
  if (!q) return {};
  const langs = lang === "fr" ? (["fr", "en"] as const) : (["en", "fr"] as const);
  for (const l of langs) {
    const thing = THINGS.find((t) => t[l].some((w) => plain(w) === q));
    if (thing) return { thing };
  }
  for (const [order, words] of Object.entries(ORDERS) as [Order, readonly string[]][]) if (words.includes(q)) return { order };
  // half a name will do; the first word of each before the others
  if (q.length < 2) return {};
  for (const l of langs)
    for (const first of [true, false]) {
      const thing = THINGS.find((t) => (first ? t[l].slice(0, 1) : t[l]).some((w) => plain(w).startsWith(q)));
      if (thing) return { thing };
    }
  return {};
}

/** something still starts with this: too soon to call it unknown */
export const promising = (typed: string) => {
  const q = plain(typed);
  return THINGS.some((t) => [...t.en, ...t.fr].some((w) => plain(w).startsWith(q))) || Object.values(ORDERS).some((l) => l.some((w) => w.startsWith(q)));
};
