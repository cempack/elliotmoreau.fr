/**
 * Search: what comes first, and what isn't an answer.
 *
 *   npx tsx --conditions=react-server --test scripts/test/search.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { find, found, score } from "../../src/components/ui/search";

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

test("the typed letters are underlined where they are", () => {
  assert.deepEqual(found("São Paulo", "sao"), [0, 3]);
  assert.deepEqual(found("Ricing a laptop", "lap"), [9, 12]);
  assert.equal(found("Atlas", "travel"), null);
});
