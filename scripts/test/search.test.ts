/**
 * Search: what comes first, and what isn't an answer.
 *
 *   npx tsx --conditions=react-server --test scripts/test/search.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { find, score } from "../../src/components/ui/search";
import { BROAD, NARROW, fill, wide } from "../../src/lib/letters";

const cards = [
  { id: "app-atlas", label: "Atlas", group: "In the room", keywords: "travel map globe" },
  { id: "app-now", label: "Now", group: "In the room", keywords: "music listening" },
  { id: "post-1", label: "Ricing a laptop", group: "Posts", keywords: "hyprland linux" },
  { id: "post-2", label: "A lap around Lac d’Annecy à vélo", group: "Posts", keywords: "" },
  { id: "place-br", label: "São Paulo", group: "Places", keywords: "brazil atlas travel" },
  { id: "ln-github", label: "GitHub", group: "Elsewhere", keywords: "code repos" },
];
const ids = (q: string) => find(cards, q).map((c) => c.id);

test("the thing with that name comes before the things that mention it", () => {
  assert.deepEqual(ids("atlas"), ["app-atlas", "place-br"]);
  assert.equal(ids("lapt")[0], "post-1");
  assert.equal(ids("lap")[0], "post-2");
  assert.equal(ids("lac")[0], "post-2");
});

test("accents, capitals and punctuation don't matter", () => {
  assert.equal(ids("SAO pau")[0], "place-br");
  assert.equal(ids("velo")[0], "post-2");
  assert.equal(ids("d'annecy")[0], "post-2");
});

test("every word has to be there", () => {
  assert.deepEqual(ids("ricing globe"), []);
  assert.equal(ids("laptop hyprland")[0], "post-1");
});

test("a few letters in order find a name, not any long text", () => {
  assert.equal(ids("ghb")[0], "ln-github");
  assert.deepEqual(ids("xq"), []);
  assert.equal(score(cards[2], "ntl"), 0);
});

test("a poster says the whole name, inside its sheet, in letters the typeface has", () => {
  for (const name of ["Euclide", "Dos Moos", "Standard Notes server", "Epitech setup for Arch", "16:02 in Toulouse", "X"]) {
    const lines = fill(name, 130, 80);
    assert.equal(lines.map((l) => l.text).join(" "), name);
    for (const l of lines) {
      assert.ok(l.y <= 80.01, `${name}: "${l.text}" stands on the sheet`);
      assert.ok(l.stretch >= NARROW && l.stretch <= BROAD);
    }
  }
  // a long name is broken where its lines come out even
  assert.deepEqual(fill("Dos Moos", 130, 80).map((l) => l.text), ["Dos", "Moos"]);
  assert.ok(wide("mmm") > wide("iii"));
});
