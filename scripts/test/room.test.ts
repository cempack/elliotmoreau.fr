import { test } from "node:test";
import assert from "node:assert/strict";
import { roomCamera } from "@/components/apps/home/room/round/scene";
import { roomPainter, type RoomInput } from "@/components/apps/home/room/round/painter";

const change: RoomInput = {
  state: { phase: "dusk", lamp: true, rain: false, posts: 3, places: 4, hour: 15, minute: 20, playing: true },
  art: null,
};

test("a reduced-motion drag turns the room without a throw", () => {
  const view = roomCamera(true);
  const rest = view.step(0);
  view.grab();
  view.turn(30, 0, 20);
  const drag = view.step(0);
  assert.notEqual(drag.yaw, rest.yaw);
  assert.equal(drag.moving, true);
  assert.equal(drag.coasting, false);
  view.release(false);
  assert.deepEqual(view.step(0.05), { ...drag, moving: false });
});

test("a throw settles and the room restores clickable objects at full resolution", () => {
  const view = roomCamera(false);
  const paint = roomPainter();
  const full = { w: 480, h: 300, top: 40, bottom: 740, cell: 3 };
  const still = paint({ ...full, change, pose: view.step(0) });
  assert.ok(still.boxes?.computer);
  view.grab();
  view.turn(6, 2, 40);
  view.release(false);
  let pose = view.step(0.016);
  assert.ok(pose.coasting);
  const turn = paint({
    ...full,
    w: 288,
    h: 180,
    cell: 5,
    pose,
    buffer: structuredClone(still.buffer, { transfer: [still.buffer] }),
  });
  assert.equal(turn.boxes, null);
  assert.equal(turn.buffer.byteLength, 288 * 180 * 4);
  for (let i = 0; i < 180 && pose.coasting; i++) pose = view.step(1 / 60);
  assert.equal(pose.moving, false);
  const final = paint({ ...full, pose, buffer: turn.buffer });
  assert.ok(final.boxes?.computer);
  assert.equal(final.buffer.byteLength, 480 * 300 * 4);
  assert.notDeepEqual(final.boxes.computer, still.boxes.computer);
});
