"use client";
import type { GhostPost } from "@/lib/ghost";
import { useState } from "react";
import { realImage } from "./util";
import { design, prints } from "./cloth";

export { design };
import "./journal.css";

// The shelf, index and reader all use the same print. Ghost art takes precedence.
export function Cover({ post }: { post: GhostPost }) {
  const [broken, setBroken] = useState("");
  const src = realImage(post);
  const scene = design(post);
  const photo = src && src !== broken && /^https:\/\//.test(src);
  return (
    <span
      className="journal-cover"
      aria-hidden
      data-scene={scene}
      style={{ backgroundImage: `url(/studio/scene-${prints[scene]}.png)` }}
    >
      {photo ? (
        // Ghost may serve the author's photographs from a separate CDN.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(src)} />
      ) : scene === "system" ? (
        <i />
      ) : null}
    </span>
  );
}
