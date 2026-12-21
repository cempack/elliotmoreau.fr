import Image from "next/image";
import type { CSSProperties } from "react";
import type { IconId } from "../icons";
import { objects, type DeskApp } from "./objects";
import { DockArt } from "./DockArt";

export function DockModel({ app }: { app: IconId }) {
  if (!(app in objects)) return <DockArt app={app} size={22} />;
  const model = objects[app as DeskApp];
  return (
    <span className="os-model" data-model={app}>
      <span className="wd-model" style={{ "--turn": `url(/desk/${model}-turn.png)` } as CSSProperties}>
        <Image
          unoptimized
          loading="eager"
          width={88}
          height={88}
          src={`/desk/${model}.png`}
          alt=""
          draggable={false}
        />
      </span>
    </span>
  );
}
