import { Box3, BufferAttribute, BufferGeometry, Mesh, Vector3 } from "three";

/**
 * The part of these things that is in a box, as things of their own. To ask
 * where a few rays land, looking through all of the room's walls for each of
 * them takes long enough to be felt; this looks through them once.
 */
export function near(all: readonly Mesh[], box: Box3) {
  const v = new Vector3();
  const of = new Box3();
  return all.flatMap((m) => {
    const { geometry } = m;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const index = geometry.getIndex();
    if (!index || !box.intersectsBox(geometry.boundingBox!)) return [];
    const p = geometry.getAttribute("position");
    const keep: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      of.makeEmpty();
      for (const k of [a, b, c]) of.expandByPoint(v.fromBufferAttribute(p, k));
      if (box.intersectsBox(of)) keep.push(a, b, c);
    }
    if (!keep.length) return [];
    const g = new BufferGeometry();
    for (const [name, at] of Object.entries(geometry.attributes)) g.setAttribute(name, at);
    g.setIndex(new BufferAttribute(new Uint32Array(keep), 1));
    // (these have the room's own place, turned and moved by nothing)
    return [new Mesh(g, m.material)];
  });
}
