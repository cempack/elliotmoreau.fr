/**
 * npx tsx --conditions=react-server scripts/relief-seed.ts
 * Run from the repository root. Reuses the same Natural Earth boundaries
 * and Mapzen terrain tiles as the runtime path for newly added countries.
 */
import { writeFile } from "node:fs/promises";
import { PLACES } from "@/lib/places";
import { bake, landOf } from "@/server/relief";

async function generate() {
  const entries = new Map<string, string>();
  for (const p of PLACES) {
    const land = landOf(p.iso, p.lat, p.lon);
    if (!land) throw new Error(`Missing borders for ${p.id}`);
    const key = `${p.iso}:${land.main}`;
    if (!entries.has(key)) entries.set(key, JSON.stringify(await bake(land.polys)));
  }

  const lines = [...entries.keys()].sort().map((key) => `  "${key}": ${entries.get(key)}`);
  await writeFile("src/server/relief/seed.json", "{\n" + lines.join(",\n") + "\n}\n");
}

void generate();
