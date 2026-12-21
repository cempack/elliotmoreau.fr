/** npx tsx --conditions=react-server scripts/route-relief.ts
 * The Canada journey fills only a few cells of the postcard-sized relief.
 * Bake a larger tile only for the zoomable terrain.
 */
import { writeFile } from "node:fs/promises";
import { bake, landOf } from "@/server/relief";

async function generate() {
  const ca = landOf("CA", 43.65, -79.38);
  const ie = landOf("IE", 53.35, -6.26);
  const gb = landOf("GB", 54.6, -5.93);
  if (!ca || !ie || !gb) throw new Error("Missing borders");
  const save = async (name: string, data: Awaited<ReturnType<typeof bake>>) =>
    writeFile("src/components/apps/atlas/relief/" + name + ".json", JSON.stringify(data) + "\n");
  // Dublin and Belfast share one continuous landmass for this journey.
  await save("ireland", await bake([...ie.polys, ...gb.polys], 192));
  await save("canada", await bake(ca.polys, 384));
}
void generate();
