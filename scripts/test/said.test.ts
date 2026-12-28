import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { saidIn } from "../../src/components/apps/admin/said";

const sources = ["content/validate.ts", "content/index.ts", "blog/index.ts"].map((f) => readFileSync(new URL(`../../src/server/${f}`, import.meta.url), "utf8")).join("\n");

test("every message the server refuses a write with has its French", () => {
  const said = [...sources.matchAll(/(?:ContentError\(|\bfail\([^\n]*?)("(?:Expected|[A-Z])[^"\n]*[.]"|`[A-Z][^`\n]*(?:`[^`\n]*`[^`\n]*)*`)/g)].flatMap((m) => [...m[0].matchAll(/"([A-Z][^"]+)"|`([A-Z](?:\$\{[^\n]*?\}(?=[ .]|`)|[^`$])*)`/g)].map((x) => x[1] ?? x[2]));
  assert.ok(said.length > 40, `only found ${said.length}`);
  for (const s of new Set(said)) {
    // (a template in a template: below)
    if (s.startsWith("Keep exactly")) continue;
    const message = s.replace(/\$\{[^\n]*?\}(?=[ .]|$)/g, "7");
    assert.notEqual(saidIn("fr", message), message, message);
  }
});
test("numbers and names are kept, and what isn't known stays", () => {
  assert.equal(saidIn("fr", "Must be between -90 and 90."), "Il faut une valeur entre -90 et 90.");
  assert.equal(saidIn("fr", "Unknown place: narnia"), "Endroit inconnu : narnia");
  assert.equal(saidIn("fr", "Keep exactly these placeholders: {n} {title}."), "Garde exactement ces repères : {n} {title}.");
  assert.equal(saidIn("fr", "535 Authentication failed"), "535 Authentication failed");
  assert.equal(saidIn("en", "Not a real date."), "Not a real date.");
});
