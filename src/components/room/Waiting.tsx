"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { Unroll } from "../os/intro/Unroll";
import { useRoomStatus } from "./stage";

/** While a photo stands in for the room and its 3D is on its way: Poupie unrolls a small rug by the Dock. */
export function Waiting() {
  const { lang } = useI18n();
  const status = useRoomStatus();
  // on a fast line there's nothing to wait for, so nothing to show
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setLate(true), 900);
    return () => window.clearTimeout(id);
  }, []);
  if (status !== "wait" || !late) return null;
  return (
    <div className="room-waiting">
      <span className="sr-only">{lang === "fr" ? "Chargement de la pièce" : "Loading the room"}</span>
      <Unroll />
    </div>
  );
}
