/** npx tsx --conditions=react-server scripts/route-relief.ts
 * The two trips with stops get a relief of their own: the land they went
 * through, close enough for the stops to stand apart (a whole Canada would
 * put all six on a thumbnail).
 */
import { writeFile } from "node:fs/promises";
import { bake, landOf } from "@/server/relief";

type Poly = NonNullable<ReturnType<typeof landOf>>["polys"][number];
/** west, east, south, north */
type Box = [number, number, number, number];

/** what of these outlines lies in the box: one side cut after the other */
function clip(polys: Poly[], [x0, x1, y0, y1]: Box): Poly[] {
  const sides = [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]] as const;
  return polys.flatMap((p) => {
    const rings = p.rings
      .map((r) => {
        let q = Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]]);
        for (const [k, at, way] of sides) {
          const from = q;
          q = [];
          from.forEach((b, i) => {
            const a = from[(i + from.length - 1) % from.length];
            const [ia, ib] = [(a[k] - at) * way >= 0, (b[k] - at) * way >= 0];
            if (ia !== ib) {
              const t = (at - a[k]) / (b[k] - a[k]);
              q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
            }
            if (ib) q.push(b);
          });
        }
        return Float64Array.from(q.flat());
      })
      .filter((r) => r.length >= 6);
    return rings.length ? [{ ...p, rings, x0, x1, y0, y1 }] : [];
  });
}

/** the Great Lakes belong to both countries' outlines: laid over them, they cut themselves out */
async function lakes(): Promise<Poly[]> {
  const url = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_lakes.geojson";
  const geo = (await (await fetch(url)).json()) as { features: { properties: { scalerank?: number }; geometry: { type: string; coordinates: number[][][] | number[][][][] } }[] };
  return geo.features
    .filter((f) => (f.properties.scalerank ?? 9) <= 1)
    .flatMap((f) => (f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as number[][][][]) : [f.geometry.coordinates as number[][][]]))
    .map((rings) => ({ rings: rings.map((r) => Float64Array.from(r.flatMap((q) => q.slice(0, 2)))), x0: 0, x1: 0, y0: 0, y1: 0, area: 0 }));
}

async function generate() {
  const ca = landOf("CA", 43.65, -79.38);
  const us = landOf("US", 42.9, -76);
  const ie = landOf("IE", 53.35, -6.26);
  const gb = landOf("GB", 54.6, -5.93);
  if (!ca || !us || !ie || !gb) throw new Error("Missing borders");
  const save = async (name: string, data: Awaited<ReturnType<typeof bake>>) =>
    writeFile("src/components/apps/atlas/relief/" + name + ".json", JSON.stringify(data) + "\n");
  // Dublin and Belfast share one continuous landmass for this journey.
  await save("ireland", await bake([...ie.polys, ...gb.polys], 192));
  await save("canada", await bake(clip([...ca.polys, ...us.polys, ...(await lakes())], [-81.2, -69.8, 42.35, 47.7]), 224));
}
void generate();
