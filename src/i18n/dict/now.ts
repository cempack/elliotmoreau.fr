// Strings for the Now app (/now). Hand-written content (focus, books,
// drafts…) lives in the database (seeded from src/content/now.ts, edited in
// the admin panel); this file is UI copy only.
const en = {
  hifi: {
    records: "What I’ve been listening to, newest first",
    onAir: "On my player now",
    looking: "One second",
    offline: "You’re offline",
    blocked: "It didn’t load",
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
    looking: "Une seconde",
    offline: "Hors ligne",
    blocked: "Rien n’est venu",
    silence: "Pas de signal",
    silenceBody: "Spotify ne répond pas",
    previous: "Disque précédent",
    next: "Disque suivant",
  },
};

const now = { en, fr };
export default now;
