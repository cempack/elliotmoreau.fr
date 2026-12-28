"use client";

import { useEffect, useRef } from "react";
import { Color } from "three";
import { RUG } from "@/components/room/rug";
import type { PlaceRow } from "@/lib/content";
import { loadRelief } from "./relief/load";
import type { Stop } from "./terrain";

/** The rug's country without the room: the same land, pixel for pixel, seen from above, with the whole trip on it. */
export function FlatMap({ place, stops, name }: { place: PlaceRow; stops: Stop[]; name: string }) {
  const el = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let dead = false;
    void Promise.all([loadRelief(place, false), import("./country")]).then(([d, { raise, WAY, ROAD, DASH }]) => {
      const pen = el.current?.getContext("2d");
      if (dead || !pen) return;
      pen.clearRect(0, 0, RUG.px, RUG.py);
      el.current!.dataset.there = d ? "yes" : "no";
      if (!d) return;
      const { paint, mark } = raise(d, stops).field;
      const img = pen.createImageData(RUG.px, RUG.py);
      const c = new Color();
      for (let i = 0; i < RUG.px * RUG.py; i++) {
        const what = mark[i * 2 + 1];
        // (as country.ts inks them: a square for each stop, dashes, the road)
        if (what > 8.5) c.fromArray(paint, i * 3);
        else c.set(what > 1.5 ? WAY : what > 0.5 ? DASH : ROAD);
        const at = c.getHex();
        img.data.set([at >> 16, (at >> 8) & 255, at & 255, 255], i * 4);
      }
      pen.putImageData(img, 0, 0);
    });
    return () => {
      dead = true;
    };
  }, [place, stops]);
  return <canvas ref={el} className="journey-map" width={RUG.px} height={RUG.py} role="img" aria-label={[name, ...stops.map(([s]) => s)].join(", ")} />;
}
