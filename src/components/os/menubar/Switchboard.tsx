"use client";

import "../menubar-panels.css";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { rememberLocale, switchLocaleHref, useI18n } from "@/i18n/client";
import { LOCALES } from "@/i18n/config";
import { useSound } from "@/lib/sound";
import type { Lamp } from "@/components/room/room";
import { useRoom } from "@/components/room/stage";
import { skySound, useSky, type SkyMode, type SkyPhase } from "../sky";
import { Pixels, SKY_GLYPH } from "./glyphs";
import { Knob, useMenu } from "./Panel";
import { SKY_COLOURS } from "./sky-pictures";
import { fill } from "./util";

const MODES: SkyMode[] = ["dawn", "day", "auto", "dusk", "night"];
/** degrees between two positions of the dial; "live" is at the top */
const STEP = 38;
const angle = (m: SkyMode) => (MODES.indexOf(m) - 2) * STEP;
/** each language in its own words */
const ENDONYM = { en: "English", fr: "Français" } as const;

/** a quarter of the disc behind the glass, its hour in the middle */
const QUARTER: Record<SkyPhase, number> = { day: 0, dusk: 90, night: 180, dawn: 270 };

/** The hours painted on a disc, turned until the right one is over the roofs. */
function Disc({ phase }: { phase: SkyPhase }) {
  // always the short way round
  const [turn, setTurn] = useState({ phase, deg: -QUARTER[phase] });
  if (turn.phase !== phase) {
    const step = ((((-QUARTER[phase] - turn.deg) % 360) + 540) % 360) - 180;
    setTurn({ phase, deg: turn.deg + step });
  }
  return (
    <svg className="board-disc" viewBox="-60 -60 120 120" aria-hidden style={{ rotate: `${turn.deg}deg` }}>
      {(Object.keys(QUARTER) as SkyPhase[]).map((p) => {
        const [high, low, disc] = SKY_COLOURS[p];
        return (
          <g key={p} transform={`rotate(${QUARTER[p]})`}>
            <path fill={high} d="M0 0-62-62H62z" />
            <path fill={low} d="M0 0-30-30H30z" />
            <path fill={low} opacity="0.45" d="M-30-30h60l9-9h-78z" />
            <g shapeRendering="crispEdges">
              <path fill={disc} d={p === "night" ? "M-4-48H6v3H1v3h-3v7h3v3h5v3h-10v-3h-3v-3h-3v-7h3v-3h3z" : p === "day" ? "M-5-50H5v3h3v10H5v3H-5v-3h-3v-10h3z" : "M-6-38H6v3h3v10H-9v-10h3z"} />
              {p === "night" && <path fill="#fff" d="M14-46h2v2h-2zM-18-40h2v2h-2zM20-36h2v2h-2zM-10-52h2v2h-2zM10-34h2v2h-2z" />}
              {p === "day" && <path fill="#fff" opacity="0.9" d="M12-42h10v3h4v3H8v-3h4zM-28-46h9v3h4v3h-17v-3h4z" />}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

function SkyDial() {
  const { t } = useI18n();
  const c = t.shell.control;
  const { mode, setMode, phase, live } = useSky();
  const { blip } = useSound();
  const group = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);

  const pick = (next: SkyMode, focus = false) => {
    if (next !== mode) {
      setMode(next);
      blip(skySound(phase, next === "auto" ? (live ?? phase) : next));
    }
    if (focus) group.current?.querySelector<HTMLElement>(`[data-mode="${next}"]`)?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = MODES.indexOf(mode);
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    pick(MODES[(i + d + MODES.length) % MODES.length], true);
  };
  const turn = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const deg = (Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180) / Math.PI;
    pick(MODES[Math.min(4, Math.max(0, Math.round(deg / STEP) + 2))]);
  };

  return (
    <div className="board-sky">
      <div ref={group} role="radiogroup" aria-label={c.skyModes} onKeyDown={onKeyDown}>
        {MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={m === mode}
            tabIndex={m === mode ? 0 : -1}
            data-mode={m}
            className="board-hour"
            style={{ "--a": `${angle(m)}deg` } as React.CSSProperties}
            onClick={() => pick(m)}
          >
            <Pixels cells={SKY_GLYPH[m]} size={14} />
            <span>{c.short[m]}</span>
          </button>
        ))}
      </div>
      {/* the same choice by hand: turn it */}
      <div
        className="board-dial"
        data-no-push
        aria-hidden
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setHeld(true);
          turn(e);
        }}
        onPointerMove={(e) => held && turn(e)}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
      >
        <span className="board-hand" style={{ rotate: `${angle(mode)}deg` }} />
        <span className="board-glass">
          <Disc phase={phase} />
          {/* the roofs over the river: Saint-Sernin, the dome of La Grave, the Pont Neuf */}
          <svg viewBox="0 0 60 60" shapeRendering="crispEdges">
            <path
              fill="#7c3b2c"
              d="M0 60V40h4v-3h5v3h3v-9h1v-3h1v-3h1v-4h1v4h1v3h1v3h1v8h4v-3h7v4h5v-3h2v-4h1v-2h2v-2h6v2h2v2h1v4h2v3h4v-2h5v23z"
            />
            <path fill="#b4583c" d="M4 37h5v1H4zM12 31h7v1h-7zM23 36h7v1h-7zM38 28h6v2h-6zM55 38h5v1h-5z" />
            <path fill="#e0a070" d="M0 46h60v3H0z" />
            <path fill="#2b3f56" d="M0 56v-3h3v-2h6v2h3v3h4v-4h3v-2h7v2h3v4h4v-4h3v-2h7v2h3v4h4v-3h3v-2h4v5h3v4H0z" />
            <path fill="#ffd27a" d="M15 34h1v2h-1zM26 39h1v1h-1zM41 33h1v2h-1zM6 40h1v1H6zM52 41h1v1h-1z" />
          </svg>
        </span>
      </div>
      <p className="board-plate k-brass" aria-live="polite">
        {mode === "auto" ? fill(c.following, { phase: c[phase] }) : fill(c.pinned, { phase: c[mode] })}
      </p>
    </div>
  );
}

function Toggle({ name, on, flip }: { name: string; on: boolean; flip: () => void }) {
  return (
    <label className="board-switch">
      <button type="button" role="switch" aria-checked={on} aria-label={name} className="k-switch" onClick={flip} />
      <span aria-hidden>{name}</span>
    </label>
  );
}

const LAMPS: Lamp[] = ["lantern", "desk", "shelf", "neon"];

function Toggles() {
  const { t } = useI18n();
  const c = t.shell.control;
  const room = useRoom();
  const { muted, toggle, blip } = useSound();
  const { phase } = useSky();
  const [, redraw] = useState(0);
  // the lamps come on by themselves as the sky darkens: the room hears of it a moment later
  useEffect(() => {
    const id = window.setTimeout(() => redraw((n) => n + 1), 120);
    return () => window.clearTimeout(id);
  }, [phase, room]);
  return (
    <div className="board-switches">
      {room && (
        <div role="group" aria-label={c.lamps}>
          {LAMPS.map((l) => (
            <Toggle
              key={l}
              name={c.lamp[l as keyof typeof c.lamp]}
              on={room.isOn(l)}
              flip={() => {
                blip(room.toggle(l, !room.isOn(l)) ? "on" : "off");
                redraw((n) => n + 1);
              }}
            />
          ))}
        </div>
      )}
      <Toggle
        name={c.sound}
        on={!muted}
        flip={() => {
          toggle();
          // coming on it says so; going off it stays quiet
          if (muted) window.setTimeout(() => blip("on"), 0);
        }}
      />
    </div>
  );
}

/** The switchboard: a dial for the sky, a toggle for each lamp and for the sound, and (on a phone) the language. */
export function Switchboard() {
  const { t, lang } = useI18n();
  const pathname = usePathname();
  const menu = useMenu();
  const { blip } = useSound();
  return (
    <div className="board k-wood-front">
      <i className="board-screw" aria-hidden />
      <i className="board-screw" aria-hidden />
      <i className="board-screw" aria-hidden />
      <i className="board-screw" aria-hidden />
      <Knob />
      <SkyDial />
      <Toggles />
      <div className="board-lang" role="group" aria-label={t.shell.control.language}>
        {LOCALES.map((l) => (
          <Link
            key={l}
            prefetch={false}
            href={switchLocaleHref(pathname, l)}
            hrefLang={l}
            lang={l}
            className="k-key"
            aria-current={l === lang ? "true" : undefined}
            onClick={(e) => {
              if (l === lang) return e.preventDefault();
              rememberLocale(l);
              blip("toggle");
              menu.close();
            }}
          >
            {ENDONYM[l]}
          </Link>
        ))}
      </div>
    </div>
  );
}
