/**
 * Is this the song? Apple's catalogue has the same title as an album take, on
 * stage, remixed, sung by a tribute band: only the very recording Elliot
 * played will do. So the names have to agree, the kind of take too, and the
 * lengths to a couple of seconds. When in doubt it is not it.
 */
export type Wanted = { title: string; artist: string; album?: string; durationMs?: number };
/** a song as Apple's Search API describes it */
export type Listed = {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  trackTimeMillis?: number;
  previewUrl?: string;
  trackViewUrl?: string;
  trackExplicitness?: string;
};
/** seconds two masterings of one recording may differ by */
const CLOSE = 2.5;

export const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[’'`.]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** what comes after a song's own name: which take, which mastering, who else is on it */
const ASIDE = /\b(re-?master\w*|version|edit|mix|remix\w*|mono|stereo|live|acoustic|acoustique|demo|instrumental|karaoke|bonus|session|unplugged|rework|dub|extended|sped up|slowed|a cappella|orchestral|take \d+|en public|en concert)\b/i;
const GUEST = /^\s*(feat|ft|featuring|with|avec|from)\b/i;
/** the ones that make it another recording */
const TAKES: [string, RegExp][] = [
  ["live", /\b(live|unplugged|en public|en concert|session)\b/i],
  ["remix", /\b(remix\w*|rework|dub|(?!(stereo|mono|original|album|single)\b)\w+ mix)\b/i],
  ["acoustic", /\bacousti\w+/i],
  ["demo", /\bdemo\b/i],
  ["instrumental", /\b(instrumental|karaoke|a cappella|orchestral)\b/i],
  ["pace", /\b(sped up|slowed|extended)\b/i],
  ["edit", /\b(radio|single|video)\s(edit|version|mix)\b|\bedit\b/i],
];

/** a title in two: the song's own name, and what is said about this take of it */
export function apart(title: string) {
  let aside = "";
  let name = title.replace(/[([]([^)\]]*)[)\]]/g, (whole, inside: string) => {
    if (!ASIDE.test(inside) && !GUEST.test(inside)) return whole;
    aside += ` ${inside}`;
    return " ";
  });
  const dash = name.search(/\s[-–]\s/);
  if (dash > 0 && ASIDE.test(name.slice(dash))) {
    aside += ` ${name.slice(dash)}`;
    name = name.slice(0, dash);
  }
  return { name: plain(name) || plain(title), aside };
}
const takes = (aside: string, album = "") => TAKES.filter(([kind, word]) => word.test(aside) || (kind === "live" && /\blive\b/i.test(album))).map(([kind]) => kind).join();

const people = (s: string) => [plain(s), ...s.split(/,|&|\bfeat\.?|\bft\.?|\bet\b|\band\b|\bx\b/i).map(plain)].filter(Boolean);

/** 0: not this recording, or not surely; the higher, the closer */
export function rate(want: Wanted, r: Listed): number {
  if (!r.previewUrl || !r.trackName || !r.artistName || !r.trackTimeMillis || !want.durationMs) return 0;
  const [a, b] = [apart(want.title), apart(r.trackName)];
  if (a.name !== b.name || takes(a.aside, want.album) !== takes(b.aside, r.collectionName)) return 0;
  const lead = plain(want.artist.split(",")[0]);
  if (!lead || !people(r.artistName).includes(lead)) return 0;
  const off = Math.abs(r.trackTimeMillis - want.durationMs) / 1000;
  if (off > CLOSE) return 0;
  const album = apart(want.album ?? "").name;
  return 10 - off * 2 + (album && apart(r.collectionName ?? "").name === album ? 3 : 0) - (r.trackExplicitness === "cleaned" ? 4 : 0);
}

/** the one, or none */
export function pick(want: Wanted, list: Listed[]): Listed | null {
  let best: Listed | null = null;
  let top = 0;
  for (const r of list) {
    const s = rate(want, r);
    if (s > top) [best, top] = [r, s];
  }
  return best;
}

/** what to look for: the name alone finds more takes to choose from than the whole title */
export const query = (w: Wanted) => `${w.artist.split(",")[0].trim()} ${apart(w.title).name}`;

/** the id in a Spotify track's address */
export const songId = (url: string | undefined) => /^https:\/\/open\.spotify\.com\/(?:intl-\w+\/)?track\/(\w+)/.exec(url ?? "")?.[1];
