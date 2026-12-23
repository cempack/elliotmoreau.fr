"use client";

import { useEffect, useState } from "react";
import { skyLight } from "@/components/os/wallpaper/light";
import { midnight } from "./toulouse";

const W = 240;
const H = 12;
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** a day's sky, midnight to midnight, as a small dithered picture to fill bars with (a CSS url) */
export function useDayGradient(day: string) {
  const [url, setUrl] = useState("none");
  useEffect(() => {
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const px = ctx.createImageData(W, H);
    const from = midnight(day);
    for (let x = 0; x < W; x++) {
      const { sky } = skyLight(from + ((x + 0.5) / W) * 86_400_000);
      for (let y = 0; y < H; y++) {
        // from the sky's middle to just over the horizon, a step at a time
        const v = 1.6 + (y / H) * 2 + (B4[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 0.9;
        const c = sky[Math.max(0, Math.min(4, Math.round(v)))];
        px.data.set([c[0], c[1], c[2], 255], (y * W + x) * 4);
      }
    }
    ctx.putImageData(px, 0, 0);
    const id = requestAnimationFrame(() => setUrl(`url(${cv.toDataURL()})`));
    return () => cancelAnimationFrame(id);
  }, [day]);
  return url;
}
