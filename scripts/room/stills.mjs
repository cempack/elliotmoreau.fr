/**
 * node scripts/room/stills.mjs [base url]
 *
 * Photographs the live room for each place and light, for the first paint
 * and for whoever can't run it, and notes where its objects are on the
 * photo so the links work before (or without) the real thing. Needs the
 * site running and Playwright's Chromium.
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
/** Now lays its records and keys over the photo, so it's taken in a phone's own window (now/useStage.ts knows its size), on its side too */
const PHONE = { now: { "-tall": [399, 840], "-near": [740, 360] } };
const OUT = new URL("../../public/room/", import.meta.url).pathname;

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const seats = {};
const jobs = [];
for (const place of Object.keys(PLACES))
  if (!only || only === place)
    for (const [shape, size] of Object.entries({ ...SHAPES, ...PHONE[place] })) jobs.push({ place, shape, size, dense: PHONE[place]?.[shape] ? 2 : 1 });

async function shoot({ place, shape, size: [width, height], dense }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dense, reducedMotion: "reduce" });
  await context.addInitScript(() => {
    sessionStorage.setItem("em-intro", "1");
    sessionStorage.setItem("em-room", "on");
    sessionStorage.setItem("em-still", "1");
  });
  const page = await context.newPage();
  for (const sky of SKIES) {
    await page.addInitScript((s) => localStorage.setItem("em-sky", s), sky);
    await page.goto(BASE + PLACES[place], { waitUntil: "load", timeout: 90000 });
    await page.waitForSelector("html[data-room]", { timeout: 120000 });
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
    await page.addStyleTag({ content: "body > *:not(:has(.room-layer)):not(.room-layer), .os-menubar, .os-dock, .os-tabbar, .os-stage, nextjs-portal { visibility: hidden !important }" });
    await page.waitForTimeout(200);
    const png = await page.screenshot();
    await sharp(png).webp({ quality: shape ? 74 : 78, effort: 6 }).toFile(`${OUT}still-${place}-${sky}${shape}.webp`);
  }
  await context.close();
  console.log(place + shape);
}
// two at a time: each draws the whole room in software
const next = async () => {
  for (let j; (j = jobs.shift()); ) await shoot(j);
};
await Promise.all([next(), next()]);
if (seats.wide && seats.tall) writeFileSync(new URL("../../src/components/room/seats.json", import.meta.url), JSON.stringify(seats, null, 1) + "\n");
await browser.close();
