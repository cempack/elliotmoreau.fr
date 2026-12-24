import { BufferAttribute, BufferGeometry } from "three";

const BASE = process.env.ROOM_FILES ?? "/room/";

/** The machine, its tray and the table, as scripts/room/projector.py wrote them; their light is in the picture. */
export async function loadProjector(): Promise<{ still: BufferGeometry; tray: BufferGeometry; light: string }> {
  const res = await fetch(`${BASE}projector.bin`);
  if (!res.ok || !res.body) throw new Error(`projector.bin: ${res.status}`);
  const data = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const n = new DataView(data).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, n))) as { name: "still" | "tray"; verts: number; count: number; lo: number[]; span: number[] }[];
  let at = 4 + n;
  const take = (count: number) => {
    // (after an odd number of these the next may not start on a round byte for a view of its own)
    const a = new Uint16Array(data.slice(at, at + count * 2));
    at += count * 2;
    return a;
  };
  const made = head.map((h) => {
    const p = take(h.verts * 3);
    const pos = new Float32Array(p.length);
    for (let i = 0; i < p.length; i++) pos[i] = h.lo[i % 3] + (p[i] / 65535) * h.span[i % 3];
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("uv", new BufferAttribute(take(h.verts * 2), 2, true));
    g.setIndex(new BufferAttribute(take(h.count), 1));
    return [h.name, g] as const;
  });
  const by = Object.fromEntries(made) as Record<"still" | "tray", BufferGeometry>;
  return { ...by, light: `${BASE}projector.webp` };
}
