/** Paints off the main thread: { id, ...Painting } in, { id, px } out (the pixels handed over, not copied). */
import { paint, type Painting } from "./paint";

type Scope = {
  onmessage: ((e: MessageEvent<Painting & { id: number }>) => void) | null;
  postMessage: (message: { id: number; px: Uint32Array }, transfer: Transferable[]) => void;
};
const scope = self as unknown as Scope;

scope.onmessage = (e) => {
  const px = paint(e.data);
  scope.postMessage({ id: e.data.id, px }, [px.buffer]);
};
