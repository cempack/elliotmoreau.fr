"use client";

import "./arriving.css";
import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n/client";
import { loaded, useRoomStatus } from "./stage";

/**
 * While what is behind the page is still a photo: Poupie runs along a line that fills up as the
 * room arrives. She runs by transform alone, so she keeps running whatever
 * the page is busy with. The opening has its own way to say it.
 */
export function Arriving() {
  const { lang } = useI18n();
  const status = useRoomStatus();
  const track = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (status !== "wait") return;
    const tell = () => track.current?.style.setProperty("--done", loaded.get().toFixed(3));
    tell();
    return loaded.subscribe(tell);
  }, [status]);
  if (status === "off") return null;
  return (
    <div className="arriving" data-there={status === "on" || undefined} role="status">
      <span ref={track} className="arriving-track" aria-hidden>
        <i />
        <b>
          <em />
        </b>
      </span>
      {status === "wait" && <small>{lang === "fr" ? "La pièce arrive" : "The room is coming"}</small>}
    </div>
  );
}
