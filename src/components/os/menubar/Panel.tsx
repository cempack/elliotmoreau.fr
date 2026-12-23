"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { claimSurface, useSurfaceYield } from "../surface";

/**
 * What hangs from the beam. One context owns which object is down (one at a
 * time) and where; a <Trigger> is an instrument on the beam, a <Hanging> the
 * object it lets down on its cords. On a wide screen it hangs right under
 * its instrument and swings once; on a phone it comes down as far as the
 * thumb and takes the full width.
 *
 * An object is a non-modal dialog: focus moves in, Tab goes round inside,
 * and it goes back up with Escape, a tap outside, its brass knob, its
 * instrument, or a push upwards. All of its movement is CSS transitions
 * (menubar.css), so a second tap turns it back from wherever it is.
 */

export type PanelId = "about" | "music" | "control" | "notifications";

/** how wide each is, upright and on a phone held sideways, and which side of its instrument it keeps to */
const SIZE: Record<PanelId, { width: number; wide: number; align: -1 | 0 | 1 }> = {
  about: { width: 372, wide: 640, align: -1 },
  music: { width: 384, wide: 660, align: 0 },
  control: { width: 372, wide: 680, align: 1 },
  notifications: { width: 372, wide: 660, align: 0 },
};

type Place = { left: number; width: number; origin: number; low: boolean };
type Hung = { n: number; id: PanelId; at: Place; down: boolean };

type MenuCtx = {
  open: PanelId | null;
  hung: Hung[];
  toggle: (id: PanelId) => void;
  hover: (id: PanelId) => void;
  show: (id: PanelId) => void;
  close: (opts?: { focus?: boolean }) => void;
  gone: (n: number) => void;
  register: (id: PanelId, el: HTMLElement | null) => void;
  domId: (id: PanelId) => string;
};

const Ctx = createContext<MenuCtx | null>(null);

export function useMenu() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMenu outside MenuProvider");
  return v;
}

function place(el: HTMLElement, id: PanelId): Place {
  const r = el.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const { width, wide, align } = SIZE[id];
  const cx = r.left + r.width / 2;
  const edge = vw < 600 ? 8 : 14;
  const w = vw < 600 ? vw - edge * 2 : Math.min(vh <= 500 ? wide : width, vw - edge * 2);
  const want = align < 0 ? r.left : align > 0 ? r.right - w : cx - w / 2;
  const left = Math.round(Math.min(Math.max(want, edge), vw - w - edge));
  return { left, width: w, origin: Math.round(cx - left), low: vw < 600 || vh <= 500 };
}

export function MenuProvider({ children }: { children: React.ReactNode }) {
  const [hung, setHung] = useState<Hung[]>([]);
  const open = hung.find((h) => h.down)?.id ?? null;
  const openRef = useRef(open);
  const seq = useRef(0);
  const triggers = useRef(new Map<PanelId, HTMLElement>());
  const { blip } = useSound();
  const base = useId();

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const letDown = useCallback(
    (id: PanelId) => {
      const el = triggers.current.get(id);
      if (!el || !el.getClientRects().length) return;
      const at = place(el, id);
      if (!openRef.current) {
        blip("open");
        claimSurface("menu");
      }
      openRef.current = id;
      setHung((all) => {
        const up = all.map((h) => ({ ...h, down: false }));
        // still on its way up: it turns round
        const same = up.find((h) => h.id === id);
        return same ? up.map((h) => (h === same ? { ...h, at, down: true } : h)) : [...up, { n: ++seq.current, id, at, down: true }];
      });
    },
    [blip]
  );

  const close = useCallback<MenuCtx["close"]>(
    (opts) => {
      const id = openRef.current;
      if (!id) return;
      openRef.current = null;
      setHung((all) => all.map((h) => ({ ...h, down: false })));
      blip("close");
      if (opts?.focus) triggers.current.get(id)?.focus({ preventScroll: true });
    },
    [blip]
  );

  const toggle = useCallback((id: PanelId) => (openRef.current === id ? close() : letDown(id)), [close, letDown]);
  // with one down, sliding onto the next instrument brings its own (as menus do)
  const hover = useCallback((id: PanelId) => void (openRef.current && openRef.current !== id && letDown(id)), [letDown]);
  const gone = useCallback((n: number) => setHung((all) => all.filter((h) => h.n !== n || h.down)), []);
  const register = useCallback<MenuCtx["register"]>((id, el) => {
    if (el) triggers.current.set(id, el);
    else triggers.current.delete(id);
  }, []);
  const domId = useCallback((id: PanelId) => `${base}-${id}`, [base]);

  // the Terminal, Search or a right-click menu takes over
  useSurfaceYield("menu", () => close());

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close({ focus: true });
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") close();
      else if ((e.key === "/" || e.key === "`") && !(e.target as HTMLElement | null)?.closest?.("input,textarea")) close();
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t?.closest || t.closest(".hang, [data-mb-trigger]")) return;
      close();
    };
    let w = window.innerWidth;
    // a phone's address bar changes the height all the time: only a new width counts
    const onResize = () => {
      if (window.innerWidth === w) return;
      w = window.innerWidth;
      close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, close]);

  const value = useMemo<MenuCtx>(
    () => ({ open, hung, toggle, hover, show: letDown, close, gone, register, domId }),
    [open, hung, toggle, hover, letDown, close, gone, register, domId]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** An instrument on the beam that lets an object down. */
export function Trigger({
  id,
  label,
  title,
  className = "",
  children,
}: {
  id: PanelId;
  label: string;
  title?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const menu = useMenu();
  const on = menu.open === id;
  const pressed = useRef(false);
  return (
    <button
      ref={(el) => menu.register(id, el)}
      type="button"
      data-mb-trigger={id}
      className={`beam-btn ${className}`}
      aria-label={label}
      title={title}
      aria-haspopup="dialog"
      aria-expanded={on}
      aria-controls={on ? menu.domId(id) : undefined}
      // a mouse gets its answer on the press, not the release
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse" || e.button !== 0) return;
        pressed.current = true;
        menu.toggle(id);
      }}
      onClick={(e) => {
        // detail 0: from the keyboard, even after a press let go elsewhere
        if (!pressed.current || e.detail === 0) menu.toggle(id);
        pressed.current = false;
      }}
      onPointerEnter={(e) => e.pointerType === "mouse" && menu.hover(id)}
    >
      {children}
    </button>
  );
}

/** The brass knob that sends an object back up. The object takes focus once it's in it. */
export function Knob() {
  const { t } = useI18n();
  const menu = useMenu();
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.closest<HTMLElement>(".hang")?.focus({ preventScroll: true });
  }, []);
  return (
    <button ref={ref} type="button" className="k-knob hang-knob" aria-label={t.shell.window.close} onClick={() => menu.close({ focus: true })}>
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden shapeRendering="crispEdges">
        <path fill="currentColor" d="M1 1h3v2h2v2h2V3h2V1h3v3h-2v2H9v2h2v2h2v3h-3v-2H8V9H6v2H4v2H1v-3h2V8h2V6H3V4H1z" />
      </svg>
    </button>
  );
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';

/** how far up, or how fast (px/ms), a push has to go to send it off */
const FAR = 90;
const FAST = 0.45;

export function Hanging({ item, label, children }: { item: Hung; label: string; children: React.ReactNode }) {
  const { gone, close, domId } = useMenu();
  const ref = useRef<HTMLDivElement>(null);
  const { n, id, at, down } = item;

  // out of the page once it's up (a timer, since a reversed move ends no transition)
  useEffect(() => {
    if (down) return;
    const t = window.setTimeout(() => gone(n), 280);
    return () => window.clearTimeout(t);
  }, [down, n, gone]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const now = document.activeElement;
    if (e.shiftKey && (now === first || now === ref.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && now === last) {
      e.preventDefault();
      first.focus();
    }
  };

  // phones: pushed up by the finger, it goes. What scrolls keeps the finger
  // until its end; anything marked data-no-push keeps it always
  const low = at.low;
  useEffect(() => {
    const el = ref.current;
    if (!low || !el) return;
    let from: { x: number; y: number; t: number; held: boolean } | null = null;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      from = e.touches.length === 1 && !(e.target as Element).closest("[data-no-push], input") ? { x: t.clientX, y: t.clientY, t: e.timeStamp, held: false } : null;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const dy = e.touches[0].clientY - from.y;
      if (!from.held) {
        const dx = e.touches[0].clientX - from.x;
        if (Math.hypot(dx, dy) < 8) return;
        const body = el.querySelector(".hang-body");
        const more = body ? body.scrollHeight - body.clientHeight - body.scrollTop > 1 : false;
        if (dy > 0 || Math.abs(dx) > -dy || more) return void (from = null);
        from.held = true;
        el.dataset.held = "";
      }
      if (e.cancelable) e.preventDefault();
      el.style.translate = `0 ${Math.min(0, dy)}px`;
    };
    const end = (e: TouchEvent) => {
      const f = from;
      from = null;
      if (!f?.held) return;
      const dy = e.changedTouches[0].clientY - f.y;
      delete el.dataset.held;
      el.style.translate = "";
      if (dy < -FAR || dy / Math.max(1, e.timeStamp - f.t) < -FAST) close();
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [low, close]);

  return (
    <div
      ref={ref}
      id={domId(id)}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      inert={!down}
      className="hang"
      data-hang={id}
      data-low={low || undefined}
      data-down={down || undefined}
      style={{ left: at.left, width: at.width, "--from": `${at.origin}px` } as React.CSSProperties}
      onKeyDown={onKeyDown}
    >
      <div className="hang-body" data-lenis-prevent>
        {children}
      </div>
    </div>
  );
}
