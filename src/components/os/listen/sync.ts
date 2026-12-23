/** Where Elliot is in the song, from answers that are a little late. */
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
