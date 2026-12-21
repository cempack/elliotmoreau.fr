"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { useFinePointer } from "@/hooks/env";
import { useSound } from "@/lib/sound";
import { SunHandle } from "./desktop/SunHandle";
import { LitWindow, Room } from "./room/Room";
import "./window-desk.css";

export function WindowDesk() {
  const { t } = useI18n();
  const fine = useFinePointer();
  const { blip } = useSound();
  const [lit, setLit] = useState(true);
  return (
    <section className="app-home-scene window-desk" aria-label={t.home.desktop} data-lit={lit}>
      <button type="button" className="wd-garland" aria-label={t.home.deskLights} aria-pressed={lit}
        onClick={() => {setLit(!lit); blip("toggle");}}>
        {[0, 1].map((side) => (
          <span key={side} aria-hidden>
            <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d="M0 0 Q50 200 100 0" fill="none" stroke="#181318" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            {Array.from({ length: 13 }, (_, i) => {
              const x = (i + 0.5) / 13;
              return <i key={i} style={{ left: x * 100 + "%", top: 400 * x * (1 - x) + "%" }} />;
            })}
          </span>
        ))}
      </button>
      <div className="wd-heading">
        <h1 className={t.home.name === "Elliot Moreau" ? "wd-wordmark" : undefined}>{t.home.name}</h1>
        <p>{t.home.role}</p>
      </div>
      {fine && <SunHandle />}
      <LitWindow windowDesk />
      <Room />
    </section>
  );
}
