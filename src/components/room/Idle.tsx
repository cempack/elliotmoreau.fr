"use client";

import { useReduced } from "@/hooks/env";
import { useRoomEffect } from "./stage";

/** how long the page is left alone before the old computer's screensaver starts */
const PATIENCE = 25_000;
const STEP = 110;

export function Idle() {
  const calm = useReduced();
  useRoomEffect(
    (r) => {
      if (calm) return;
      let wait = 0;
      let run = 0;
      let dead = false;
      let stop: (() => void) | null = null;
      const sleep = async () => {
        if (r.at === "work" || document.hidden) return rouse();
        const { Saver } = await import("./saver");
        if (dead || wait === 0) return;
        const s = new Saver();
        const was = r.screen(s.texture);
        let tick = 0;
        s.step(0, 0);
        run = window.setInterval(() => !document.hidden && s.step(STEP / 1000, ++tick), STEP);
        stop = () => {
          window.clearInterval(run);
          r.screen(was);
          s.texture.dispose();
          stop = null;
        };
      };
      const rouse = () => {
        stop?.();
        window.clearTimeout(wait);
        wait = window.setTimeout(sleep, PATIENCE);
      };
      const kinds = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"] as const;
      kinds.forEach((k) => window.addEventListener(k, rouse, { passive: true }));
      rouse();
      return () => {
        dead = true;
        stop?.();
        window.clearTimeout(wait);
        kinds.forEach((k) => window.removeEventListener(k, rouse));
      };
    },
    [calm]
  );
  return null;
}
