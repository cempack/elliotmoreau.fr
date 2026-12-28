"use client";

import { Arriving } from "./Arriving";
import { Edges } from "./Edges";
import { RoomLayer } from "./RoomLayer";

/** What stands behind the site: the room. */
export function Backdrop() {
  return (
    <>
      <RoomLayer />
      <Arriving />
      <Edges />
    </>
  );
}
