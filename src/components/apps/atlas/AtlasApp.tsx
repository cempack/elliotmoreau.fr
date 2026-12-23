"use client";

import "./atlas.css";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AppWindow } from "@/components/os/AppWindow";
import { useContextMenu, useCopy } from "@/components/os/context/ContextMenu";
import { share, status as roomStatus, useRoom, useRoomStatus } from "@/components/room/stage";
import { useI18n } from "@/i18n/client";
import type { PlaceRow } from "@/lib/content";
import { useSound } from "@/lib/sound";
import { useClassic } from "../home/deskMode";
import { Card, type Land } from "./Card";
import { fill, fmtCoordsL, useKm } from "./fmt";
import { Passport } from "./Passport";
import { loadRelief, type ReliefData } from "./relief/load";
import { Stage, type Named } from "./Stage";
import { tripStops } from "./terrain";
import { useAtlas } from "./useAtlas";
import type { Flat } from "./world/flat";
import { onSheet, SHEET, type Stage as Hand, type View } from "./world/sheet";
import type { World } from "./world/world";

/** without the room: the wall map as a picture, with the same string and pins on it */
function Chart() {
  const { ordered, home } = useAtlas();
  const { t } = useI18n();
  const at = (p: PlaceRow) => {
    const [x, y] = onSheet(p.lat, p.lon);
    return `${x.toFixed(4)} ${(SHEET.h - y).toFixed(4)}`;
  };
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- one size, already small */}
      <img src="/studio/chart.webp" alt="" draggable={false} />
      <svg viewBox={`0 0 ${SHEET.w} ${SHEET.h}`} aria-hidden>
        {ordered.map((p) => p !== home && p.status === "been" && <path key={p.id} d={`M${at(home)}L${at(p)}`} strokeWidth="2" />)}
        {ordered.map((p) => (
          <g key={p.id}>
            <path d={`M${at(p)}h0`} style={{ stroke: "#2e2130" }} strokeWidth="12" />
            <path d={`M${at(p)}h0`} style={{ stroke: p === home ? "#eab64a" : p.status === "been" ? "#d8412b" : "#f7efdc" }} strokeWidth="8" />
          </g>
        ))}
      </svg>
      <p aria-hidden>{t.atlas.sheet.toUpperCase()}</p>
    </>
  );
}

const narrow = (run: () => void) => {
  window.addEventListener("resize", run);
  return () => window.removeEventListener("resize", run);
};
const VIEWS: View[] = ["globe", "map", "land"];

/** "#canada/map": the place, then what one is looking at when it isn't the globe */
function address() {
  try {
    const [id, view] = decodeURIComponent(window.location.hash.slice(1)).split("/");
    return { id, view: (VIEWS as string[]).includes(view) ? (view as View) : ("globe" as View) };
  } catch {
    return { id: "", view: "globe" as View };
  }
}

/**
 * Atlas (/atlas): the globe in the corner of the room, the map on the wall
 * behind it and the relief on the chest under the map. Nothing opens over
 * them but a card about the place, and the passport with the list.
 * The place and the view are in the address (`/atlas#japan/map`).
 */
export function AtlasApp() {
  const { ordered, home, byId } = useAtlas();
  const { t, lang, path } = useI18n();
  const a = t.atlas;
  const { blip } = useSound();
  const fmt = useKm();
  const live = useRoom();
  const status = useRoomStatus();
  const classic = useClassic();
  // nothing to turn: the map takes the globe's place, as a picture
  const flat = classic || status === "off";

  const first = byId("canada")?.id ?? home.id;
  const [id, setId] = useState(first);
  const [seen, setView] = useState<View>("globe");
  const view = flat && seen === "globe" ? "map" : seen;
  const [list, setList] = useState(false);
  const [stop, setStop] = useState<number | null>(null);
  /** the place whose stamp has had its postmark */
  const [struck, setStruck] = useState(first);
  /** how often the address turned it back to its place */
  const [faced, setFaced] = useState(0);
  const place = byId(id) ?? home;
  const at = ordered.indexOf(place);

  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [paper, setPaper] = useState<Flat | null>(null);
  const hand: Hand | null = flat ? paper : world;
  /* opened directly: the photo of the room stays until the real corner has its pins and faces the
     place, instead of a bare globe turned to wherever it was (or, should that fail, not for ever) */
  const [direct] = useState(() => roomStatus.get() !== "on");
  const [late, setLate] = useState(false);
  const wait = direct && !flat && !world && !late;
  useEffect(() => {
    if (!wait || status !== "on") return;
    const id = window.setTimeout(() => setLate(true), 8000);
    return () => window.clearTimeout(id);
  }, [wait, status]);

  /* ── the address ── */
  const mine = useRef("");
  const write = useCallback((to: string, v: View, push = false) => {
    try {
      const url = new URL(window.location.href);
      url.hash = v === "globe" ? to : `${to}/${v}`;
      mine.current = url.href;
      window.history[push ? "pushState" : "replaceState"](window.history.state, "", url);
    } catch {}
  }, []);
  const now = useRef({ id, view: seen, hand });
  useEffect(() => {
    now.current = { id, view: seen, hand };
  }, [id, seen, hand]);
  useEffect(() => {
    const read = () => {
      const to = address();
      if (to.id === "spain" && !byId(to.id)) to.id = "canaries";
      const id = byId(to.id) ? to.id : first;
      mine.current = window.location.href;
      // (the same place again: it may have been turned away)
      if (id === now.current.id) now.current.hand?.choose(id);
      setFaced((n) => n + 1);
      setId(id);
      setView(to.view);
      setList(false);
      setStop(null);
    };
    if (window.location.hash) queueMicrotask(read);
    window.addEventListener("hashchange", read);
    window.addEventListener("popstate", read);
    // Search changes the address through the router, which tells nobody
    const path = window.location.pathname;
    const watch = window.setInterval(() => {
      if (window.location.href !== mine.current && window.location.pathname === path) read();
    }, 250);
    mine.current = window.location.href;
    return () => {
      window.clearInterval(watch);
      window.removeEventListener("hashchange", read);
      window.removeEventListener("popstate", read);
    };
  }, [byId, first]);

  const choose = useCallback(
    (to: string) => {
      if (!byId(to)) return;
      blip("pin");
      setStop(null);
      setId(to);
      if (to === now.current.id) hand?.choose(to);
      write(to, now.current.view);
    },
    [byId, blip, write, hand]
  );
  const look = (v: View) => {
    if (v === view) return;
    blip("select");
    setList(false);
    setStop(null);
    setView(v);
    write(place.id, v, true);
  };
  const step = (by: number) => choose(ordered[(at + by + ordered.length) % ordered.length].id);

  /* ── the room's things, or their pictures ── */
  useEffect(() => {
    if (!live) return;
    let dead = false;
    import("./world/world")
      .then(({ worldOf }) => worldOf(live.fix.bind(live)))
      .then((w) => !dead && setWorld(w))
      .catch(() => {});
    return () => {
      dead = true;
      setWorld(null);
    };
  }, [live]);
  useEffect(() => {
    if (!flat || !box.current || !chart.current || !canvas.current) return;
    let dead = false;
    const [b, c, k] = [box.current, chart.current, canvas.current];
    import("./world/flat").then(({ Flat }) => !dead && setPaper(new Flat(b, c, k)));
    return () => {
      dead = true;
      setPaper(null);
    };
  }, [flat]);
  useEffect(() => paper?.fill(ordered), [paper, ordered]);

  // what the label leaves free is the room's: the camera frames its object there
  useEffect(() => {
    const el = stage.current;
    if (!el || !hand) return;
    const fit = () => {
      // (the passport over it on a phone: nothing to step back for)
      if (root.current?.dataset.list && window.innerWidth < 1024) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      hand.open(view, { x: r.x, y: r.y, w: r.width, h: r.height });
      if (!flat) share.set([r.left / window.innerWidth, r.top / window.innerHeight, r.right / window.innerWidth, r.bottom / window.innerHeight]);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [hand, view, flat]);
  useEffect(() => {
    if (!live || !world) return;
    // (a new seat for each view: the camera walks from one to the next)
    return live.seat("atlas", (W, H) => world.shot(W, H));
  }, [live, world, view]);
  useEffect(() => {
    if (!world) return;
    const stop = world.whenLanded((to) => {
      setStruck(to);
      if (byId(to)?.status === "been") blip("stamp");
    });
    return () => {
      stop();
      world.close();
      share.set(null);
    };
  }, [world, byId, blip]);
  const opened = useRef(false);
  useEffect(() => {
    if (!hand) {
      opened.current = false;
      return;
    }
    // the first one is simply there; from then on a plane goes
    hand.choose(id, { plane: opened.current, now: direct && !opened.current });
    opened.current = true;
  }, [hand, id, ordered, direct]);

  /* ── the relief ── */
  const whole = byId("ireland")?.iso === "IE" && byId("northern-ireland")?.iso === "GB" && ["ireland", "northern-ireland"].every((x) => byId(x)?.status === "been" && !byId(x)?.home);
  const island = place.id === "ireland" || place.id === "northern-ireland";
  const stops = useMemo(() => (island && !whole ? [] : tripStops(place, lang === "fr")), [place, lang, island, whole]);
  const [relief, setRelief] = useState<{ of: string; data: ReliefData | null } | null>(null);
  const [tries, setTries] = useState(0);
  // both halves of Ireland stand on the board together: the other one is already there
  const model = island && whole ? "ireland" : place.id;
  useEffect(() => {
    if (view !== "land") return;
    let dead = false;
    loadRelief(place, island && whole).then((data) => !dead && setRelief({ of: model, data }));
    return () => {
      dead = true;
    };
  }, [view, place, island, whole, model, tries]);
  const ground = relief?.of === model ? relief.data : undefined;
  const land: Land = ground ? { state: "ready", top: ground.top } : { state: ground === null ? "failed" : "loading" };
  useEffect(() => {
    if (view === "land") (flat ? paper : world)?.put(ground ?? null, stops);
  }, [view, ground, stops, flat, paper, world]);
  useEffect(() => hand?.whenPassed(setStop), [hand]);
  const toStop = (i: number | null) => {
    blip(i == null ? "zoom" : "pin");
    setStop(i);
    hand?.stop(i);
  };

  /* ── names ── */
  // on a phone the strip on the card has the names: the tags on the model are numbers
  const brief = useSyncExternalStore(narrow, () => window.innerWidth < 640, () => false);
  const named = useMemo<Named[]>(() => {
    if (view === "land") {
      if (!stops.length) return ground ? [{ id: "top", name: `${fmt(ground.top)} m`, tone: "stop" }] : [];
      return stops.filter((s, i) => i === 0 || i < stops.length - 1 || s[1] !== stops[0][1]).map(([name], i) => ({ id: String(i), name: brief ? String(i + 1) : `${i + 1} ${name}`, tone: "stop" }));
    }
    return ordered.map((p) => ({ id: p.id, name: p.name[lang], tone: p.home ? "home" : p.status }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fmt follows the language
  }, [view, stops, ground, ordered, lang, brief]);
  const still = useCallback(() => !live?.moving, [live]);
  const onFrame = useCallback(
    (run: () => void) => (flat ? paper?.onMove(run) : live?.onFrame(run)) ?? (() => {}),
    [flat, live, paper]
  );

  // right-click a place in the list or on the label: its coordinates, a link to it
  const copy = useCopy();
  useContextMenu(root, ({ target }) => {
    const c = t.shell.context;
    const p = byId(target.closest<HTMLElement>("[data-place]")?.dataset.place ?? "") ?? place;
    return {
      items: [
        { label: fill(a.recenter, { place: p.name[lang] }), onSelect: () => choose(p.id) },
        { label: c.copyCoords, onSelect: () => copy(fmtCoordsL(p.lat, p.lon, lang), c.coordsCopied) },
        { label: c.copyLink, onSelect: () => copy(`${window.location.origin}${path("/atlas")}#${encodeURIComponent(p.id)}`, c.linkCopied) },
      ],
    };
  });

  const name = place.name[lang];
  return (
    <AppWindow app="atlas" bare={!classic}>
      <div ref={root} className="at" data-view={view} data-flat={flat || undefined} data-list={list || undefined} data-wait={wait || undefined}>
        <div ref={stage} className="at-stage">
          {flat && (
            <>
              <div ref={box} className="at-chart" hidden={view !== "map"}>
                <div ref={chart}>
                  <Chart />
                </div>
              </div>
              <canvas ref={canvas} className="at-slab" hidden={view !== "land"} />
            </>
          )}
        </div>
        <Stage
          hand={hand}
          view={view}
          label={view === "land" ? fill(a.land, { place: name }) : a[view]}
          named={named}
          chosen={view === "land" ? (stop == null ? null : String(stop)) : place.id}
          onPick={view === "land" ? (s) => s !== "top" && toStop(Number(s) === stop ? null : Number(s)) : choose}
          onView={look}
          still={still}
          faced={faced}
          onFrame={onFrame}
          recenter={{ label: fill(a.recenter, { place: name }), run: () => hand?.choose(place.id) }}
          busy={!hand || (view === "land" && land.state === "loading")}
        />
        <div className="at-side">
          {!list && (
            <nav className="at-views k-tabs" aria-label={a.views.label}>
              {VIEWS.filter((v) => !flat || v !== "globe").map((v) => (
                <button key={v} type="button" className="k-tab" aria-pressed={v === view} onClick={() => look(v)}>
                  {a.views[v]}
                </button>
              ))}
            </nav>
          )}
        {list ? (
          <Passport
            selected={place.id}
            onClose={() => setList(false)}
            onPick={(to, keep) => {
              choose(to);
              // on a phone it lies over the globe: out of the way, to see the plane go
              if (!keep && window.innerWidth < 1024) setList(false);
            }}
          />
        ) : (
          <Card
            place={place}
            home={home}
            i={at + 1}
            n={ordered.length}
            view={view}
            land={land}
            stops={stops}
            stop={stop}
            cancelled={flat || !world || struck === place.id}
            onStep={step}
            onList={() => {
              blip("page");
              setList(true);
            }}
            onStop={toStop}
            onFollow={() => {
              blip("whirl");
              setStop(null);
              hand?.follow();
            }}
            onRetry={() => {
              setRelief(null);
              setTries((n) => n + 1);
            }}
          />
        )}
        </div>
      </div>
    </AppWindow>
  );
}
