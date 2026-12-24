import { test } from "node:test";
import assert from "node:assert/strict";
import { glassOf, seedOf } from "../../src/lib/crystal";

test("a project's crystals are its own, and always the same", () => {
  assert.equal(seedOf("facteur"), seedOf("facteur"));
  assert.notEqual(seedOf("codego"), seedOf("codegp"));
  for (const name of ["", "été", "a".repeat(100), "一"]) assert.ok(glassOf(name)[1] > glassOf(name)[0]);
});
test("the seven projects without a picture each have a colour of their own", () => {
  const names = ["facteur", "epitech.nvim", "omarchy-zipline", "flarespeed", "CAI-Monitoring", "standard-notes-project", "codego"];
  assert.equal(new Set(names.map(glassOf)).size, names.length);
});
