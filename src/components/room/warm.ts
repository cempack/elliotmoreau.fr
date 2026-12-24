import type { AppId } from "../os/apps";
import { room } from "./stage";

/** An app's piece of the room, and what it needs first: made ahead, it is there when the visitor is. */
const PIECES: Partial<Record<AppId, () => Promise<unknown>>> = {
  work: async () => {
    const { Projector } = await import("../apps/work/projector/Projector");
    const r = room.get();
    if (r) r.fix("projector", (h) => new Projector(h, r));
  },
  now: async () => {
    void import("../os/listen/book").then((b) => b.readBook());
    const [{ Disc }] = await Promise.all([import("../apps/now/disc"), import("../apps/now/sleeves")]);
    const r = room.get();
    if (r) r.fix("disc", (h) => new Disc(h, r));
  },
  atlas: async () => {
    const [{ Country }] = await Promise.all([import("../apps/atlas/country"), import("../apps/atlas/relief/canada.json")]);
    const r = room.get();
    if (r) r.fix("country", (h) => new Country(h, r));
  },
  contact: () => import("../apps/contact/typeset"),
  writing: () => import("../apps/writing/shelfRoom"),
};
const done = new Set<AppId>();

/** once a visit, and only once there is a room to put it in */
export async function warm(id: AppId) {
  const make = PIECES[id];
  if (!make || done.has(id) || !room.get()) return;
  done.add(id);
  try {
    await make();
    await room.get()?.prepare();
  } catch {
    done.delete(id);
  }
}
