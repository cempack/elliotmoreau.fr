"use client";

import "./console.css";
import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { useTerminal } from "@/components/os/Terminal";
import { overRug } from "@/components/room/rug";
import { useRoom, useRoomStatus } from "@/components/room/stage";
import { useMedia } from "@/hooks/env";
import { useI18n } from "@/i18n/client";
import { facing } from "./frame";
import { useKeyboardRoom } from "./useKeyboardRoom";

const TerminalScreen = dynamic(() => import("@/components/os/terminal/View").then((m) => m.TerminalScreen), { ssr: false });

/**
 * The Terminal runs on the old computer on the desk: the camera sits down in
 * front of it, and the page lies on its glass (frame.ts and console.css do
 * the same sums). On a phone, or without 3D, it's a flat screen instead.
 */
export function Console() {
  const { t } = useI18n();
  const { setOpen } = useTerminal();
  const room = useRoom();
  const flat = useRoomStatus() === "off";
  const wide = useMedia("(min-width: 1024px) and (min-height: 560px)");
  const root = useRef<HTMLElement>(null);
  useKeyboardRoom(root);
  useEffect(() => {
    return room?.seat("work", (W, H) => (wide ? facing(room.tube, W, H) : overRug(W, H, 0.2)), 0.8);
  }, [room, wide]);

  return (
    <section
      ref={root}
      className="scene con"
      data-flat={flat || undefined}
      aria-label={t.system.term.title}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        e.preventDefault();
        setOpen(false);
      }}
    >
      <h1 className="sr-only">{t.system.term.title}</h1>
      <div className="con-glass">
        <TerminalScreen />
      </div>
    </section>
  );
}
