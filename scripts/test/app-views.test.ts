import { test } from "node:test";
import assert from "node:assert/strict";
import { layout, colour } from "@/components/apps/work/skyline";
import { terrain, tripStops, overview, interpolate } from "@/components/apps/atlas/terrain";
import { FIXTURE_REPOS } from "@/lib/fixtures";
import canada from "@/components/apps/atlas/relief/canada.json";
import ireland from "@/components/apps/atlas/relief/ireland.json";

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
    assert.ok(city.every((l) => l.left > 0 && l.left < 100 && l.top > 0 && l.top < 100));
  }
});

test("repository size affects height and language determines light colour", () => {
  const project = FIXTURE_REPOS[0];
  const city = layout([project, { ...project, size: 100 }, { ...project, size: 2000 }]);
  assert.ok(city.find((l) => l.n === 2)!.h > city.find((l) => l.n === 1)!.h);
  assert.notEqual(colour("Python"), colour("Go"));
  assert.equal(colour("constructor"), colour("unknown"));
});

test("terrain pins follow the camera, with the selected stop centred on desktop and phone", () => {
  const map = { ...canada, b: canada.b as [number, number, number, number] };
  const stops = tripStops({ id: "canada", status: "been", home: false });
  for (const [w, h] of [
    [360, 620],
    [1120, 664],
  ]) {
    const view = terrain(map, stops, w, h, 0.32, overview);
    assert.ok(view.points.every(({ x, y }) => x > 0 && y > 0 && x < w && y < h));
    for (const angle of [0, 0.45, Math.PI]) {
      for (let i = 0; i < stops.length; i++) {
        const { points } = terrain(map, stops, w, h, angle, { zoom: 9, focus: 1, stop: i });
        assert.ok(Math.abs(points[i].x - w / 2) < 0.01);
        assert.ok(points[i].y > 0 && points[i].y < h);
      }
    }
  }
});

test("only remembered journeys have stops, and never for home or upcoming destinations", () => {
  const stops = (id: string) => tripStops({ id, home: false, status: "been" });
  assert.deepEqual(
    stops("canada").map(([city]) => city),
    ["Toronto", "Niagara Falls", "Kingston", "Ottawa", "Montréal", "Québec City"],
  );
  for (const id of ["france", "japan", "canaries", "spain", "russia", "usa", "new-place"])
    assert.deepEqual(stops(id), []);
  for (const id of ["canada", "ireland", "northern-ireland"]) {
    assert.deepEqual(tripStops({ id, home: true, status: "been" }), []);
    assert.deepEqual(tripStops({ id, home: false, status: "want" }), []);
  }
  const trip = stops("ireland");
  assert.deepEqual(trip, stops("northern-ireland"));
  assert.deepEqual(
    trip.map(([city]) => city),
    ["Dublin", "Newcastle", "Belfast", "Back to Dublin"],
  );
  assert.deepEqual(trip[0].slice(1), trip[3].slice(1));
  const {
    b: [west, east, south, north],
    d,
    W,
    H,
  } = ireland;
  assert.equal(atob(d).length, W * H);
  for (const [, lon, lat] of trip) assert.ok(west < lon && lon < east && south < lat && lat < north);
});

test("a route flight can retarget from its intermediate camera without jumping", () => {
  const to = { stop: 4, zoom: 9, focus: 1 };
  const mid = interpolate(overview, to, 0.5);
  assert.equal(mid.stop, 4);
  assert.ok(Math.abs(mid.zoom - 3) < 0.001);
  const resume = interpolate(mid, { ...to, stop: 1 }, 0);
  assert.deepEqual(resume, mid);
});
