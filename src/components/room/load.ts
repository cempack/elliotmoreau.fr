import { BufferAttribute, BufferGeometry, Matrix4, type Texture } from "three";
import type { City } from "../os/wallpaper/city";
import { readRoom, type RawRoom } from "./read";
import type { Answer, Ask, Pixels } from "./unpack.worker";

/**
 * Brings in the room's models (public/room/room.bin, written by
 * scripts/room/pack.py) and its pictures. All the unpacking is done by a
 * worker, so the page never stops for it; where there is none, or it fails,
 * the page does it itself, a little at a time.
 */

export type { RoomMaterial } from "./read";
export type RoomPart = { node: string; mat: string; mapped: boolean; geometry: BufferGeometry };
export type RoomFile = Omit<RawRoom, "parts" | "pivots"> & { parts: RoomPart[]; pivots: Map<string, Matrix4> };

type Got = Exclude<Answer, { part: number }>;
let worker: Worker | null | undefined;
let seq = 0;
const waiting = new Map<number, { got: (a: Got) => void; progress?: (part: number) => void }>();
/** nothing more will come from it */
function lost() {
  worker?.terminate();
  worker = null;
  const all = [...waiting];
  waiting.clear();
  for (const [id, w] of all) w.got({ id, failed: "no worker" });
}
function helper() {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./unpack.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      const w = waiting.get(data.id);
      if ("part" in data) return w?.progress?.(data.part);
      waiting.delete(data.id);
      w?.got(data);
    };
    worker.onerror = lost;
  } catch {
    worker = null;
  }
  return worker;
}
/** each kind of question without its number */
type Question = Ask extends infer A ? (A extends Ask ? Omit<A, "id"> : never) : never;
function ask(q: Question, progress?: (part: number) => void) {
  const to = helper();
  return new Promise<Got>((got) => {
    const id = ++seq;
    if (!to) return got({ id, failed: "no worker" });
    waiting.set(id, { got, progress });
    to.postMessage({ id, ...q });
  });
}
const absolute = (url: string) => new URL(url, window.location.href).href;

export async function loadRoom(url: string, progress?: (part: number) => void): Promise<RoomFile> {
  const a = await ask({ room: absolute(url) }, progress);
  const raw = "room" in a ? a.room : await readRoom(url, progress, () => new Promise((f) => window.setTimeout(f)));
  const parts = raw.parts.map(({ node, mat, mapped, attributes, index }): RoomPart => {
    const geometry = new BufferGeometry();
    for (const [name, values, size, whole] of attributes) geometry.setAttribute(name, new BufferAttribute(values, size, whole));
    geometry.setIndex(new BufferAttribute(index, 1));
    return { node, mat, mapped, geometry };
  });
  return { ...raw, parts, pivots: new Map(Object.entries(raw.pivots).map(([k, v]) => [k, new Matrix4().fromArray(v)])) };
}

/** the pixel city, drawn but not lit yet */
export async function city(w: number, h: number): Promise<City> {
  const a = await ask({ city: [w, h] });
  return "city" in a ? a.city : (await import("../os/wallpaper/city")).buildCity(w, h);
}

/** a picture unpacked and, unless said otherwise, upside down as the graphics card wants it */
export type Unpacked = Pixels | HTMLImageElement;
export async function unpack(from: string | Blob, flip = true): Promise<Unpacked> {
  const a = await ask({ picture: typeof from === "string" ? absolute(from) : from, flip });
  if ("pixels" in a) return a.pixels;
  const im = new Image();
  const url = typeof from === "string" ? from : URL.createObjectURL(from);
  im.decoding = "async";
  im.src = url;
  await im.decode();
  if (url !== from) URL.revokeObjectURL(url);
  return im;
}
/** puts it on `t`; the page lets go of its copy as soon as the graphics card has one, but for a small one, which someone may want to read (rug.ts) */
export function fill(t: Texture, p: Unpacked, flip = true) {
  const raw = "data" in p;
  Object.assign(t, { isDataTexture: raw, flipY: flip && !raw });
  t.image = p;
  t.onUpdate = raw && p.width * p.height > 1 << 19
    ? () => {
        t.onUpdate = null;
        t.image = { width: p.width, height: p.height, data: null };
      }
    : null;
  t.needsUpdate = true;
  return t;
}
