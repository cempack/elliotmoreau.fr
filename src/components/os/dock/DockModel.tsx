import Image from "next/image";
import type { CSSProperties } from "react";
import { objects, type DeskApp } from "./objects";

/** One pixel model, on its feet. On hover it turns (17 views in `-turn.png`). */
export function DockModel({ app }: { app: DeskApp }) {
  const model = objects[app];
  return (
    <span className="shelf-model" data-model={app} style={{ "--turn": `url(/desk/${model}-turn.png)` } as CSSProperties}>
      <Image unoptimized loading="eager" width={88} height={88} src={`/desk/${model}.png`} alt="" draggable={false} />
    </span>
  );
}
