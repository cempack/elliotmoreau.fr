import { makeRaster, type Raster } from "@/lib/pixel3d";
import { makeRoundRoom, type Pose } from "./scene";
import type { RoomState } from "../state";

export type RoomInput = { state: RoomState; art: Uint32Array | null };
export type Frame = {
  w: number;
  h: number;
  cell: number;
  top: number;
  bottom: number;
  pose: Pose;
  change?: RoomInput;
  buffer?: ArrayBuffer;
};

// Shared by the worker and the synchronous fallback. Keep a depth buffer
// for each resolution, and transfer the colour buffer back and forth.
export function roomPainter() {
  const room = makeRoundRoom();
  const buffers: (Raster | undefined)[] = [];
  return ({ w, h, top, bottom, cell, change, pose, buffer }: Frame) => {
    if (change) room.set(change.state, change.art);
    const slot = Number(pose.moving);
    let r = buffers[slot];
    if (!r || r.w !== w || r.h !== h) r = buffers[slot] = makeRaster(w, h);
    if (buffer?.byteLength === w * h * 4) r.c = new Uint32Array(buffer);
    else if (!r.c.length) r.c = new Uint32Array(w * h);
    room.setBand(top / cell, bottom / cell);
    room.frame(r, pose);
    return {
      w,
      h,
      cell,
      buffer: r.c.buffer as ArrayBuffer,
      boxes: pose.moving ? null : room.boxes(),
    };
  };
}
export type Picture = ReturnType<ReturnType<typeof roomPainter>>;
