"use client";

import dynamic from "next/dynamic";
import { Slideshow } from "./Slideshow";
import { useWhere } from "./place";

const Console = dynamic(() => import("./Console").then((m) => m.Console), { ssr: false });

/** Projects is a slide show in the dark; the terminal is on the old computer's screen */
export function ProjectsApp() {
  return useWhere().run === "terminal" ? <Console /> : <Slideshow />;
}
