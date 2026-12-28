import { homeOf, orderPlaces, type PlaceRow } from "@/lib/content";

/* ───────────────────────────── the places ─────────────────────────────
   The Atlas draws whatever the database holds (usePlaces), so everything
   here is a function of that list. Each place carries the country it
   belongs to (the Canaries are Spain, Northern Ireland is the UK) and its
   continent, so the stats count countries and continents honestly. */

/** A stand-in home for an empty list (the database always has one). */
const NOWHERE: PlaceRow = {
  id: "home",
  name: { en: "Home", fr: "Chez moi" },
  region: { en: "", fr: "" },
  lat: 43.6047,
  lon: 1.4442,
  status: "been",
  home: true,
  iso: "FR",
  continent: "europe",
  sort: 0,
};

export type Atlas = {
  /** display order everywhere: home first, then been, then next */
  ordered: PlaceRow[];
  home: PlaceRow;
  /** home first, then the rest */
  been: PlaceRow[];
  next: PlaceRow[];
  byId: (id: string | null | undefined) => PlaceRow | undefined;
};

/** Everything the Atlas derives from the list (memoise it: see useAtlas). */
export function atlasOf(places: readonly PlaceRow[]): Atlas {
  const ordered = orderPlaces(places);
  const home = homeOf(ordered) ?? NOWHERE;
  const been = ordered.filter((p) => p.status === "been");
  const next = ordered.filter((p) => p.status === "want");
  const ids = new Map(ordered.map((p) => [p.id, p]));
  return { ordered, home, been, next, byId: (id) => (id ? ids.get(id) : undefined) };
}

/* ───────────────────────────── trip stats ───────────────────────────── */

/* the landmass lookups (worldGrid, isLand, tileFor) are in land.ts */
