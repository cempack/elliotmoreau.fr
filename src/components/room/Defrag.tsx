"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { loaded, useRoomStatus } from "./stage";

const BLOCKS = 40;
/** the order the disk is tidied in: mostly from the left, with strays */
const ORDER = Array.from({ length: BLOCKS }, (_, i) => i + (((i * 37) % 11) - 5) * 1.6);

/** While the room's 3D is on its way and a photo stands in for it: a disk being defragmented, one block for each fortieth that has arrived. */
export function Defrag() {
  const { lang } = useI18n();
  const status = useRoomStatus();
  const share = useSyncExternalStore(loaded.subscribe, loaded.get, () => 0);
  // on a fast line there's nothing to wait for, so nothing to show
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setLate(true), 900);
    return () => window.clearTimeout(id);
  }, []);
  if (status !== "wait" || !late) return null;
  const done = share * BLOCKS;
  return (
    <div className="room-defrag">
      <span className="sr-only">{lang === "fr" ? "Chargement de la pièce" : "Loading the room"}</span>
      <span className="room-defrag-disk">
        {ORDER.map((at, i) => (
          <i key={i} data-s={at < done - 3 ? 2 : at < done ? 1 : 0} />
        ))}
      </span>
    </div>
  );
}
