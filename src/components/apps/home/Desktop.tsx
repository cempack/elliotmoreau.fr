"use client";

import "./desktop.css";
import type { PushHistory } from "@/lib/github";
import dynamic from "next/dynamic";
import { RoomHome } from "@/components/room/RoomHome";
import { useClassic } from "./deskMode";
const ClassicDesktop = dynamic(() => import("./desktop/DesktopScene").then((m) => m.ClassicDesktop), {
  loading: () => <RoomHome />,
});

/** `/`: one screen, like a real desktop. Nothing scrolls. */
export function Desktop({ pushes }: { pushes: PushHistory | null }) {
  return useClassic() ? <ClassicDesktop pushes={pushes} /> : <RoomHome />;
}
