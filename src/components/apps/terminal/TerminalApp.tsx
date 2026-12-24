"use client";

import "@/components/room/scene.css";
import "./terminal.css";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { rememberLocale, useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/config";
import { useReduced } from "@/hooks/env";
import { useSound } from "@/lib/sound";
import { appDef } from "@/components/os/apps";
import { listening, next, toggle as togglePlay } from "@/components/os/listen/player";
import { SKY_PHASES, useSky } from "@/components/os/sky";
import { useTerminal } from "@/components/os/Terminal";
import type { Lamp } from "@/components/room/room";
import { useRoom, useRoomStatus } from "@/components/room/stage";
import { useKeyboardRoom } from "./useKeyboardRoom";
import { Flat } from "./Flat";
import { THINGS, meant, nameOf, plain, promising, type Order, type Thing } from "./things";

const LAMPS: Lamp[] = ["lantern", "shelf", "desk", "board"];
/** what it types by itself while nobody does ("": hello, which nothing answers to) */
const SHOWN = ["poupie", "globe", "typewriter", "", "duck", "records", "croissant"];
const narrow = () => window.innerWidth / window.innerHeight < 1.15;
/**
 * The camera, gone up to something along the line it is seen on from the
 * usual place: what didn't hide it from there won't now. It stands above the
 * words, to their right where there is room.
 */
function closer(b: readonly number[], W: number, H: number) {
  const mid = [0, 1, 2].map((i) => (b[i] + b[i + 3]) / 2);
  const from = [0.1, 1.72, 7.9].map((v, i) => v - mid[i]);
  const far = Math.hypot(...from);
  const [a, half] = [W / H, Math.tan((38 * Math.PI) / 360)];
  const tall = a < 1.15;
  const near = Math.max((b[4] - b[1]) / 0.42, (b[3] - b[0]) / ((tall ? 0.62 : 0.4) * a)) / 2 / half;
  const d = Math.min(far * (tall ? 0.95 : 0.8), Math.max(1.7, near + (b[5] - b[2]) / 2));
  const eye = from.map((v, i) => mid[i] + (v / far) * d) as [number, number, number];
  const [x, y] = [(tall ? 0 : 0.22) * d * half * a, (tall ? 0.3 : 0.2) * d * half];
  // (sideways and down with the eye too, so that it is still looked at along that line)
  return { eye: [eye[0] - x, eye[1], eye[2]] as [number, number, number], look: [mid[0] - x, mid[1] - y, mid[2]] as [number, number, number], fov: 38, lean: 0.3 };
}
const thingBy = (id: string) => THINGS.find((t) => t.id === id)!;

/**
 * The Terminal: the whole room written in its own code (room/written.ts).
 * Type the name of anything in it and it becomes real again; Enter uses it.
 * A word the room doesn't know, it is made of from then on.
 */
export function TerminalApp() {
  const { t, lang, other, path } = useI18n();
  const w = t.terminal;
  const r = useRoom();
  const flat = useRoomStatus() === "off";
  const calm = useReduced();
  const router = useRouter();
  const { blip } = useSound();
  const { setOpen } = useTerminal();
  const { mode, phase, live, setMode } = useSky();
  const root = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useKeyboardRoom(root);

  const [text, setText] = useState("");
  const [over, setOver] = useState<Thing | null>(null);
  const [ghost, setGhost] = useState({ i: 0, n: 0 });
  const [help, setHelp] = useState(false);
  /** it has been done: the next letter starts a new word */
  const done = useRef(false);
  const timers = useRef<number[]>([]);
  const later = useCallback((f: () => void, ms: number) => void timers.current.push(window.setTimeout(f, ms)), []);
  const hush = useCallback(() => timers.current.splice(0).forEach((n) => window.clearTimeout(n)), []);
  useEffect(() => hush, [hush]);

  const { thing, order } = useMemo(() => meant(text, lang), [text, lang]);
  const showing = SHOWN[ghost.i % SHOWN.length];
  const hint = showing ? nameOf(thingBy(showing), lang) : w.hello;
  const idle = !text && !over && !help;
  const ghosted = idle ? hint.slice(0, calm ? hint.length : ghost.n) : "";
  const named = text ? (thing ?? null) : (over ?? (idle && ghosted === hint && showing ? thingBy(showing) : null));
  const unknown = !!text && !thing && !order && text.trim().length > 1 && !promising(text);
  const said = unknown ? text.trim() : idle && !showing && ghosted === hint ? hint : "";
  const word = text || (over && !help ? nameOf(over, lang) : ghosted);
  // a short word stands wide, a long one narrow: they all take about as much room
  const wide = Math.max(0.82, Math.min(1.5, 1.86 - 0.09 * (idle ? hint : word).length));

  // the room goes into code as the Terminal opens, and comes out of it on the way to wherever is next
  const leaving = useRef<Thing | null>(null);
  useEffect(() => {
    if (!r) return;
    const tile = document.querySelector('[data-dock-launch="terminal"]')?.getBoundingClientRect();
    r.write(true, tile?.width ? { x: tile.x + tile.width / 2, y: tile.y } : undefined);
    return () => {
      const box = leaving.current && r.boxOf(leaving.current);
      const at = box && r.rect(box);
      r.write(false, at ? { x: at.x + at.w / 2, y: at.y + at.h / 2 } : undefined);
    };
  }, [r]);
  useEffect(() => {
    r?.name(named);
    if (r && named && narrow()) r.swing(named.view);
  }, [r, named]);
  // what was typed is worth a closer look
  const close = text ? (thing ?? null) : null;
  useEffect(() => {
    const box = close && r?.boxOf(close);
    return box ? r!.seat("home", (W, H) => closer(box, W, H), 0.9) : undefined;
  }, [r, close]);
  useEffect(() => {
    if (!r) return;
    const id = window.setTimeout(() => r.spell(said), said && text ? 420 : 0);
    return () => window.clearTimeout(id);
  }, [r, said, text]);

  // the words that type themselves
  useEffect(() => {
    if (!idle || calm) return;
    const full = ghost.n >= hint.length;
    const id = window.setTimeout(
      () => !document.hidden && setGhost(full ? { i: ghost.i + 1, n: 0 } : { i: ghost.i, n: ghost.n + 1 }),
      full ? 3200 : ghost.n ? 85 : ghost.i ? 900 : 1700
    );
    return () => window.clearTimeout(id);
  }, [idle, calm, ghost, hint]);
  // left alone, a word that was used is let go of
  useEffect(() => {
    if (!text) return;
    const id = window.setTimeout(() => {
      if (!done.current) return;
      done.current = false;
      setText("");
    }, 7000);
    return () => window.clearTimeout(id);
  }, [text]);

  const go = useCallback(
    (href: string) => {
      blip("open");
      router.push(href, { scroll: false, transitionTypes: ["app-open"] });
    },
    [blip, router]
  );
  const obey = useCallback(
    (o: Order) => {
      if (o === "night" || o === "day" || o === "dawn" || o === "dusk") {
        setMode(o === live ? "auto" : o);
        return blip(o === "night" || o === "dusk" ? "dusk" : "dawn");
      }
      if (o === "dark" || o === "light") {
        for (const l of LAMPS) r?.toggle(l, o === "light");
        return blip(o === "light" ? "on" : "off");
      }
      if (o === "play" || o === "pause") {
        const { state } = listening.get();
        if (state === "off") return o === "play" ? go(path("/now")) : undefined;
        if ((state === "playing" || state === "waiting") !== (o === "play")) togglePlay();
        return blip("toggle");
      }
      if (o === "next") return listening.get().state === "off" ? go(path("/now")) : next();
      if (o === "help") {
        setText("");
        return setHelp((v) => !v);
      }
      if (o === "exit") return setOpen(false);
      if (o === "admin") return go(path("/admin"));
      if (o === "clear") return setText("");
      if (o === lang) return;
      rememberLocale(other);
      router.push(localePath(other, "/terminal"), { scroll: false });
    },
    [blip, go, lang, live, other, path, r, router, setMode, setOpen]
  );
  const use = useCallback(
    (it: Thing) => {
      r?.struck();
      if (it.open) {
        leaving.current = it;
        return go(path(appDef(it.open).path));
      }
      if (it.lamp) return blip(r?.toggle(it.lamp) ? "on" : "off");
      if (it.act === "hour") {
        const to = SKY_PHASES[(SKY_PHASES.indexOf(phase) + 1) % 4];
        setMode(mode !== "auto" && to === live ? "auto" : to);
        return blip(to === "night" || to === "dusk" ? "dusk" : "dawn");
      }
      if (it.act === "pet") {
        r?.pet();
        return blip("select");
      }
      if (it.act === "eat") {
        r?.put(it.parts!, false);
        later(() => r?.put(it.parts!, true), 9000);
        return blip("drop");
      }
      blip(it.sound ?? "tap");
    },
    [blip, go, later, live, mode, path, phase, r, setMode]
  );

  const enter = useCallback(() => {
    hush();
    blip("enter");
    r?.struck();
    if (!text) {
      const it = over ?? (showing ? thingBy(showing) : null);
      if (!it) return;
      setText(nameOf(it, lang));
      done.current = true;
      return use(it);
    }
    done.current = true;
    if (thing) {
      setText(nameOf(thing, lang));
      use(thing);
    } else if (order) obey(order);
  }, [blip, hush, lang, obey, order, over, r, showing, text, thing, use]);

  /** touched: its name gets typed, then it is used */
  const touch = useCallback(
    (it: Thing) => {
      hush();
      setHelp(false);
      setOver(null);
      const name = nameOf(it, lang);
      const step = calm ? 0 : 45;
      done.current = false;
      for (let n = 1; n <= name.length; n++)
        later(() => {
          setText(name.slice(0, n));
          blip("key");
          r?.struck();
        }, step * (n - 1));
      later(() => {
        done.current = true;
        use(it);
      }, step * name.length + (it.open ? 520 : 220));
    },
    [blip, calm, hush, lang, later, r, use]
  );

  const typed = (v: string) => {
    hush();
    setHelp(false);
    setOver(null);
    // after one that was used, a letter starts afresh and a deletion takes it all
    if (done.current) v = v.length > text.length ? v.slice(text.length) : "";
    done.current = false;
    v = v.replace(/^\s+/, "").slice(0, 24);
    if (v === "`") v = "";
    setText(v);
    blip("key");
    r?.struck();
  };

  // keys land in it wherever the focus is; a phone's keyboard comes when the word is touched
  useEffect(() => {
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) field.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const at = document.activeElement;
      if (e.key === "Escape") {
        e.preventDefault();
        if (field.current?.value) {
          done.current = false;
          return setText("");
        }
        return setOpen(false);
      }
      if (at === field.current || (at instanceof HTMLElement && at.matches("input, textarea, select, [contenteditable]"))) return;
      if (e.key.length === 1 && e.key !== " ") field.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [setOpen]);

  // the things can be pointed at where they stand
  useLayoutEffect(() => {
    if (!r || !root.current) return;
    const all = Array.from(root.current.querySelectorAll<HTMLElement>("[data-thing]"), (el) => ({ el, it: thingBy(el.dataset.thing!), tag: el.firstElementChild as HTMLElement }));
    const boxes = new Map(all.map(({ it }) => [it.id, r.boxOf(it)]));
    const place = () => {
      const put: { x: number; y: number; w: number }[] = [];
      for (const { el, it, tag } of all) {
        const box = it.spot === "poupie" ? r.boxOf(it) : boxes.get(it.id);
        const b = box && r.at === "home" ? r.rect(it.id === "window" ? [box[0], box[1], 0, box[3], box[4], 0.19] : box) : null;
        const [x, y] = b ? [b.x + b.w / 2, b.y + b.h / 2] : [-1, -1];
        const seen = x > 8 && y > 8 && x < window.innerWidth - 8 && y < window.innerHeight - 90;
        el.style.visibility = seen ? "visible" : "hidden";
        if (!b || !seen) continue;
        el.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px)`;
        el.style.width = `${b.w.toFixed(1)}px`;
        el.style.height = `${b.h.toFixed(1)}px`;
        if (!help) continue;
        // no name over another
        const wide = tag.offsetWidth / 2 + 4;
        const cx = Math.max(wide, Math.min(window.innerWidth - wide, x));
        let cy = y;
        for (let n = 0; n < 24 && put.some((p) => Math.abs(p.x - cx) < p.w + wide && Math.abs(p.y - cy) < 34); n++) cy = y + (n % 2 ? -1 : 1) * Math.ceil((n + 1) / 2) * 17;
        put.push({ x: cx, y: cy, w: wide });
        tag.style.translate = `calc(${(cx - x).toFixed(1)}px - 50%) calc(${(cy - y).toFixed(1)}px - 50%)`;
      }
    };
    return r.onFrame(place);
  }, [r, help]);

  // the words' corner is kept dark, wherever a phone's keyboard puts it
  useEffect(() => {
    if (!r) return;
    const vv = window.visualViewport;
    const was = r.clear;
    const fit = () => {
      const up = !!vv && window.innerHeight - vv.height > 120 && vv.scale < 1.05;
      const foot = up ? vv.offsetTop + vv.height : window.innerHeight;
      r.words({ x: window.innerWidth * 0.06, y: foot - (up ? 40 : window.innerHeight * 0.12) });
      r.free(up ? [0, vv.offsetTop / window.innerHeight, 1, foot / window.innerHeight] : was);
    };
    fit();
    vv?.addEventListener("resize", fit);
    window.addEventListener("resize", fit);
    return () => {
      vv?.removeEventListener("resize", fit);
      window.removeEventListener("resize", fit);
      r.free(was);
    };
  }, [r]);

  // a swipe looks along the room
  const swipe = useRef<{ x: number; pan: number; id: number; moved: boolean } | null>(null);
  const swiped = useRef(false);

  return (
    <section
      ref={root}
      className="scene code"
      data-flat={flat || undefined}
      aria-label={w.label}
      data-help={help || undefined}
      onPointerDown={(e) => {
        swiped.current = false;
        if (r && narrow() && e.isPrimary) swipe.current = { x: e.clientX, pan: r.pan, id: e.pointerId, moved: false };
      }}
      onPointerMove={(e) => {
        const s = swipe.current;
        if (!s || !r || s.id !== e.pointerId) return;
        const d = e.clientX - s.x;
        if (Math.abs(d) > 8) s.moved = swiped.current = true;
        if (s.moved) r.swing(Math.max(-0.12, Math.min(3.12, s.pan - d / (window.innerWidth * 0.82))));
      }}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (s?.moved && r) r.swing(Math.max(0, Math.min(3, Math.round(s.pan) - (Math.abs(e.clientX - s.x) > 24 ? Math.sign(e.clientX - s.x) : 0))));
      }}
      onPointerCancel={() => {
        if (swipe.current && r) r.swing(Math.round(swipe.current.pan));
        swipe.current = null;
      }}
      onClickCapture={(e) => {
        if (!swiped.current) return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <h1 className="sr-only">{w.label}</h1>
      {flat && <Flat named={named} said={said} phase={phase} />}
      <div className="code-line" style={{ "--n": Math.max(4, word.length + 1), "--wide": wide } as React.CSSProperties}>
        <label data-ghost={!text || undefined}>
          <span aria-hidden>{word}</span>
          <input
            ref={field}
            value={text}
            onChange={(e) => typed(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                enter();
              } else if (e.key === "Tab" && !e.shiftKey && thing && plain(text) !== plain(nameOf(thing, lang))) {
                e.preventDefault();
                setText(nameOf(thing, lang));
                blip("complete");
              }
            }}
            aria-label={w.ask}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
          />
        </label>
        <button type="button" className="code-caret" aria-label={w.go} data-ready={!!(thing || order) || undefined} onPointerDown={(e) => e.preventDefault()} onClick={enter}>
          <svg viewBox="0 0 12 12" aria-hidden>
            <path d="M9 1v5H4V4H3v1H2v1H1v1h1v1h1v1h1V7h7V1z" />
          </svg>
        </button>
        <button type="button" className="code-names" aria-label={w.names} aria-pressed={help} onPointerDown={(e) => e.preventDefault()} onClick={() => obey("help")}>
          ?
        </button>
      </div>
      <p className="sr-only" role="status">
        {text && thing ? nameOf(thing, lang) : ""}
      </p>
      <div className="code-things">
        {THINGS.map((it) => (
          <button
            key={it.id}
            type="button"
            data-thing={it.id}
            aria-label={nameOf(it, lang)}
            onPointerEnter={(e) => e.pointerType === "mouse" && setOver(it)}
            onPointerLeave={() => setOver((v) => (v === it ? null : v))}
            onFocus={(e) => e.currentTarget.matches(":focus-visible") && setOver(it)}
            onBlur={() => setOver((v) => (v === it ? null : v))}
            onClick={() => touch(it)}
          >
            <b aria-hidden>{nameOf(it, lang)}</b>
          </button>
        ))}
      </div>
    </section>
  );
}
