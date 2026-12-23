// Strings for the Now app (/now). Hand-written content (focus, books,
// drafts…) lives in the database (seeded from src/content/now.ts, edited in
// the admin panel); this file is UI copy only.
const en = {
  hifi: {
    records: "What I’ve been listening to, newest first",
    onAir: "On my player now",
    join: "Tune in",
    along: "Live, with me",
    looking: "One second",
    offline: "You’re offline",
    blocked: "It didn’t load",
    /** why it's quiet */
    why: {
      tap: "Tap the picture",
      slow: "An ad, or tap the picture",
      stall: "Loading, or an ad",
      missing: "Not on YouTube",
      elliot: "I paused it",
      soon: "Next song coming",
      gone: "I stopped listening",
    },
    silence: "No signal",
    silenceBody: "Spotify didn’t answer",
    previous: "Previous record",
    next: "Next record",
  },
};

const fr: typeof en = {
  hifi: {
    records: "Ce que j’écoute, du plus récent au plus ancien",
    onAir: "J’écoute ça là",
    join: "Rejoindre",
    along: "En direct avec moi",
    looking: "Une seconde",
    offline: "Hors ligne",
    blocked: "Rien n’est venu",
    why: {
      tap: "Touchez l’image",
      slow: "Pub, ou touchez l’image",
      stall: "Pub ou chargement",
      missing: "Pas sur YouTube",
      elliot: "J’ai mis en pause",
      soon: "La suite arrive",
      gone: "Je n’écoute plus rien",
    },
    silence: "Pas de signal",
    silenceBody: "Spotify ne répond pas",
    previous: "Disque précédent",
    next: "Disque suivant",
  },
};

const now = { en, fr };
export default now;
