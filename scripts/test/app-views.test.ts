import { test } from "node:test";
import assert from "node:assert/strict";
import { layout, colour } from "@/components/apps/work/skyline";
import { terrain, routes } from "@/components/apps/atlas/terrain";
import { FIXTURE_REPOS } from "@/lib/fixtures";
import seed from "@/server/relief/seed.json";

test("the city gives each visible repository a separate plot and puts the first one in the centre", () => {
  for (const n of [0, 1, 4, 14, 22, 23, 100]) {
    const repos = Array.from({ length: n }, (_, i) => ({
      ...FIXTURE_REPOS[i % FIXTURE_REPOS.length],
      name: String(i),
    }));
    const city = layout(repos);
    assert.deepEqual(city, layout(repos));
    assert.equal(new Set(city.map((l) => [l.x, l.y].join(","))).size, n);
    assert.equal(city.length, n);
    if (!n) continue;
    assert.equal(city.find((l) => l.main)?.repo, repos[0]);
    assert.ok(
      city.every((l) => l.left > 0 && l.left < 100 && l.top > 0 && l.top < 100),
    );
  }
});

test("repository size affects height and language determines light colour", () => {
  const project = FIXTURE_REPOS[0];
  const city = layout([
    project,
    { ...project, size: 100 },
    { ...project, size: 2000 },
  ]);
  assert.ok(city.find((l) => l.n === 2)!.h > city.find((l) => l.n === 1)!.h);
  assert.notEqual(colour("Python"), colour("Go"));
  assert.equal(colour("constructor"), colour("unknown"));
});

test("terrain pins follow the camera, with the selected stop centred on desktop and phone", () => {
  const jp = seed["JP:25"];
  const map = { ...jp, b: jp.b as [number, number, number, number] };
  const stops = routes.japan;
  for (const [w, h] of [
    [360, 620],
    [1120, 664],
  ]) {
    const overview = terrain(map, stops, w, h, 0.32, 1, -1);
    assert.ok(
      overview.points.every(({ x, y }) => x > 0 && y > 0 && x < w && y < h),
    );
    for (const angle of [0, 0.45, Math.PI]) {
      for (let i = 0; i < stops.length; i++) {
        const { points } = terrain(map, stops, w, h, angle, 2.25, i);
        assert.ok(Math.abs(points[i].x - w / 2) < 0.01);
        assert.ok(points[i].y > 0 && points[i].y < h);
      }
    }
  }
});
