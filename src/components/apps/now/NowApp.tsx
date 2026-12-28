"use client";

import { Groove } from "./Groove";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { useSiteData } from "@/components/os/SiteData";
import type { DayData } from "@/lib/data";
import type { PushHistory } from "@/lib/github";

type Props = { pushes: PushHistory | null; day: DayData };

/** Now: the rug, turned into a record. */
export function NowApp({ pushes, day }: Props) {
  const listen = useSpotifyStatus(useSiteData().spotify);
  return <Groove listen={listen} day={day} pushes={pushes} />;
}
