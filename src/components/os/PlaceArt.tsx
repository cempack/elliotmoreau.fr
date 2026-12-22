"use client";

import dynamic from "next/dynamic";
import type { PlaceRow } from "@/lib/content";

// the postcard map (and its coastline data) loads only once a place shows up in a search
const PixelMap = dynamic(() => import("@/components/apps/atlas/PixelMap").then((m) => m.PixelMap), {
  ssr: false,
  loading: () => null,
});

/** Search's picture of a place: its Atlas postcard map, small. */
export function PlaceArt({ place }: { place: PlaceRow }) {
  return <PixelMap place={place} className="ix-map" />;
}
