"use client";

import "./corner.css";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { rememberLocale, switchLocaleHere, switchLocaleHref, useI18n } from "@/i18n/client";
import { usePalette } from "@/components/ui/palette";
import { useSound } from "@/lib/sound";

/**
 * What isn't in the room: search, sound and the other language, small, in
 * the top corner, straight on the picture.
 */
export function MenuBar() {
  const { t, other } = useI18n();
  const s = t.shell;
  const pathname = usePathname();
  const router = useRouter();
  const palette = usePalette();
  const { muted, toggle } = useSound();
  return (
    <header className="corner" data-os-menubar="">
      <button type="button" aria-label={s.menu.spotlight} aria-keyshortcuts="Meta+K Control+K" onClick={() => palette.open()}>
        <Mark d="M4 1h5v1h2v2h1v5h-1v2H9v1H4v-1H2V9H1V4h1V2h2zM4 3v1H3v5h1v1h5V9h1V4H9V3zM11 11h2v1h1v1h1v2h-2v-1h-1v-1h-1z" />
      </button>
      <button type="button" aria-label={muted ? s.spotlight.soundOn : s.spotlight.soundOff} onClick={toggle}>
        <Mark d={muted ? "M1 6h3V5h1V4h1V3h1V2h1v12H7v-1H6v-1H5v-1H4v-1H1zM10 6h1v1h1v1h1V7h1V6h1v1h-1v1h-1v1h1v1h1v1h-1v-1h-1V9h-1v1h-1v1h-1v-1h1V9h1V8h-1V7h-1z" : "M1 6h3V5h1V4h1V3h1V2h1v12H7v-1H6v-1H5v-1H4v-1H1zM10 5h1v1h1v4h-1v1h-1V9h1V7h-1zM12 3h1v1h1v2h1v4h-1v2h-1v1h-1v-2h1v-1h1V6h-1V5h-1z"} />
      </button>
      <Link prefetch={false} href={switchLocaleHref(pathname, other)} hrefLang={other} lang={other} aria-label={other === "fr" ? "FR, Français" : "EN, English"} onClick={(e) => {
          rememberLocale(other);
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          router.push(switchLocaleHere(pathname, other), { scroll: false });
        }}>
        {other.toUpperCase()}
      </Link>
    </header>
  );
}

const Mark = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" width="24" height="24" fill="currentColor" shapeRendering="crispEdges" aria-hidden>
    <path fillRule="evenodd" d={d} />
  </svg>
);
