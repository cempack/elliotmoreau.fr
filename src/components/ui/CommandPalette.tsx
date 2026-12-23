"use client";

import "./search.css";
import { createContext, useCallback, useContext, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSound } from "@/lib/sound";
import { lenisRef } from "@/lib/lenisRef";
import { claimSurface } from "@/components/os/surface";
import { useFinePointer, useMedia } from "@/hooks/env";
import { find, found, score } from "./search";

export type Card = {
  id: string;
  /** what its divider says */
  group: string;
  /** typed on the card's first line */
  label: string;
  keywords?: string;
  /** in the margin, where a library writes the call number: a date, a country, the picture from the Dock */
  mark?: React.ReactNode;
  /** at the end of the first line */
  hint?: string;
  /** the rest of the card, seen while it stands open */
  note?: string;
  body?: string;
  art?: () => React.ReactNode;
  /** what the key on the open card says ("Read", "Copy") */
  go?: string;
  /** an answer: its first line is the point, so it is typed large */
  big?: boolean;
  /** in the drawer before anything is typed; "only": and not after */
  lead?: true | "only";
  /** a question: opening it types this */
  types?: string;
  /** an answer that says what this other card says, and more */
  instead?: string;
  perform: () => void;
};

type Ctx = { open: () => void; close: () => void; isOpen: boolean };
const PaletteCtx = createContext<Ctx>({ open: () => {}, close: () => {}, isOpen: false });
export const usePalette = () => useContext(PaletteCtx);

export type Words = {
  title: string;
  placeholder: string;
  clear: string;
  close: string;
  results: string;
  open: string;
  enter: string;
  keyMove: string;
  keyOpen: string;
  keyClose: string;
};

/** the drawer goes back in faster than it comes out: whoever picked a card is already elsewhere */
const LEAVE = 170;

/** px: a card's visible strip, a divider's tab, and an open card with a picture, with words, with neither */
const SIZES = {
  finger: [54, 34, 158, 126, 66],
  /** a tablet: fingers, and a bigger picture */
  tablet: [54, 34, 190, 142, 66],
  pointer: [46, 32, 180, 134, 62],
  /** a phone held sideways with its keyboard up: a hand's width is left */
  slit: [48, 27, 60, 60, 60],
} as const;
type Shape = "tall" | "mid" | "flat";

/**
 * Search: the drawer of a library's card index. What you type goes on the
 * label in the brass holder; what it finds stands in the drawer, one
 * typed card behind the other, sorted by dividers. The cards in front of
 * the chosen one tip forward, so that one can be read whole: moving down
 * the list is nothing but cards sliding by the height of a card, which a
 * phone does without laying anything out again.
 *
 * It is a native modal <dialog> (nothing traps it, the page behind is
 * inert, Escape and Android's Back close it) and an ARIA combobox with its
 * listbox. ⌘K, Ctrl+K and "/" open it.
 */
export function CommandPalette({
  cards,
  words: w,
  fallback,
  answers,
  children,
}: {
  cards: Card[];
  words: Words;
  /** what to offer when nothing matches: a guess at what was meant, and at the end of a short list a letter */
  fallback: (query: string) => Card[];
  /** answers to the query itself ("time", "playing", a place) */
  answers: (query: string) => Card[];
  children: React.ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  /** the chosen card, opened once the dialog has really closed */
  const pending = useRef<Card | null>(null);
  const timer = useRef(0);
  const [typed, setTyped] = useState("");
  const [active, setActive] = useState(0);
  const { blip } = useSound();
  const listId = useId();
  const pointer = useFinePointer();
  const wide = useMedia("(min-width: 768px) and (min-height: 500px)");
  const [slit, setSlit] = useState(false);
  const [STRIP, TAB, ...OPENS] = SIZES[slit ? "slit" : wide ? (pointer ? "pointer" : "tablet") : "finger"];

  // the letters appear at once; the cards follow as soon as there's time
  const query = useDeferredValue(typed.trim());
  const shown = useMemo(() => {
    if (!query) return cards.filter((c) => c.lead);
    const asked = answers(query);
    const said = new Set(asked.map((c) => c.instead));
    const hits = find(
      cards.filter((c) => c.lead !== "only" && !said.has(c.id)),
      query
    );
    const none = fallback(query);
    if (!hits.length && !asked.length) return none;
    const letter = !asked.length && hits.length < 3 ? none.filter((c) => c.id === "fb-letter") : [];
    // someone who types a thing's exact name wants the thing
    const exact = hits[0] && score(hits[0], query) === 100 ? hits.findIndex((c) => c.group !== hits[0].group) : 0;
    const lead = exact < 0 ? hits.length : exact;
    return [...hits.slice(0, lead), ...asked, ...hits.slice(lead), ...letter];
  }, [cards, query, answers, fallback]);
  const at = Math.min(active, shown.length - 1);
  const shapeOf = (c: Card | undefined): Shape => (slit || !c || (!c.art && !c.body) ? "flat" : c.art ? "tall" : "mid");
  const OPEN = OPENS[["tall", "mid", "flat"].indexOf(shapeOf(shown[at]))];

  // the cards by divider, each with what stands before it
  const groups = useMemo(() => {
    const out: { name: string; first: number; cards: Card[] }[] = [];
    shown.forEach((c, i) => {
      const last = out[out.length - 1];
      if (last?.name === c.group) last.cards.push(c);
      else out.push({ name: c.group, first: i, cards: [c] });
    });
    return out;
  }, [shown]);
  const placeOf = (i: number, tabs: number) => i * STRIP + tabs * TAB + (i > at ? OPEN - STRIP : 0);
  const length = placeOf(shown.length, groups.length);

  const open = useCallback(() => {
    const d = dialogRef.current;
    if (!d || visibleRef.current) return;
    window.clearTimeout(timer.current);
    if (!d.open) d.showModal();
    visibleRef.current = true;
    pending.current = null;
    setVisible(true);
    setTyped("");
    setActive(0);
    if (listRef.current) listRef.current.scrollTop = 0;
    lenisRef.current?.stop();
    blip("open");
    claimSurface("palette");
    // focus inside the tap itself, or iOS keeps its keyboard down
    inputRef.current?.focus({ preventScroll: true });
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }, [blip]);

  /**
   * The dialog leaves first, then the card opens. A modal <dialog> makes
   * the rest of the page inert until it closes, and closing restores focus
   * to whatever had it before: anything the card focuses (the Terminal's
   * prompt, a panel) has to come after both.
   */
  const close = useCallback(() => {
    if (!visibleRef.current) return;
    visibleRef.current = false;
    setVisible(false);
    lenisRef.current?.start();
    blip("close");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      dialogRef.current?.close();
      const c = pending.current;
      pending.current = null;
      c?.perform();
    }, LEAVE);
  }, [blip]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const type = (v: string) => {
    setTyped(v);
    setActive(0);
    if (listRef.current) listRef.current.scrollTop = 0;
  };
  const run = (c: Card) => {
    if (!visibleRef.current) return;
    if (c.types) {
      blip("type");
      type(c.types);
      inputRef.current?.focus({ preventScroll: true });
      return;
    }
    pending.current = c;
    close();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t?.closest?.("input,textarea,[contenteditable=true]");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (visibleRef.current) close();
        else open();
      } else if (e.key === "/" && !typing && !visibleRef.current) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  // a phone's keyboard covers the page instead of making it smaller, and
  // Safari may push the page up behind it: the drawer fills what's left
  useEffect(() => {
    const vv = window.visualViewport;
    const d = dialogRef.current;
    if (!visible || !vv || !d) return;
    const sync = () => {
      if (vv.scale > 1.01) return;
      setSlit(vv.height < 300);
      d.style.setProperty("--seen", `${Math.round(vv.height)}px`);
      d.style.setProperty("--above", `${Math.round(vv.offsetTop)}px`);
    };
    const id = requestAnimationFrame(sync);
    vv.addEventListener("resize", sync);
    vv.addEventListener("scroll", sync);
    return () => {
      cancelAnimationFrame(id);
      vv.removeEventListener("resize", sync);
      vv.removeEventListener("scroll", sync);
    };
  }, [visible]);

  // the keys turn the cards, and the drawer follows: worked out from where
  // the card is going, not from where it is while it still moves
  const byKey = useRef(false);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!byKey.current || !list) return;
    byKey.current = false;
    const tabs = groups.filter((g) => g.first <= at).length;
    const top = at * STRIP + tabs * TAB - (groups.some((g) => g.first === at) ? TAB : 0);
    const bottom = at * STRIP + tabs * TAB + OPEN;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [at, groups, STRIP, OPEN, TAB]);

  const move = (to: number) => {
    const n = Math.min(shown.length - 1, Math.max(0, to));
    if (n === at) return;
    byKey.current = true;
    blip("card");
    setActive(n);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const g = groups.findIndex((x) => at >= x.first && at < x.first + x.cards.length);
    const keys: Record<string, () => void> = {
      ArrowDown: () => move(at + 1),
      ArrowUp: () => move(at - 1),
      // from divider to divider
      PageDown: () => move(groups[g + 1]?.first ?? shown.length - 1),
      PageUp: () => move(groups[g]?.first === at ? (groups[g - 1]?.first ?? 0) : (groups[g]?.first ?? 0)),
      Enter: () => (shown[at] ? run(shown[at]) : blip("error")),
    };
    if (!keys[e.key]) return;
    e.preventDefault();
    keys[e.key]();
  };

  const value = useMemo(() => ({ open, close, isOpen: visible }), [open, close, visible]);

  return (
    <PaletteCtx.Provider value={value}>
      {children}
      <dialog
        ref={dialogRef}
        className="em-palette ix"
        data-visible={visible || undefined}
        aria-label={w.title}
        style={{ "--strip": `${STRIP}px`, "--open": `${OPEN}px`, "--most": `${Math.max(...OPENS)}px`, "--tab": `${TAB}px` } as React.CSSProperties}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onPointerDown={(e) => {
          if (e.target === dialogRef.current) close();
        }}
      >
        <div className="ix-case">
          {/* the cabinet: the label you write on, and the knob that shuts the drawer */}
          <div className="ix-rail k-wood-front">
            <label className="ix-holder k-brass">
              <input
                ref={inputRef}
                className="ix-field"
                role="combobox"
                aria-label={w.title}
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={shown[at] ? `${listId}-${shown[at].id}` : undefined}
                aria-autocomplete="list"
                value={typed}
                onChange={(e) => type(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={w.placeholder}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="go"
              />
              {typed && (
                <button
                  type="button"
                  className="ix-clear"
                  aria-label={w.clear}
                  onClick={() => {
                    type("");
                    inputRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <Cross />
                </button>
              )}
            </label>
            <button type="button" className="ix-shut k-knob" aria-label={w.close} onClick={close}>
              <Cross />
            </button>
          </div>
          <div className="ix-slot">
            <div className="ix-drawer">
              <div ref={listRef} id={listId} role="listbox" aria-label={w.title} className="ix-cards" data-lenis-prevent>
                {/* (a new search is new cards: they don't slide over from the last one) */}
                <div key={query} className="ix-row" style={{ height: length }}>
                  {groups.map((g, k) => (
                    <div key={g.name} role="group" aria-label={g.name}>
                      <div className="ix-divider" data-hue={k % 4} data-at={k % 3} aria-hidden style={{ translate: `0 ${placeOf(g.first, k)}px` }}>
                        <span>{g.name}</span>
                      </div>
                      {g.cards.map((c, j) => (
                        <CardRow
                          key={c.id}
                          id={`${listId}-${c.id}`}
                          card={c}
                          y={placeOf(g.first + j, k + 1)}
                          open={g.first + j === at ? shapeOf(c) : null}
                          query={query}
                          goes={c.go ?? w.open}
                          pick={() => run(c)}
                        />
                      ))}
                    </div>
                  ))}
                  <div className="ix-card ix-blank" aria-hidden style={{ translate: `0 ${length}px` }}>
                    <div className="ix-face" />
                  </div>
                </div>
              </div>
              <div className="ix-front k-wood-front" aria-hidden onClick={close}>
                <i className="ix-pull k-brass" />
                <p className="ix-keys">
                  <kbd>↑</kbd>
                  <kbd>↓</kbd> {w.keyMove} <kbd>{w.enter}</kbd> {w.keyOpen} <kbd>Esc</kbd> {w.keyClose}
                </p>
              </div>
            </div>
          </div>
        </div>
        <p className="sr-only" role="status">
          {visible && query ? w.results.replace("{n}", String(shown.length)) : ""}
        </p>
      </dialog>
    </PaletteCtx.Provider>
  );
}

function CardRow({ id, card: c, y, open, query, goes, pick }: { id: string; card: Card; y: number; open: Shape | null; query: string; goes: string; pick: () => void }) {
  const hit = query ? found(c.label, query) : null;
  const chars = hit ? [...c.label] : null;
  return (
    <div id={id} role="option" aria-selected={!!open} data-shape={open ?? undefined} className="ix-card" data-big={c.big || undefined} style={{ translate: `0 ${y}px` }} onClick={pick}>
      <div className="ix-face">
        <span className="ix-mark" aria-hidden>
          {typeof c.mark === "string" && c.mark.length === 1 ? <b>{c.mark}</b> : c.mark}
        </span>
        <span className="ix-title">
          {hit && chars ? (
            <>
              {chars.slice(0, hit[0]).join("")}
              <u>{chars.slice(...hit).join("")}</u>
              {chars.slice(hit[1]).join("")}
            </>
          ) : (
            c.label
          )}
        </span>
        {c.hint && !open && <span className="ix-hint">{c.hint}</span>}
        {open && (
          <span className="ix-rest">
            {open !== "flat" && (
              <span className="ix-words">
                {(c.note || c.hint) && <span className="ix-note">{[c.note, c.hint].filter(Boolean).join(", ")}</span>}
                {c.body && <span className="ix-body">{c.body}</span>}
              </span>
            )}
            {open === "tall" && c.art && (
              <span className="ix-art" aria-hidden>
                {c.art()}
              </span>
            )}
            <span className="ix-go k-key" data-tone="red" aria-hidden>
              {goes}
            </span>
          </span>
        )}
      </div>
    </div>
  );
}

function Cross() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <path d="m2 2 10 10M12 2 2 12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
