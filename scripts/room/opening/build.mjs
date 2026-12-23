/**
 * Puts the opening into one small file the page can start before anything else is there:
 * public/room/o-dust.js. `npm run opening`, after changing anything here.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { loadBindings, minify } from "next/dist/build/swc/index.js";

await loadBindings();

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const code = `(()=>{const DATA=${read("data.json")};
${read("dust.js").replace("export class", "class")}
${read("run.js")}})();`;
const out = (await minify(code, { compress: true, mangle: true })).code;
writeFileSync(new URL("../../../public/room/o-dust.js", import.meta.url), out);
console.log(Math.round(out.length / 1024), "KB,", Math.round(gzipSync(out).length / 1024), "KB sent");
