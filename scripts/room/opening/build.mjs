/**
 * Puts each opening and its drawing into one small file the page can start before anything else
 * is there: public/room/o-neon.js and o-zoom.js. `npm run opening`, after changing anything here.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { loadBindings, minify } from "next/dist/build/swc/index.js";

await loadBindings();

const here = new URL("./", import.meta.url);
const read = (f) => readFileSync(new URL(f, here), "utf8");
for (const [name, cls, wide, tall] of [
  ["neon", "Neon", "wide", "tall"],
  ["zoom", "Zoom", "zoom-wide", "zoom-tall"],
]) {
  const code = `(()=>{const DATA={wide:${read(`data/${wide}.json`)},tall:${read(`data/${tall}.json`)}};const PICTURES=${name === "zoom"};
${read(`${name}.js`).replace("export class", "class")}
const Opening=${cls};
${read("run.js")}})();`;
  const out = (await minify(code, { compress: true, mangle: true })).code;
  writeFileSync(new URL(`../../../public/room/o-${name}.js`, here), out);
  console.log(name, Math.round(out.length / 1024), "KB,", Math.round(gzipSync(out).length / 1024), "KB sent");
}
