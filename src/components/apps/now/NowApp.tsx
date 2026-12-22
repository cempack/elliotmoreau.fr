"use client";

import "./now.css";
import { Receiver } from "./Receiver";
import { HiFi } from "./HiFi";
import { useClassic } from "../home/deskMode";
import { useEffect, useRef, useState } from "react";
import { AppWindow } from "@/components/os/AppWindow";
import { PixelGlyph } from "@/components/glyphs";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { Board, useBoard, type BoardWidget } from "./board/Board";
import { G_BOOK, G_BUILD, G_CHECK, G_NOTE, G_PEN, G_PULSE, G_RESET } from "./bits";
import { fill } from "./lib";
import { Activity } from "./Activity";
import type { DayData } from "@/lib/data";
import { Listening, ListeningMeta } from "./widgets/Listening";
import { Building, BuildingMeta, showsCity } from "./widgets/Building";
import { Pulse } from "./widgets/Pulse";
import { Reading } from "./widgets/Reading";
import { Writing } from "./widgets/Writing";
import { useSiteData } from "@/components/os/SiteData";
import { useContextMenu, type MenuSection } from "@/components/os/context/ContextMenu";
import type { PushHistory } from "@/lib/github";

/** default arrangements: each packs the 4-column grid, and the 2-column
    one, with no holes: Listening, Building and Writing on top, Activity as a
    wide strip below (or Listening, Building and Reading on top, then
    Writing beside Activity). When Building shows the code city it takes two
    columns, and the rest follow in twos: Writing beside Activity (or
    Reading and Writing side by side, then Activity). A saved layout that
    still lists a widget that's gone simply drops it. */
const ORDER_READING: readonly string[] = ["listening", "building", "reading", "writing", "pulse"];
const ORDER: readonly string[] = ["listening", "building", "writing", "pulse"];

type Props = { pushes: PushHistory | null; day: DayData };

/** In the room it's the hi-fi itself; the classic desktop keeps its window. */
export function NowApp({ pushes, day }: Props) {
  if (typeof window !== "undefined" && location.search.includes("boom")) throw new Error("boom");
  const data = useSiteData();
  const listen = useSpotifyStatus(data.spotify);
  const classic = useClassic();
  return classic ? <NowWindow pushes={pushes} day={day} /> : <HiFi listen={listen} day={day} pushes={pushes} />;
}

function NowWindow({ pushes, day }: Props) {
  const data = useSiteData();
  const { t, lang } = useI18n();
  const n = t.now;
  const [view, setView] = useState(0);
  const { blip } = useSound();

  const listen = useSpotifyStatus(data.spotify);
  const content = data.now;
  // the reading tile only exists once there is something on the nightstand
  const hasReading = content.reading.length > 0 || content.learning.length > 0;
  const city = showsCity(content.focus.url);
  const board = useBoard(hasReading ? ORDER_READING : ORDER);
  const { arrange, setArrange } = board;
  const arrangeRef = useRef<HTMLButtonElement>(null);
  const [said, setSaid] = useState("");

  // Escape leaves Arrange mode. A carried widget handles its own Escape
  // first, and an Escape meant for something else (Spotlight, a dialog, the
  // Terminal) only closes that one thing.
  useEffect(() => {
    if (!arrange) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const from = e.target instanceof Element ? e.target : null;
      if (from?.closest("dialog,[role=dialog],[role=alertdialog],[aria-modal=true],.os-term")) return;
      if (document.querySelector("dialog[open],[aria-modal=true]")) return;
      blip("off");
      setArrange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [arrange, setArrange, blip]);

  const widgets: BoardWidget[] = [
    {
      id: "listening",
      size: "L",
      label: n.widgets.listening,
      accent: "var(--color-ion)",
      glyph: G_NOTE,
      meta: <ListeningMeta {...listen} />,
      children: <Listening {...listen} />,
    },
    {
      id: "building",
      size: city ? "L" : "T",
      label: n.widgets.building,
      accent: "var(--color-signal)",
      glyph: G_BUILD,
      meta: <BuildingMeta />,
      children: <Building activity={data.activity} />,
    },
    ...(hasReading
      ? [
          {
            id: "reading",
            size: "T",
            label: n.widgets.reading,
            accent: "var(--color-ember)",
            glyph: G_BOOK,
            children: <Reading />,
          } satisfies BoardWidget,
        ]
      : []),
    {
      id: "writing",
      size: hasReading !== city ? "L" : "T",
      label: n.widgets.writing,
      accent: "var(--color-ion)",
      glyph: G_PEN,
      children: <Writing posts={data.posts} />,
    },
    {
      id: "pulse",
      size: hasReading || city ? "L" : "W",
      label: n.widgets.pulse,
      accent: "var(--color-flare)",
      glyph: G_PULSE,
      meta: <span className="app-now-status app-now-status--mono">GitHub</span>,
      children: <Pulse pushes={pushes} />,
    },
  ];

  // right-click: arrange the widgets (or reset them), and open the song
  const rootRef = useRef<HTMLDivElement>(null);
  useContextMenu(rootRef, () => {
    const out: MenuSection[] = [
      {
        items: [
          {
            label: arrange ? t.shell.context.arrangeDone : t.shell.context.arrange,
            onSelect: () => {
              setArrange(!arrange);
              blip(arrange ? "off" : "on");
            },
          },
          ...(board.isDefault
            ? []
            : [
                {
                  label: n.board.reset,
                  onSelect: () => {
                    board.reset();
                    blip("toggle");
                    setSaid(n.board.resetDone);
                  },
                },
              ]),
        ],
      },
    ];
    const track = listen.track;
    if (track?.url) {
      out.push({
        items: [
          {
            label: fill(t.shell.context.spotify, { title: track.title }),
            onSelect: () => window.open(track.url, "_blank", "noopener,noreferrer"),
          },
        ],
      });
    }
    return out;
  });

  const arrangeTools = (
    <div className="app-now-tools">
      {!board.isDefault && (
        <button
          type="button"
          className="app-now-tool app-now-tool--icon"
          aria-label={n.board.reset}
          title={n.board.reset}
          onClick={() => {
            board.reset();
            blip("toggle");
            setSaid(n.board.resetDone);
            // this button is about to disappear: keep focus in the toolbar
            arrangeRef.current?.focus();
          }}
        >
          <PixelGlyph cells={G_RESET} size={14} />
        </button>
      )}
      <button
        ref={arrangeRef}
        type="button"
        className="app-now-tool"
        aria-pressed={arrange}
        data-on={arrange || undefined}
        onClick={() => {
          setArrange(!arrange);
          blip(arrange ? "off" : "on");
        }}
      >
        {arrange ? n.board.done : n.board.arrange}
      </button>
    </div>
  );

  return (
    <AppWindow
      app="now"
      className={view === 2 ? "widgets-view" : "today-view"}
      toolbar={
        <div className="studio-tabs">
          {(lang === "fr" ? ["Radio", "Activité", "Widgets"] : ["Receiver", "Activity", "Widgets"]).map(
            (label, i) => (
              <button
                type="button"
                key={label}
                aria-pressed={view === i}
                onClick={() => {
                  if (view !== i) blip("select");
                  setView(i);
                  setArrange(false);
                }}
              >
                {label}
              </button>
            ),
          )}
        </div>
      }
    >
      {view === 0 ? (
        <Receiver listen={listen} day={day} pushes={pushes} />
      ) : view === 1 ? (
        <Activity listen={listen} day={day} pushes={pushes} />
      ) : (
        <div ref={rootRef} className="app-now">
          <div className="now-activity">
            <div className="app-now-hintrow">
              {arrange && (
                <p className="app-now-hint" aria-hidden>
                  {n.board.hintArrange}
                </p>
              )}
              {arrangeTools}
              {!board.isDefault && (
                <p className="app-now-hint app-now-hint--saved">
                  <PixelGlyph cells={G_CHECK} size={8} />
                  {n.board.saved}
                </p>
              )}
            </div>

            <Board
              board={board}
              widgets={widgets}
              strings={{
                label: n.board.label,
                move: n.board.move,
                grab: n.board.grab,
                instructions: n.board.instructions,
                picked: n.board.picked,
                moved: n.board.moved,
                dropped: n.board.dropped,
                cancelled: n.board.cancelled,
              }}
            />
            <p className="sr-only" aria-live="polite">
              {said}
            </p>

            <footer className="app-now-foot">
              <p>{n.footer.sources}</p>
            </footer>
          </div>
        </div>
      )}
    </AppWindow>
  );
}
