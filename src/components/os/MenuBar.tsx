"use client";

import "./menubar.css";
import { useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { rememberLocale, switchLocaleHref, useI18n } from "@/i18n/client";
import { useIsMac } from "@/hooks/env";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { useHomeTime } from "@/hooks/useHomeTime";
import { usePalette } from "@/components/ui/palette";
import { DeskMark } from "./DeskMark";
import { useSiteData } from "./SiteData";
import { Hanging, MenuProvider, Trigger, useMenu, type PanelId } from "./menubar/Panel";
import { ClockFace, LoupeFace, MusicFace, SwitchFace } from "./menubar/triggers";
import { useElliotsDay } from "./menubar/day";
import { fill } from "./menubar/util";

const Leaflet = dynamic(() => import("./menubar/Leaflet").then((m) => m.Leaflet));
const Deck = dynamic(() => import("./menubar/Music").then((m) => m.Deck));
const Switchboard = dynamic(() => import("./menubar/Switchboard").then((m) => m.Switchboard));
const Calendar = dynamic(() => import("./menubar/Calendar").then((m) => m.Calendar));

/**
 * The top bar: a ceiling beam with a few instruments on it. The emOS
 * nameplate, the flip clock with Toulouse's sky, the radio, the light
 * switches, a reading glass for Search and the other language. Four of them
 * let something down on cords (menubar/Panel.tsx): a leaflet, a tear-off
 * calendar, a tape deck and a switchboard. Search can ask for one too
 * (window event "em:menubar" with a PanelId).
 */
export function MenuBar() {
  return (
    <MenuProvider>
      <Beam />
    </MenuProvider>
  );
}

function Beam() {
  const { t, other } = useI18n();
  const s = t.shell;
  const pathname = usePathname();
  const menu = useMenu();
  const { show } = menu;
  const palette = usePalette();
  const isMac = useIsMac();
  const { time } = useHomeTime();
  const music = useSpotifyStatus(useSiteData().spotify);
  const elliot = useElliotsDay(music.playing);

  useEffect(() => {
    // Search runs its commands once its dialog has handed focus back
    const onOpen = (e: Event) => show((e as CustomEvent<PanelId>).detail);
    window.addEventListener("em:menubar", onOpen);
    return () => window.removeEventListener("em:menubar", onOpen);
  }, [show]);

  const song = music.track
    ? `${music.playing ? s.player.nowPlaying : s.player.lastPlayed}${s.colon}${music.track.title}, ${music.track.artist}`
    : s.player.nothing;

  const objects: Record<PanelId, [label: string, object: React.ReactNode]> = {
    about: [s.menu.about, <Leaflet key="a" />],
    notifications: [s.menu.notifications, <Calendar key="n" music={music} />],
    music: [s.menu.music, <Deck key="m" music={music} />],
    control: [s.menu.controlCenter, <Switchboard key="c" />],
  };

  return (
    <header className="beam" data-os-menubar="" data-open={menu.open ?? undefined}>
      <div className="beam-shade" aria-hidden />
      {menu.hung.map((h) => (
        <Hanging key={h.n} item={h} label={objects[h.id][0]}>
          {objects[h.id][1]}
        </Hanging>
      ))}
      <div className="beam-wood k-wood-front" aria-hidden />

      <div className="beam-side">
        <Trigger id="about" label={s.menu.mark} title={s.menu.about} className="beam-mark">
          <span className="beam-plate k-brass">
            <DeskMark size={20} small={false} />
            <span className="k-pixel">{s.os}</span>
          </span>
        </Trigger>
      </div>

      <Trigger
        id="notifications"
        label={`${fill(s.menu.clock, { time: time ?? "" })}${elliot ? `. ${elliot.sentence}` : ""}`}
        title={elliot?.sentence}
        className="beam-time"
      >
        <ClockFace time={time} day={elliot?.day} />
      </Trigger>

      <div className="beam-side beam-side--end">
        <Trigger id="music" label={song} title={music.track ? `${music.track.title} · ${music.track.artist}` : undefined} className={music.track || music.status?.artists?.length ? "beam-music" : "beam-music beam-music--silent"}>
          <MusicFace music={music} />
        </Trigger>
        <Trigger id="control" label={s.menu.controlCenter} title={s.menu.controlCenter}>
          <SwitchFace />
        </Trigger>
        <button
          type="button"
          className="beam-btn"
          aria-label={s.menu.spotlight}
          aria-keyshortcuts="Meta+K Control+K"
          title={`${s.menu.spotlight} (${isMac ? "⌘K" : "Ctrl K"})`}
          onClick={() => {
            menu.close();
            palette.open();
          }}
        >
          <LoupeFace />
        </button>
        <Link
          className="beam-btn beam-lang"
          prefetch={false}
          href={switchLocaleHref(pathname, other)}
          hrefLang={other}
          lang={other}
          aria-label={other === "fr" ? "FR, Français" : "EN, English"}
          onClick={() => {
            rememberLocale(other);
            menu.close();
          }}
        >
          <span className="k-label">{other.toUpperCase()}</span>
        </Link>
      </div>
    </header>
  );
}
