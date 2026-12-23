// The stretch of the room's own code that the Terminal writes it with
// (src/components/room/written.ts): node scripts/room/source.mjs
import { readFileSync, writeFileSync } from "node:fs";
const code = readFileSync("src/components/room/room.ts", "utf8").replace(/\s+/g, "").replace(/[^\x20-\x7e]/g, "");
writeFileSync("public/studio/source.txt", code.slice(3000, 3000 + 16384));
