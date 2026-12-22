/**
 * What a typed query finds among the cards, best first. Pure, so that it
 * can be tested, and quick: every card's words are folded once.
 */

export type Findable = { id: string; label: string; group: string; keywords?: string };
type Words = { label: string; first: string[]; more: string[] };

/** lower case, no accents, no punctuation: "Été à São Paulo" and "ete a sao paulo" are the same words */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const folded = new WeakMap<Findable, Words>();
function wordsOf(c: Findable): Words {
  let w = folded.get(c);
  if (!w) {
    const label = norm(c.label);
    folded.set(c, (w = { label, first: label.split(" "), more: norm(`${c.keywords ?? ""} ${c.group}`).split(" ") }));
  }
  return w;
}

/** how well a card answers, 0 when it doesn't; every word typed has to be found somewhere */
export function score(c: Findable, query: string) {
  const q = norm(query);
  if (!q) return 0;
  const { label, first, more } = wordsOf(c);
  if (label === q) return 100;
  if (label.startsWith(q)) return 90;
  let worst = 80;
  for (const t of q.split(" ")) {
    const s = first.includes(t)
      ? 80
      : first.some((w) => w.startsWith(t))
        ? 70
        : more.includes(t)
          ? 60
          : t.length > 1 && more.some((w) => w.startsWith(t))
            ? 45
            : t.length > 2 && label.includes(t)
              ? 40
              : // the letters in order, from the first: "ghb" is GitHub
                t.length > 1 && !q.includes(" ") && initials(label, t)
                ? 20
                : 0;
    if (!s) return 0;
    worst = Math.min(worst, s);
  }
  return worst;
}

function initials(label: string, t: string) {
  if (label[0] !== t[0]) return false;
  let i = 0;
  for (const ch of label) if (ch === t[i]) i++;
  return i === t.length;
}

/** the cards that answer, the best group in front, `most` to a group */
export function find<C extends Findable>(cards: readonly C[], query: string, most = 8): C[] {
  const groups = new Map<string, { best: number; hits: { c: C; s: number }[] }>();
  for (const c of cards) {
    const s = score(c, query);
    if (!s) continue;
    const g = groups.get(c.group) ?? { best: 0, hits: [] };
    g.best = Math.max(g.best, s);
    g.hits.push({ c, s });
    groups.set(c.group, g);
  }
  // (sorting keeps the order things came in for equals: the newest post stays first)
  return [...groups.values()]
    .sort((a, b) => b.best - a.best)
    .flatMap((g) => g.hits.sort((a, b) => b.s - a.s).slice(0, most))
    .map((h) => h.c);
}

/** where in the title the first word typed is, to underline it */
export function found(label: string, query: string): [number, number] | null {
  const t = query.trim().split(/\s+/)[0];
  if (!t) return null;
  // folding keeps one letter for one letter, so places in the folded title are places in the title
  const flat = (s: string) => [...s].map((ch) => ch.normalize("NFD")[0].toLowerCase()).join("");
  const at = flat(label).indexOf(flat(t));
  return at < 0 ? null : [at, at + [...t].length];
}
