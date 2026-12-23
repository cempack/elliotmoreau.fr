"use client";

import "./studio.css";
import "./desktop-theme.css";
import "./surfaces.css";
import type { SiteData } from "@/lib/data";
import { PaletteProvider } from "@/components/ui/palette";
import { SmoothScroll } from "@/components/motion/SmoothScroll";
import { SiteDataProvider } from "./SiteData";
import { SkyProvider } from "./sky";
import { TerminalProvider, Terminal } from "./Terminal";
import { Backdrop } from "@/components/room/Backdrop";
import "@/components/room/theme.css";
import "@/components/room/apps.css";
import { MenuBar } from "./MenuBar";
import { Dock } from "./Dock";
import { WindowsOverview } from "./WindowsOverview";
import { ListenCard } from "./listen/ListenCard";
import { Intro } from "./Intro";
import { ContextMenu } from "./context/ContextMenu";
import { Beacon } from "./Beacon";
import { IdlePrefetch } from "./IdlePrefetch";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { appForPath } from "./apps";
import { TrailRecorder } from "./trail";
import { ContentSync } from "@/lib/contentSync";

/**
 * emOS: the persistent chrome around every app. Order matters for
 * stacking: the room (z0) → app content → the windows overview (z45) → dock/menu bar (z50) →
 * terminal → the right-click menu (z90) → intro (z100).
 */
export function OSShell({ data, children }: { data: SiteData; children: React.ReactNode }) {
  // the admin is a page of its own: no room, bar or Dock to load (apps/admin/AdminApp.tsx)
  if (appForPath(usePathname()).id === "admin")
    return (
      <SiteDataProvider data={data}>
        <SkyProvider>{children}</SkyProvider>
      </SiteDataProvider>
    );
  return (
    <SiteDataProvider data={data}>
      <SkyProvider>
        <TerminalProvider>
          <PaletteProvider>
            <SmoothScroll />
            <IdlePrefetch />
            <Beacon />
            <ContentSync />
            {/* useSearchParams: kept out of the static render's way */}
            <Suspense fallback={null}>
              <TrailRecorder />
            </Suspense>
            <Backdrop />
            <MenuBar />
            <div className="os-stage relative z-10 flex min-h-svh flex-col overflow-x-clip">{children}</div>
            <WindowsOverview />
            <Dock />
            <ListenCard />
            <Terminal />
            <ContextMenu />
            <Intro />
          </PaletteProvider>
        </TerminalProvider>
      </SkyProvider>
    </SiteDataProvider>
  );
}
