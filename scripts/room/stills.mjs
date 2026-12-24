/**
 * node scripts/room/stills.mjs [base url]
 *
 * Photographs the live room for each place and light, for the first paint
 * and for whoever can't run it, and notes where its objects are on the
 * photo so the links work before (or without) the real thing. "404" is no
 * room but the clouds of a wrong address (apps/notfound/aloft.ts), the same
 * at any hour. Needs the site running and Playwright's Chromium.
 */
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const sharp = require("sharp");

const BASE = process.argv[2] ?? "http://localhost:3000";
const only = process.argv[3];
const PLACES = { home: "/", work: "/work", blog: "/blog", now: "/now", atlas: "/atlas", contact: "/contact" };
const SKIES = ["day", "dusk", "night"];
/** wide enough for any desktop; tall for a phone held upright */
const SHAPES = { "": [2064, 960], "-tall": [798, 1680] };
/**
 * Some pages draw over their photo, so it's taken in the window they count on, at the density given last:
 * Atlas stands closer on a phone, the Blog lays its covers on it (apps/writing/shelf.ts), Now its records and keys (now/useStage.ts), on a phone's side too.
 */
const OWN = { home: { "-tall": [760, 1810] }, atlas: { "-tall": [399, 840, 2] }, blog: { "": [1484, 928, 1.4] }, now: { "-tall": [399, 840, 2], "-near": [740, 360, 2] } };
const OUT = new URL("../../public/room/", import.meta.url).pathname;

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const seats = {};
const jobs = [];
for (const place of Object.keys(PLACES))
  if (!only || only === place) for (const [shape, size] of Object.entries({ ...SHAPES, ...OWN[place] })) jobs.push({ place, shape, size });

async function shoot({ place, shape, size: [width, height, deviceScaleFactor = 1] }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, reducedMotion: "reduce" });
  await context.addInitScript(() => {
    sessionStorage.setItem("em-intro", "1");
    sessionStorage.setItem("em-room", "on");
    // the posts' shelf empty (room/Prints.tsx), and the projector's canvas (apps/work/Slideshow.tsx)
    sessionStorage.setItem("em-still", "1");
  });
  const page = await context.newPage();
  for (const sky of SKIES) {
    await page.addInitScript((s) => localStorage.setItem("em-sky", s), sky);
    await page.goto(BASE + PLACES[place], { waitUntil: "load", timeout: 90000 });
    await page.waitForSelector("html[data-room]", { timeout: 120000 });
    // (Atlas keeps its photo up until the globe is dressed)
    await page.waitForFunction(() => !document.querySelector("[data-wait]"), null, { timeout: 60000 });
    await page.waitForTimeout(3500);
    if (place === "home" && sky === "day") {
      seats[shape ? "tall" : "wide"] = await page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll(".room-spot")].map((el) => {
            const b = el.getBoundingClientRect();
            const n = (v) => Math.round(v * 1e4) / 1e4;
            return [el.dataset.spot, [n(b.x / innerWidth), n(b.y / innerHeight), n(b.width / innerWidth), n(b.height / innerHeight)]];
          })
        )
      );
    }
    await page.addStyleTag({ content: "body > *:not(:has(.room-layer)):not(.room-layer), .corner, .shelf, .os-stage, nextjs-portal { visibility: hidden !important }" });
    await page.waitForTimeout(200);
    const png = await page.screenshot();
    await sharp(png).webp({ quality: shape ? 74 : 78, effort: 6 }).toFile(`${OUT}still-${place}-${sky}${shape}.webp`);
  }
  // Mail lies its sheet on the one in the photo (apps/contact/place.ts, TALL and BROAD)
  if (place === "contact") console.log(shape || "wide", await page.evaluate(() => document.querySelector(".tw").style.cssText));
  await context.close();
  console.log(place + shape);
}
async function clouds() {
  for (const [name, width, height] of [["wide", 1920, 1000], ["tall", 760, 1500]]) {
    const context = await browser.newContext({ viewport: { width: width / 2, height: height / 2 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
    await context.addInitScript(() => sessionStorage.setItem("em-room", "on"));
    const page = await context.newPage();
    await page.goto(`${BASE}/404`, { waitUntil: "load", timeout: 90000 });
    await page.waitForSelector(".nf[data-live]", { timeout: 60000 });
    await page.addStyleTag({ content: "body *:not(:has(.nf-sky), .nf-sky, .nf-sky *) { visibility: hidden !important }" });
    await page.waitForTimeout(600);
    await sharp(await page.screenshot()).webp({ quality: 72, effort: 6 }).toFile(`${OUT}aloft-${name}.webp`);
    await context.close();
    console.log(`404 ${name}`);
  }
}
// two at a time: each draws the whole room in software
const next = async () => {
  for (let j; (j = jobs.shift()); ) await shoot(j);
};
await Promise.all([next(), next()]);
if (!only || only === "404") await clouds();
if (seats.wide && seats.tall) writeFileSync(new URL("../../src/components/room/seats.json", import.meta.url), JSON.stringify(seats, null, 1) + "\n");
await browser.close();
