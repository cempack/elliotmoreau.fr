"use client";

import { useEffect, useRef, useState } from "react";
import { crystal } from "@/lib/crystal";

/** A project's own picture; its slide of crystals when there is none or it can't be fetched. */
export function Picture({ src, name, w = 384 }: { src: string | null; /** the project, as GitHub calls it */ name: string; /** px: one of next/image's widths */ w?: 256 | 384 | 640 | 1080 }) {
  const [lost, setLost] = useState(false);
  if (!src || lost) return <Crystals name={name} w={w} />;
  // (next/image wants a size it can't know here: the frame decides)
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`} alt="" decoding="async" onError={() => setLost(true)} />;
}

/** the same fans, in one colour, where WebGL is missing: what's drawn covers them */
const PLAIN = { background: "repeating-conic-gradient(from 20deg at 38% 45%, #17140f 0 7deg, #b9852f 22deg 68deg, #17140f 83deg 90deg)" };

function Crystals({ name, w }: { name: string; w: number }) {
  const at = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (at.current) crystal(at.current, name);
  }, [name]);
  return <canvas ref={at} style={PLAIN} width={w} height={Math.round(w / 1.6)} aria-hidden />;
}
