/** The sums behind listening along: where Elliot is in the song, and when a visitor's copy of it needs a nudge. */
export type Beat = { url: string; progressMs: number; durationMs: number; playing: boolean; /** when that was, by the server's clock */ at: number };

/** where Elliot is in the song now, in ms */
export function whereNow(b: Beat, clock: number) {
  const p = b.progressMs + (b.playing ? Math.max(0, clock - b.at) : 0);
  return Math.min(b.durationMs || Infinity, Math.max(0, p));
}

/**
 * Each answer about the same stretch of a song puts its start at slightly
 * different moments; the middle one of the last few is steadier than the last.
 * A skip or a jump leaves the others far behind, and starts afresh.
 */
export function steady(starts: number[], next: number) {
  const same = starts.length && Math.abs(starts[starts.length - 1] - next) < 2500 ? [...starts, next].slice(-5) : [next];
  return { starts: same, start: [...same].sort((a, b) => a - b)[same.length >> 1] };
}

/** a difference nobody can hear, as they can't hear both: left alone */
export const NEAR = 2;
/** Elliot has jumped within the song: go there at once */
const FAR = 9;

/**
 * Whether to jump. `off` is how many seconds the visitor is ahead,
 * `since` how long ago the last jump was. A jump can be heard, a second's
 * difference can't: so rarely, and never twice in a row for a small one.
 */
export function shouldJump(off: number, since: number, exact: boolean) {
  const by = Math.abs(off);
  if (by >= (exact ? FAR : 20)) return since > 4;
  return exact && by > NEAR && since > 20;
}

/** a jump lands a little late, by about as much each time: aim ahead by what was missed last time */
export const learn = (lead: number, off: number) => Math.min(4, Math.max(0, lead - off * 0.8));
