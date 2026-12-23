"use client";

import { Receiver } from "./Receiver";
import { HiFi } from "./HiFi";
import { useClassic } from "../home/deskMode";
import { AppWindow } from "@/components/os/AppWindow";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { useSiteData } from "@/components/os/SiteData";
import type { DayData } from "@/lib/data";
import type { PushHistory } from "@/lib/github";

type Props = { pushes: PushHistory | null; day: DayData };

/** In the room it's the hi-fi itself; the classic desktop keeps its window. */
export function NowApp({ pushes, day }: Props) {
  const listen = useSpotifyStatus(useSiteData().spotify);
  if (!useClassic()) return <HiFi listen={listen} day={day} pushes={pushes} />;
  return (
    <AppWindow app="now" className="today-view">
      <Receiver listen={listen} day={day} pushes={pushes} />
    </AppWindow>
  );
}
