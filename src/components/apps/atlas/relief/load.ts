import type { PlaceRow } from "@/lib/content";
import type { ReliefData } from "./scene";

/** reliefs fetched this visit, by place and where it is (an edited place asks again) */
const requests = new Map<string, Promise<ReliefData | null>>();
export function loadRelief(p: PlaceRow) {
  const v = `${p.iso},${p.lat},${p.lon}`;
  const key = `${p.id}|${v}`;
  let hit = requests.get(key);
  if (!hit) {
    hit = fetch(`/api/relief?place=${encodeURIComponent(p.id)}&v=${encodeURIComponent(v)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { relief?: ReliefData } | null) => j?.relief ?? null)
      .catch(() => null)
      .then((r) => {
        if (!r) requests.delete(key);
        return r;
      });
    requests.set(key, hit);
  }
  return hit;
}
