/**
 * Which of YouTube's videos is this song? Titles there are written by hand,
 * so the length counts as much as the words: the right upload of a recording
 * is as long as the recording, to a second or two, and only that one can be
 * followed along with what Elliot hears.
 */
export type Wanted = { title: string; artist: string; durationMs?: number };
export type Video = { id: string; title: string; channel: string; /** its length, when known */ seconds?: number; description?: string };

export const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[’'`.]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** the song's own name, without "feat. …", "- 2011 Remaster" or "(Radio Edit)" */
export const core = (title: string) =>
  plain(title.replace(/\s[-–]\s.*(remaster|version|edit|mix|mono|stereo|live).*$/i, "").replace(/[([](feat|ft|with|from|remaster|\d{4} remaster|radio edit|single version|album version).*?[)\]]/gi, "")) || plain(title);

/** another take on the song, unless that's the one that was played */
const OTHER = ["live", "cover", "remix", "karaoke", "instrumental", "nightcore", "slowed", "sped up", "8d", "reaction", "tutorial", "lesson", "acoustic", "mashup", "rehearsal", "extended", "1 hour", "10 hours", "loop", "drum cover", "guitar cover", "teaser", "trailer", "making of"];

/** what an artist's own channel is called besides their name (=): Air's isn't Airbourne's */
const OWN = /^=(vevo|official\w*|officiel\w*|music|musique|musicvideos?|band|tv|channel)?$/;

const has = (text: string, words: string) => ` ${text} `.includes(` ${words} `);

/** how sure it is that this is the song: 0 for no, 30 and up is worth playing */
export function rate(want: Wanted, v: Video): number {
  const title = plain(v.title);
  const channel = plain(v.channel);
  const full = plain(want.title);
  const name = core(want.title);
  if (!has(title, name)) return 0;
  const artists = want.artist.split(",").map(plain).filter(Boolean);
  const lead = artists[0] ?? "";
  const topic = /\s-\s?topic$/i.test(v.channel.trim());
  const joined = (s: string) => s.replace(/ /g, "");
  const own = !!lead && [lead, lead.replace(/^the /, "")].some((l) => OWN.test(joined(channel).replace(joined(l), "=")));
  const official = /\bofficial\b|\bofficiel\b/.test(title);
  // its artist's own channel, YouTube's page of their records, or a label's upload that says so
  if (!own && !(topic && artists.some((a) => has(channel, a))) && !(official && has(title, lead))) return 0;
  // what is on the title besides the song and who plays it
  const rest = artists.reduce((s, a) => s.replace(a, " "), ` ${title} `.replace(name, " "));
  if (OTHER.some((w) => has(rest, w) && !has(full, w))) return 0;
  // and the live one that was played isn't the one from the studio
  if (OTHER.some((w) => has(full, w) && !has(title, w))) return 0;

  let score = 20;
  if (topic) score += 26;
  else if (own) score += 14;
  if (/\bofficial audio\b|\baudio officiel\b/.test(title)) score += 14;
  else if (official) score += 6;
  if (/\blyrics?\b|\bparoles\b|\bvisuali[sz]er\b/.test(title)) score -= 3;
  if (want.durationMs && v.seconds) {
    const off = Math.abs(v.seconds - want.durationMs / 1000);
    if (off > 75) return 0;
    score += off <= 2.5 ? 40 : off <= 6 ? 24 : off <= 15 ? 6 : -6;
  }
  return score;
}

/** the best few, best first */
export const best = (want: Wanted, videos: Video[], keep = 3) =>
  videos
    .map((v) => ({ v, s: rate(want, v) }))
    .filter((x) => x.s >= 30)
    .sort((a, b) => b.s - a.s)
    .slice(0, keep)
    .map((x) => x.v);

/** YouTube's lengths: PT4M3S */
export function seconds(iso: string | undefined) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? "");
  if (!m) return undefined;
  const [d, h, min, s] = m.slice(1).map((n) => Number(n ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

/** the id in any of the ways a YouTube address is written */
export const videoId = (url: string) => /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/))([\w-]{11})/.exec(url)?.[1];
/** the id in a Spotify track's address */
export const songId = (url: string | undefined) => /^https:\/\/open\.spotify\.com\/(?:intl-\w+\/)?track\/(\w+)/.exec(url ?? "")?.[1];
