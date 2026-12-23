"use client";

import { useState } from "react";
import { Poster } from "./Poster";

/** A project's own picture; its name, drawn as a poster, when there is none or it can't be fetched. */
export function Picture({ src, name, w = 384 }: { src: string | null; name: string; /** px: one of next/image's widths */ w?: 256 | 384 | 640 | 1080 }) {
  const [lost, setLost] = useState(false);
  if (!src || lost) return <Poster text={name} />;
  // (next/image wants a size it can't know here: the frame decides)
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`} alt="" decoding="async" onError={() => setLost(true)} />;
}
