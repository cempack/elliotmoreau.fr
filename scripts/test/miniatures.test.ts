import { test } from "node:test";
import assert from "node:assert/strict";
import { miniature, poses, type Model } from "@/components/apps/home/miniatures";
import { objects } from "@/components/os/dock/objects";

test("each app has its own moving desk object", () => {
  assert.deepEqual(Object.values(objects).sort(), Object.keys(poses).sort());
  for (const id of Object.keys(poses) as Model[]) {
    const paint = miniature(id, 88);
    const first = paint(poses[id]).slice();
    assert.ok(first.some((c, i) => i % 4 === 3 && c === 255));
    assert.notDeepEqual(first, paint(-poses[id] * 0.6, 0.32, 1));
    assert.deepEqual(first, paint(poses[id]));
  }
});

test("powering on the computer leaves the case in place", () => {
  const render = miniature("crt", 168);
  const off = render(0, 0, -1).slice();
  const on = render(0, 0, 0);
  assert.notDeepEqual(on, off);
  for (let i = 3; i < on.length; i += 4) assert.equal(on[i], off[i]);
});
