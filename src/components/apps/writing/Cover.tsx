"use client";
import type { GhostPost } from "@/lib/ghost";
import { useState } from "react";
import { realImage } from "./util";
import "./journal.css";

// The shelf, index and reader all use the same print. Ghost art takes precedence.
export function design(post: GhostPost) {
  const subject = [post.slug, ...post.tags.map((t) => t.slug)].join(" ");
  if (/font|type|design|lettering|typographie/i.test(subject)) return "type";
  if (/travel|photo|ireland|trip|voyage/i.test(subject)) return "coast";
  if (/music|sound|mix/i.test(subject)) return "music";
  if (/game|jeu/i.test(subject)) return "castle";
  if (/linux|arch|laptop|computer|desktop|omarchy/i.test(subject)) return "system";
  const scenes = ["valley", "tent", "coast", "mountain", "city", "clouds"] as const;
  return scenes[Array.from(post.slug).reduce((sum, c) => sum + c.charCodeAt(0), 0) % scenes.length];
}

const prints = {
  system: "0-1",
  type: "3-0",
  coast: "7-0",
  music: "3-1",
  castle: "5-0",
  tent: "1-0",
  valley: "0-1",
  mountain: "8-0",
  city: "3-2",
  clouds: "2-1",
};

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
