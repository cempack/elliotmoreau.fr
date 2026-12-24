/**
 * Unpacks the room's models and pictures away from the page. What comes back
 * is ready for the graphics card, so all that is left for the page is to hand
 * it over. The buffers change hands without being copied.
 */
import { buildCity, type City } from "../os/wallpaper/city";
import { readRoom, type RawRoom } from "./read";

export type Ask = { id: number } & ({ room: string } | { picture: string | Blob; flip: boolean } | { city: [number, number] });
export type Pixels = { width: number; height: number; data: Uint8Array<ArrayBuffer> };
export type Answer = { id: number } & ({ part: number } | { room: RawRoom } | { pixels: Pixels } | { city: City } | { failed: string });

const scope = self as unknown as { onmessage: (e: MessageEvent<Ask>) => void; postMessage: (a: Answer, give?: Transferable[]) => void };

async function pixels(from: string | Blob, flip: boolean): Promise<Pixels> {
  let blob = from;
  if (typeof blob === "string") {
    const res = await fetch(blob);
    if (!res.ok) throw new Error(`${res.status}`);
    blob = await res.blob();
  }
  const im = await createImageBitmap(blob, { colorSpaceConversion: "none" });
  const { width, height } = im;
  const g = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true, alpha: false })!;
  if (flip) g.setTransform(1, 0, 0, -1, 0, height);
  g.drawImage(im, 0, 0);
  im.close();
  return { width, height, data: new Uint8Array(g.getImageData(0, 0, width, height).data.buffer) };
}

scope.onmessage = async ({ data: ask }) => {
  const { id } = ask;
  try {
    if ("room" in ask) {
      const room = await readRoom(ask.room, (part) => scope.postMessage({ id, part }));
      scope.postMessage({ id, room }, room.parts.flatMap((p) => [p.index.buffer, ...p.attributes.map((a) => a[1].buffer)]));
    } else if ("city" in ask) {
      const city = buildCity(...ask.city);
      scope.postMessage({ id, city }, [city.idx.buffer, city.vig.buffer, city.yw.buffer, city.codes.buffer]);
    } else {
      const p = await pixels(ask.picture, ask.flip);
      scope.postMessage({ id, pixels: p }, [p.data.buffer]);
    }
  } catch (e) {
    scope.postMessage({ id, failed: String(e) });
  }
};
