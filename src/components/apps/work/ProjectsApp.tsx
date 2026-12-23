"use client";

import dynamic from "next/dynamic";
import { Town } from "./Town";
import { useWhere } from "./place";

const Computer = dynamic(() => import("./Computer").then((m) => m.Computer), { ssr: false });

/** Projects is the city that grows out of the rug; the terminal is on the old computer's screen */
export function ProjectsApp() {
  return useWhere().run === "terminal" ? <Computer /> : <Town />;
}
