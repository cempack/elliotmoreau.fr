"use client";
import { useEffect, useRef } from "react";
import { useSkyLight } from "@/components/os/SkyStage";
import { paint, type layout } from "./skyline";

/** One project's building from the City, on its own, in the hour's light. */
export function Portrait({ lots, name }: { lots: ReturnType<typeof layout>; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const light = useSkyLight();
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) paint(ctx, lots, light, name);
  }, [lots, light, name]);
  return <canvas ref={ref} className="repo-portrait" width="230" height="310" aria-hidden />;
}
