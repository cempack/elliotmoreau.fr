"use client";

import { useEffect, useRef } from "react";
import { order, skyAt } from "./River";
import { steady } from "./toulouse";

const W = 64;
const H = 48;

/** A letter's stamp: the river as it was when the letter came. */
export function Stamp({ at }: { at: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ms = steady(at);
  useEffect(
    () =>
      order({ W, H, from: ms, to: ms }, (px) => {
        if (!canvas.current) return;
        canvas.current.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(px.buffer), W, H), 0, 0);
        canvas.current.dataset.painted = "";
      }),
    [ms],
  );
  return (
    <span className="adm-stamp" aria-hidden style={{ "--at": skyAt(at) } as React.CSSProperties}>
      <canvas ref={canvas} width={W} height={H} />
    </span>
  );
}
