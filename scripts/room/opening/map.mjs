/**
 * node scripts/room/opening/map.mjs <base url> <folder>
 *
 * Reads the live room for map.py, and takes the home photos in the same breath, so that every grain
 * finds its own spot on them: position and object behind each pixel, for each shape and hour. Then:
 * python3 scripts/room/opening/map.py <folder>, and npm run opening. Do this whenever the furniture
 * or the home camera moves, after stills.mjs. Needs the site running and Playwright's Chromium.
 */
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const sharp = require("sharp");

const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function read(shape, [width, height], sky) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  await page.addInitScript((s) => {
    sessionStorage.setItem("em-intro", String(Date.now()));
    sessionStorage.setItem("em-room", "on");
    // the posts' shelf empty, and the room within reach (room/RoomLayer.tsx)
    sessionStorage.setItem("em-still", "1");
    localStorage.setItem("em-sky", s);
  }, sky);
  await page.goto(base, { waitUntil: "commit" });
  await page.waitForFunction(() => window.emRoom && "room" in document.documentElement.dataset);
  // the globe and the wall map get their print a little later
  await page.waitForFunction(() => {
    const worn = new Set();
    window.emRoom.scene.traverse((m) => worn.add(m.material?.name));
    return worn.has("atlas-globe") && worn.has("atlas-wall");
  });
  await page.waitForTimeout(3500);
  const got = await page.evaluate(([W, H]) => {
    const R = window.emRoom;
    window.requestAnimationFrame = () => 0;
    R.draw();
    const photo = R.gl.domElement.toDataURL("image/png");
    const node = new Map();
    for (const [name, list] of R.parts) for (const m of list) node.set(m, name);
    const kept = [];
    const names = [];
    const Shader = R.finish.constructor;
    // position, then distance and number: two pictures of whole floats
    const look = (n) =>
      new Shader({
        side: 2,
        uniforms: { n: { value: n }, second: { value: 0 } },
        vertexShader: "varying vec3 w; varying float d; void main(){ vec4 a = modelMatrix*vec4(position,1.); w = a.xyz; vec4 v = viewMatrix*a; d = -v.z; gl_Position = projectionMatrix*v; }",
        fragmentShader: "varying vec3 w; varying float d; uniform float n, second; void main(){ gl_FragColor = second > .5 ? vec4(d, n, 0., 1.) : vec4(w, d); }",
      });
    R.scene.traverse((m) => {
      if (!m.isMesh) return;
      if (m.material.transparent && !m.material.map && !/lantern/.test(m.material.name || "")) m.visible = false;
      else {
        names.push(`${node.get(m) ?? "-"}/${m.material.name || m.material.type}`);
        m.material = look(names.length);
        kept.push(m.material);
      }
    });
    const rt = new R.rt.constructor(W, H, { type: 1015, minFilter: 1003, magFilter: 1003 });
    const shoot = (second) => {
      for (const m of kept) m.uniforms.second.value = second;
      R.gl.setRenderTarget(rt);
      R.gl.setClearColor(0, 0);
      R.gl.clear();
      R.gl.render(R.scene, R.camera);
      const a = new Float32Array(W * H * 4);
      R.gl.readRenderTargetPixels(rt, 0, 0, W, H, a);
      const bytes = new Uint8Array(a.buffer);
      let s = "";
      for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(s);
    };
    return { photo, places: shoot(0), things: shoot(1), names, v: R.camera.matrixWorldInverse.elements, p: R.camera.projectionMatrix.elements, w: W, h: H };
  }, [width, height]);
  const { photo, places, things, ...head } = got;
  writeFileSync(`${out}/${shape}-${sky}.f32`, Buffer.from(places, "base64"));
  writeFileSync(`${out}/i-${shape}-${sky}.f32`, Buffer.from(things, "base64"));
  writeFileSync(`${out}/${shape}-${sky}.json`, JSON.stringify(head));
  const tall = shape === "tall";
  await sharp(Buffer.from(photo.split(",")[1], "base64"))
    .webp({ quality: tall ? 74 : 78, effort: 6 })
    .toFile(new URL(`../../../public/room/still-home-${sky}${tall ? "-tall" : ""}.webp`, import.meta.url).pathname);
  await context.close();
  console.log(shape, sky);
}
const jobs = ["day", "dusk", "night"].flatMap((sky) => [["wide", [2064, 960], sky], ["tall", [760, 1810], sky]]);
const next = async () => {
  for (let j; (j = jobs.shift()); ) await read(...j);
};
await Promise.all([next(), next(), next()]);
await browser.close();
