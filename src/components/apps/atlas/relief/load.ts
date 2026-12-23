import type { PlaceRow } from "@/lib/content";

/** a piece of land as a grid of heights (src/server/relief) */
export type ReliefData = {
  W: number;
  H: number;
  max: number;
  top: number;
  b: [number, number, number, number];
  km: number;
  d: string;
};

/** reliefs fetched this visit, by place and where it is (an edited place asks again) */
const requests = new Map<string, Promise<ReliefData | null>>();

/** the land of a place, or of the trip through it when its stops are known; `whole`: Ireland on both sides of the border */
export function loadRelief(p: PlaceRow, whole: boolean) {
  const v = `${p.iso},${p.lat},${p.lon}`;
  const key = `${p.id}|${v}|${whole}`;
  let hit = requests.get(key);
  if (!hit) {
    const own =
      p.id === "canada" && p.iso === "CA" && p.status === "been" && !p.home
        ? import("./canada.json").then((m) => m.default as ReliefData)
        : whole
          ? import("./ireland.json").then((m) => m.default as ReliefData)
          : null;
    hit = (
      own ??
      fetch(`/api/relief?place=${encodeURIComponent(p.id)}&v=${encodeURIComponent(v)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { relief?: ReliefData } | null) => j?.relief ?? null)
    )
      .catch(() => null)
      .then((r) => {
        if (!r) requests.delete(key);
        return r;
      });
    requests.set(key, hit);
  }
  return hit;
}
