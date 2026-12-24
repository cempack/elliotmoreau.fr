/**
 * Reads public/room/room.bin (written by scripts/room/pack.py): one gzip
 * holding a JSON head and every mesh as difference-coded whole numbers.
 */

export type RoomMaterial = {
  color: [number, number, number];
  rough: number;
  metal: number;
  map?: string;
  normal?: string;
  orm?: string;
  wrap?: 1;
  pixel?: 1;
  glow?: [number, number, number];
};
type MeshHead = {
  node: string;
  mat: string;
  map: 0 | 1;
  verts: number;
  tris: number;
  lo: number[];
  span: number[];
  tlo?: number[];
  tspan?: number[];
  at: Partial<Record<"p" | "n" | "t" | "l" | "c" | "v" | "i", number>>;
};
type Head = {
  groups: string[];
  peak: Record<string, number>;
  vpeak: Record<string, number>;
  materials: Record<string, RoomMaterial>;
  meshes: MeshHead[];
  pivots: Record<string, number[]>;
};
type Numbers = Float32Array<ArrayBuffer> | Int8Array<ArrayBuffer> | Uint8Array<ArrayBuffer> | Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
/** one mesh as plain numbers: each attribute's name, its values, how many a corner has, and whether they stand for 0 to 1 */
export type RawPart = { node: string; mat: string; mapped: boolean; attributes: [string, Numbers, number, boolean][]; index: Numbers };
export type RawRoom = Omit<Head, "meshes"> & { parts: RawPart[] };

/** the whole file, unzipped; gives up when nothing has come for a while */
async function download(url: string, progress?: (part: number) => void) {
  const stop = new AbortController();
  let quiet = 0;
  const heard = () => {
    self.clearTimeout(quiet);
    quiet = self.setTimeout(() => stop.abort(), 12000);
  };
  heard();
  try {
    return await unzip(url, stop.signal, heard, progress);
  } finally {
    self.clearTimeout(quiet);
  }
}

async function unzip(url: string, signal: AbortSignal, heard: () => void, progress?: (part: number) => void) {
  const res = await fetch(url, { signal });
  if (!res.ok || !res.body) throw new Error(`${url}: ${res.status}`);
  const size = Number(res.headers.get("content-length")) || 0;
  let got = 0;
  const counted = res.body.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(chunk, c) {
        heard();
        got += chunk.length;
        if (size) progress?.(Math.min(1, got / size));
        c.enqueue(chunk);
      },
    })
  );
  return new Uint8Array(await new Response(counted.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

/** `breathe`: called now and then, for a page that has other things to do */
export async function readRoom(url: string, progress?: (part: number) => void, breathe?: () => Promise<void>): Promise<RawRoom> {
  const bytes = await download(url, progress).catch(() => download(`${url}?again`, progress));
  const n = new DataView(bytes.buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n))) as Head;
  const data = bytes.subarray(4 + n);

  /** columns of bytes or of 16-bit numbers, each coded as differences */
  const columns = (at: number, count: number, width: number, wide: boolean) => {
    const total = count * width;
    const out: (Uint8Array | Uint16Array)[] = [];
    for (let k = 0; k < width; k++) {
      const a = wide ? new Uint16Array(count) : new Uint8Array(count);
      let v = 0;
      for (let i = 0, j = at + k * count; i < count; i++, j++) {
        v += wide ? data[j] | (data[j + total] << 8) : data[j];
        a[i] = v;
      }
      out.push(a);
    }
    return out;
  };

  const lights = head.groups.length * 3;
  const part = (m: MeshHead): RawPart => {
    const attributes: RawPart["attributes"] = [];
    const N = m.verts;
    const p = columns(m.at.p!, N, 3, true);
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = m.lo[k] + (p[k][i] / 65535) * m.span[k];
    attributes.push(["position", pos, 3, false]);

    const c = m.at.c == null ? null : columns(m.at.c, N, 5, false);
    const nn = columns(m.at.n!, N, 3, false);
    const nor = new Int8Array(N * 4);
    for (let i = 0; i < N; i++) {
      nor[i * 4] = nn[0][i];
      nor[i * 4 + 1] = nn[1][i];
      nor[i * 4 + 2] = nn[2][i];
    }
    attributes.push(["normal", nor, 4, true]);
    if (c) {
      const col = new Uint8Array(N * 4);
      const met = new Uint8Array(N * 4);
      for (let i = 0; i < N; i++) {
        for (let k = 0; k < 3; k++) col[i * 4 + k] = c[k][i];
        met[i * 4] = c[3][i];
        met[i * 4 + 1] = c[4][i];
      }
      attributes.push(["aColor", col, 4, true]);
      attributes.push(["aSurface", met, 4, true]);
    }
    if (m.at.t != null) {
      const t = columns(m.at.t, N, 2, true);
      const uv = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) uv[i * 2 + k] = m.tlo![k] + (t[k][i] / 65535) * m.tspan![k];
      attributes.push(["uv", uv, 2, false]);
    }
    if (m.at.l != null) {
      const l = columns(m.at.l, N, 2, true);
      const uv = new Uint16Array(N * 2);
      for (let i = 0; i < N; i++) {
        uv[i * 2] = l[0][i];
        uv[i * 2 + 1] = l[1][i];
      }
      attributes.push(["uv1", uv, 2, true]);
    }
    if (m.at.v != null) {
      const v = columns(m.at.v, N, lights, false);
      for (let a = 0; a * 4 < lights; a++) {
        const q = new Uint8Array(N * 4);
        for (let k = 0; k < 4 && a * 4 + k < lights; k++) for (let i = 0; i < N; i++) q[i * 4 + k] = v[a * 4 + k][i];
        attributes.push([`aLight${a}`, q, 4, true]);
      }
    }
    const count = m.tris * 3;
    const index = N > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    let v = 0;
    for (let i = 0, j = m.at.i!; i < count; i++, j++) {
      const z = data[j] | (data[j + count] << 8) | (data[j + count * 2] << 16);
      v += (z >>> 1) ^ -(z & 1);
      index[i] = v;
    }
    return { node: m.node, mat: m.mat, mapped: !!m.map, attributes, index };
  };
  const parts: RawPart[] = [];
  let since = performance.now();
  for (const m of head.meshes) {
    parts.push(part(m));
    if (!breathe || performance.now() - since < 7) continue;
    await breathe();
    since = performance.now();
  }
  return { groups: head.groups, peak: head.peak, vpeak: head.vpeak, materials: head.materials, parts, pivots: head.pivots };
}
