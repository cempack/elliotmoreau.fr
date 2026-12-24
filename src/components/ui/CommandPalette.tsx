"use client";

import "./search.css";
import { createContext, useCallback, useContext, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSound } from "@/lib/sound";
import { lenisRef } from "@/lib/lenisRef";
import { claimSurface } from "@/components/os/surface";
import { useReduced } from "@/hooks/env";
import { between, wide } from "@/lib/letters";
import { Poster } from "./Poster";
import { find, score } from "./search";

export type Card = {
  id: string;
  /** what it stands with: posts, places, switches */
  group: string;
  label: string;
  keywords?: string;
  /** a few words under its name: a date, a country, "playing now" */
  hint?: string;
  /** what it looks like; without one, its name (or `poster`) is drawn as a poster */
  art?: () => React.ReactNode;
  shape?: "book" | "disc" | "thing" | "square";
  poster?: string;
  /** an answer: the poster is the answer, and this says the rest */
  body?: string;
  /** there before anything is typed; "only": and not after */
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
  close: string;
  results: string;
};

/** it leaves faster than it comes: whoever picked something is already elsewhere */
const LEAVE = 170;

/**
 * Search: what you type is written across the wall, as wide as the wall, and
 * what it finds stands below it in a row: books, records, maps, the things in
 * the room. Poupie runs to the one that Enter opens.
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
  const reduced = useReduced();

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

  // what is typed fills the wall: broad letters for a short word, narrow ones for a long one, and smaller only after that
  const wallRef = useRef<HTMLLabelElement>(null);
  const [wall, setWall] = useState({ w: 1000, h: 200 });
  useEffect(() => {
    const el = wallRef.current;
    if (!el) return;
    const watch = new ResizeObserver(([e]) => setWall({ w: e.contentRect.width, h: e.contentRect.height }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const letters = useMemo(() => {
    const em = Math.max(1.6, wide(typed || w.placeholder)) * 1.05;
    const tall = wall.h / 1.06;
    const stretch = between((100 * wall.w) / (em * tall));
    return { fontSize: Math.max(26, Math.min(tall, wall.w / (em * (stretch / 100)))), fontStretch: `${stretch}%` };
  }, [typed, w.placeholder, wall]);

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
    if (listRef.current) listRef.current.scrollLeft = 0;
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
    if (listRef.current) listRef.current.scrollLeft = 0;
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
  // Safari may push the page up behind it: this fills what's left
  useEffect(() => {
    const vv = window.visualViewport;
    const d = dialogRef.current;
    if (!visible || !vv || !d) return;
    const sync = () => {
      if (vv.scale > 1.01) return;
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

  // the row follows the keys, and Poupie runs to the chosen one
  const pointed = useRef(false);
  const dogRef = useRef<HTMLElement>(null);
  const [facing, setFacing] = useState(1);
  useLayoutEffect(() => {
    const list = listRef.current;
    const dog = dogRef.current;
    const it = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!visible || !list || !dog) return;
    if (!it) return dog.removeAttribute("data-here");
    const to = it.offsetLeft + it.offsetWidth - dog.offsetWidth * 0.4;
    const from = Number(dog.dataset.x ?? -160);
    dog.dataset.x = String(to);
    dog.dataset.here = "";
    dog.style.translate = `${to}px 0`;
    const far = Math.abs(to - from);
    dog.style.transitionDuration = `${Math.min(620, 160 + far * 0.7)}ms`;
    if (far > 1) {
      dog.dataset.run = "";
      // (she looks where she runs)
      setFacing(to < from ? -1 : 1);
    }
    // (under a mouse it stays put: the thing pointed at is in sight already)
    const still = pointed.current;
    pointed.current = false;
    if (!still) {
      const edge = parseFloat(getComputedStyle(list).paddingLeft) || 0;
      const left = it.offsetLeft - edge;
      const right = Math.min(left, it.offsetLeft + it.offsetWidth + dog.offsetWidth * 0.7 + 8 - list.clientWidth);
      if (left < list.scrollLeft || right > list.scrollLeft) list.scrollTo({ left: left < list.scrollLeft ? left : right, behavior: reduced ? "auto" : "smooth" });
    }
  }, [at, shown, visible, reduced, wall]);

  const move = (to: number) => {
    const n = Math.min(shown.length - 1, Math.max(0, to));
    if (n === at) return;
    blip("card");
    setActive(n);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const el = inputRef.current;
    const end = !el || (el.selectionStart === el.value.length && el.selectionEnd === el.value.length);
    const next = shown.findIndex((c, i) => i > at && c.group !== shown[at]?.group);
    const first = shown.findIndex((c) => c.group === shown[at]?.group);
    const before = first > 0 ? shown.findIndex((c) => c.group === shown[first - 1].group) : 0;
    const keys: Record<string, (() => void) | false> = {
      ArrowDown: () => move(at + 1),
      ArrowUp: () => move(at - 1),
      // left and right belong to the text until its end, where there's nothing left to walk through
      ArrowRight: end && (() => move(at + 1)),
      ArrowLeft: end && at > 0 && (() => move(at - 1)),
      // from one kind to the next
      PageDown: () => move(next < 0 ? shown.length - 1 : next),
      PageUp: () => move(first === at ? before : first),
      Enter: () => (shown[at] ? run(shown[at]) : blip("error")),
    };
    const act = keys[e.key];
    if (!act) return;
    e.preventDefault();
    act();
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
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onPointerDown={(e) => {
          if (!(e.target as HTMLElement).closest(".ix-wall, .ix-it, .ix-shut")) close();
        }}
      >
        <button type="button" className="ix-shut" aria-label={w.close} onClick={close}>
          <Cross />
        </button>
        <label ref={wallRef} className="ix-wall">
          <input
            ref={inputRef}
            className="ix-word"
            style={letters}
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
        </label>
        <div
          ref={listRef}
          className="ix-row"
          data-lenis-prevent
          onWheel={(e) => {
            // a mouse wheel only turns one way
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
          }}
        >
          {/* (a new search is new things: they come up again) */}
          <div key={query} id={listId} role="listbox" aria-label={w.title} aria-orientation="horizontal" className="ix-things">
            {shown.map((c, i) => (
              <Thing key={c.id} id={`${listId}-${c.id}`} card={c} i={i} chosen={i === at} apart={i > 0 && shown[i - 1].group !== c.group} point={() => {
                  if (i === at) return;
                  pointed.current = true;
                  setActive(i);
                }} pick={() => run(c)} />
            ))}
          </div>
          <i ref={dogRef} className="ix-dog" aria-hidden style={{ "--facing": facing } as React.CSSProperties} onTransitionEnd={(e) => e.currentTarget.removeAttribute("data-run")} />
        </div>
        <p className="sr-only" role="status">
          {visible && query ? w.results.replace("{n}", String(shown.length)) : ""}
        </p>
      </dialog>
    </PaletteCtx.Provider>
  );
}

function Thing({ id, card: c, i, chosen, apart, point, pick }: { id: string; card: Card; i: number; chosen: boolean; /** the first of its kind */ apart: boolean; point: () => void; pick: () => void }) {
  // a cover and a poster say their own name: under them, only the rest
  const said = !c.art || c.shape === "book";
  const more = c.body ?? c.hint;
  return (
    <div
      id={id}
      role="option"
      aria-selected={chosen}
      aria-label={[c.label, c.body ?? c.hint, c.group].filter(Boolean).join(", ")}
      className="ix-it"
      data-shape={c.art ? c.shape : "poster"}
      data-apart={apart || undefined}
      data-answer={(!c.art && !!c.body) || undefined}
      style={{ "--i": Math.min(i, 9) } as React.CSSProperties}
      onPointerMove={(e) => e.pointerType === "mouse" && point()}
      onClick={pick}
    >
      <span className="ix-art">{c.art ? c.art() : <Poster text={c.poster ?? c.label} w={c.body ? 190 : 150} />}</span>
      <span className="ix-name">
        {(!said || more) && <b>{said ? more : c.label}</b>}
        {!said && more && <small>{more}</small>}
      </span>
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
