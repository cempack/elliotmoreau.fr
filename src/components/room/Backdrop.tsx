"use client";

import dynamic from "next/dynamic";
import { useClassic } from "../apps/home/deskMode";
import { Arriving } from "./Arriving";
import { Edges } from "./Edges";
import { RoomLayer } from "./RoomLayer";

const Wallpaper = dynamic(() => import("../os/Wallpaper").then((m) => m.Wallpaper), { ssr: false });

/** What stands behind the site: the room, or the painted city for whoever keeps the classic desktop. */
export function Backdrop() {
  return useClassic() ? (
    <Wallpaper />
  ) : (
    <>
      <RoomLayer />
      <Arriving />
      <Edges />
    </>
  );
}
