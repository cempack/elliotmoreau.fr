import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, COLS, name, plain, reel, river, ROWS, song, type Dots } from "@/components/room/dots";

const lit = (d: Dots) => d.reduce((n, v) => n + v, 0);
const row = (d: Dots, y: number) => Array.from(d.subarray(y * COLS, (y + 1) * COLS), (v) => (v ? "#" : ".")).join("");

test("the name fills the board without touching its edges", () => {
  for (const up of [1, 0, null]) {
    const d = name(up);
    assert.equal(d.length, COLS * ROWS);
    for (let y = 0; y < ROWS; y++) assert.ok(!d[y * COLS] && !d[y * COLS + COLS - 1]);
    assert.ok(!row(d, 0).includes("#") && !row(d, ROWS - 1).includes("#"));
  }
  assert.notDeepEqual(name(1), name(null));
});

test("every minute of the day has a picture of its own", () => {
  const seen = new Set<string>();
  for (let m = 0; m < 24 * 60; m++) seen.add(clock(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, "Toulouse").join(""));
  assert.equal(seen.size, 24 * 60);
});

test("each sky looks different, and the river moves", () => {
  const skies = (["clear", "cloudy", "rain", "fog", "autan"] as const).map((s) => river(s, 0.5, 12, 4).join(""));
  assert.equal(new Set(skies).size, 5);
  assert.notDeepEqual(river("clear", 0.5, 12, 0), river("clear", 0.5, 12, 6));
  assert.ok(lit(river("clear", null, null, 0)) > 100);
});

test("a song keeps to the letters the board has", () => {
  assert.equal(plain("Señorita – “Été” 🎵"), 'Senorita - "Ete"');
  assert.equal(plain("東京"), "");
  assert.equal(reel("Hi", "You"), 0);
  assert.ok(reel("When It Comes To You", "Dire Straits") > 40);
  assert.notDeepEqual(song("When It Comes To You", "Dire Straits", 0, 0), song("When It Comes To You", "Dire Straits", 12, 0));
});
