"use client";

import { useFinePointer } from "@/hooks/env";
import { visit } from "@/components/apps/work/place";
import { Icon } from "@/components/apps/work/icons";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { rememberLocale, switchLocaleHref, useI18n } from "@/i18n/client";
import { useSiteData } from "@/components/os/SiteData";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { useToast } from "@/components/Toasts";
import { useSound } from "@/lib/sound";
import { appForPath } from "../apps";
import { useSky } from "../sky";
import { rebootOS } from "../Intro";
import { useTerminal, useTerminalSession, type Entry } from "../Terminal";
import { SILENT, complete, cwdLabel, runCommand, type RunCtx } from "./commands";
import { ActionsCtx, Cmd, Prompt, fill, nodes, type Actions } from "./ui";
import { Postcard } from "./Postcard";
import { termQueue } from "./queue";
import { shortcut, useContextMenu } from "../context/ContextMenu";

/** what to tap when nothing is typed yet: on a phone nobody types blind */
const CHIPS = ["help", "projects", "posts", "now", "whoami", "contact", "git log", "neofetch", "clear"];

/**
 * The live terminal: scrollback (an aria-live log) and the prompt line.
 * On the old computer's screen and on the small one alike. The prompt draws its
 * own block caret and a fish-style ghost completion over a real <input>,
 * both positioned in `ch` (JetBrains Mono is strictly monospaced).
 */
export function Session({ onShake }: { onShake: () => void }) {
  const fine = useFinePointer();
  const term = useTerminal();
  const session = useTerminalSession();
  const { lang, t, path } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const data = useSiteData();
  const { track, playing } = useSpotifyStatus(data.spotify);
  const sky = useSky();
  const sound = useSound();
  const { notify } = useToast();

  const app = appForPath(pathname);
  const cwd = cwdLabel(app);

  const [value, setValue] = useState("");
  const [caret, setCaret] = useState(0);
  const [ranged, setRanged] = useState(false);
  const [hIdx, setHIdx] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [overflow, setOverflow] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // right-click in the Terminal: clear it, or close it
  useContextMenu(rootRef, () => ({
    items: [
      { label: t.shell.context.clear, shortcut: shortcut("L", "ctrl"), onSelect: session.clear },
      { label: t.shell.context.closeTerminal, onSelect: () => term.setOpen(false) },
    ],
  }));

  const ctx: RunCtx = {
    lang,
    d: t,
    path,
    cwd: app,
    data,
    track,
    playing,
    sky,
    sound,
    notify,
    history: session.history,
    navigate: (href) => {
      // the small screen has done its job; on the old computer the page itself changes
      if (term.over) term.setOpen(false);
      window.setTimeout(() => router.push(href, { transitionTypes: ["app-open"] }), 160);
    },
    machine: (to) => {
      if (app.id === "work") return void window.setTimeout(() => visit(to), 160);
      const q = new URLSearchParams(Object.entries(to)).toString();
      ctx.navigate(`${path("/work")}?${q}`);
    },
    close: () => term.setOpen(false),
    exit: () => session.reset(),
    clear: () => session.clear(),
    shake: onShake,
    switchLang: (to) => {
      session.resumeAfterLangSwitch();
      rememberLocale(to);
      window.setTimeout(() => router.push(switchLocaleHref(pathname, to)), 420);
    },
    reboot: rebootOS,
  };

  const focusInput = () => inputRef.current?.focus({ preventScroll: true });

  const reset = () => {
    setValue("");
    setCaret(0);
    setRanged(false);
    setHIdx(null);
    setDraft("");
    setOverflow(false);
  };

  const submit = (raw: string) => {
    const line = raw.replace(/\s+$/, "");
    if (line.trim()) session.remember(line.trim());
    const out = runCommand(line, {
      ...ctx,
      history: line.trim() ? [...session.history, line.trim()] : session.history,
    });
    if (out !== SILENT) session.append({ cwd, input: line, node: out });
    reset();
  };

  const put = (text: string) => {
    setValue(text);
    setCaret(text.length);
    setHIdx(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      // only if nothing was typed in between (fast fingers beat a frame)
      if (el.value === text) el.setSelectionRange(text.length, text.length);
    });
  };

  /** a suggestion for what's being typed: it runs once nothing more is needed */
  const take = (offer: string) => {
    const c = complete(offer, ctx);
    if (c.value === `${offer} `) put(c.value);
    else submit(offer);
  };

  const actions = useRef<Actions>({ run: () => {}, fill: () => {} });
  useEffect(() => {
    actions.current.run = (cmd) => {
      submit(cmd);
      if (fine) focusInput();
    };
    actions.current.fill = put;
  });
  // a command queued for the open terminal (the README icon's cat README.md)
  useEffect(() => {
    if (!term.open) return;
    const go = () => {
      const c = termQueue.take();
      if (c) actions.current.run(c);
    };
    go();
    return termQueue.subscribe(go);
  }, [term.open]);
  const actionsValue = useMemo<Actions>(
    () => ({ run: (c) => actions.current.run(c), fill: (c) => actions.current.fill(c) }),
    [],
  );

  // focus the prompt on open; on touch screens focus the window/sheet
  // itself, so the keyboard doesn't jump up before anyone asked to type
  // (keyed on `open` too: reopening mid-exit revives this same instance)
  useEffect(() => {
    if (!term.open) return;
    if (fine) inputRef.current?.focus({ preventScroll: true });
    else scrollRef.current?.closest<HTMLElement>(".os-term")?.focus({ preventScroll: true });
  }, [fine, term.open]);

  // the newest output in view, from its first line when it's taller than the screen
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const last = el?.querySelector(".os-term-entry:last-child");
    if (!el || !last) return;
    const settle = () => {
      el.scrollTop = el.scrollHeight;
      const over = last.getBoundingClientRect().top - el.getBoundingClientRect().top - 14;
      if (over < 0) el.scrollTop += over;
    };
    settle();
    // and again while it's still filling in (git's answers come later) or the keyboard comes up, until the visitor scrolls
    const watch = new ResizeObserver(settle);
    watch.observe(last);
    watch.observe(el);
    const enough = () => watch.disconnect();
    const once = { once: true, passive: true } as const;
    el.addEventListener("wheel", enough, once);
    el.addEventListener("touchmove", enough, once);
    return () => {
      enough();
      el.removeEventListener("wheel", enough);
      el.removeEventListener("touchmove", enough);
    };
  }, [session.entries]);

  const comp = !ranged && caret === value.length ? complete(value, ctx) : null;
  const ghost = focused ? (comp?.ghost ?? "") : "";
  const chips = value.trim() ? (comp?.offers ?? []) : CHIPS;

  // the row of suggestions shows that it goes on
  const chipsRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const seeMore = () => {
    const el = chipsRef.current;
    if (el) setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
  };
  const row = chips.join("|");
  useLayoutEffect(() => {
    const el = chipsRef.current;
    if (!el) return;
    el.scrollLeft = 0;
    const watch = new ResizeObserver(seeMore);
    watch.observe(el);
    return () => watch.disconnect();
  }, [row]);

  const syncCaret = (el: HTMLInputElement) => {
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    setCaret(start);
    setRanged(start !== end);
    setOverflow(el.scrollWidth > el.clientWidth + 1);
  };

  const recall = (dir: -1 | 1) => {
    const h = session.history;
    if (!h.length) return;
    let next: number | null;
    if (hIdx === null) {
      if (dir === 1) return;
      setDraft(value);
      next = h.length - 1;
    } else {
      next = hIdx + dir;
      if (next < 0) next = 0;
      if (next >= h.length) next = null;
    }
    setHIdx(next);
    const text = next === null ? draft : h[next];
    setValue(text);
    setCaret(text.length);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el && el.value === text) el.setSelectionRange(text.length, text.length);
    });
  };

  const tab = () => {
    const c = complete(value, ctx);
    if (c.value !== null) {
      if (c.value !== value) sound.blip("complete");
      put(c.value);
    } else if (c.list.length) {
      sound.blip("tick");
      session.append({
        cwd,
        input: value,
        node: (
          <ul className="os-term-ls os-term-ls--hint">
            {c.list.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        ),
      });
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (value) put("");
      else term.setOpen(false);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      recall(-1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      recall(1);
    } else if (e.key === "Tab") {
      if (e.shiftKey || !value) return; // let focus move on an empty prompt
      e.preventDefault();
      tab();
    } else if (e.key === "ArrowRight" && ghost && el.selectionStart === value.length) {
      e.preventDefault();
      sound.blip("complete");
      put(value + ghost);
    } else if (e.ctrlKey && !e.metaKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === "l") {
        e.preventDefault();
        session.clear();
      } else if (k === "c" && el.selectionStart === el.selectionEnd) {
        e.preventDefault();
        session.append({ cwd, input: value, node: null, interrupted: true });
        reset();
      } else if (k === "u") {
        e.preventDefault();
        put("");
      }
    }
  };

  // click anywhere in the scrollback (that isn't a link or a selection) to type
  const onBodyUp = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("a,button,input")) return;
    if (window.getSelection()?.isCollapsed === false) return;
    focusInput();
  };

  const line = (
    <form
      className="os-term-line"
      onSubmit={(e) => {
        e.preventDefault();
        sound.blip("enter");
        submit(value);
      }}
    >
      <Prompt cwd={cwd} />
      <span className={`os-term-field ${overflow ? "is-overflow" : ""}`}>
        <input
          ref={inputRef}
          className="os-term-input"
          value={value}
          aria-label={t.system.term.input}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={(e) => {
            // a key under the finger; a deletion, the softer knock of a key coming back
            sound.blip(e.target.value.length < value.length ? "space" : "key");
            setValue(e.target.value);
            setHIdx(null);
            syncCaret(e.target);
          }}
          onSelect={(e) => syncCaret(e.currentTarget)}
          onKeyDown={onKeyDown}
          onFocus={(e) => {
            setFocused(true);
            syncCaret(e.currentTarget);
          }}
          onBlur={() => setFocused(false)}
        />
        <span className="os-term-overlay" aria-hidden>
          <span className="os-term-mirror">{value}</span>
          {ghost && <span className="os-term-ghost">{ghost}</span>}
        </span>
        {!overflow && !ranged && (
          <span
            key={`${caret}:${value.length}`}
            className={`os-term-caret ${focused ? "" : "is-idle"}`}
            style={{ "--x": caret } as React.CSSProperties}
            aria-hidden
          >
            {value[caret] ?? ghost[0] ?? ""}
          </span>
        )}
      </span>
    </form>
  );

  return (
    <ActionsCtx.Provider value={actionsValue}>
      <div ref={rootRef} className="os-term-session">
        <div ref={scrollRef} className="os-term-scroll" data-lenis-prevent onMouseUp={onBodyUp}>
          <div className="os-term-log" role="log" aria-live="polite" aria-relevant="additions">
            {session.entries.map((e) => (
              <EntryView key={e.id} entry={e} />
            ))}
          </div>
        </div>
        <div className="os-term-dockline">
          {/* the keys a phone's keyboard lacks, then what could come next; a tap leaves that keyboard as it is */}
          <div className="os-term-help-row" onPointerDown={(e) => e.preventDefault()}>
            {!fine && (focused || value) && (
              <div className="os-term-keys" role="group" aria-label={t.system.term.keys}>
                <button type="button" onClick={tab} disabled={!comp?.value && !comp?.list.length}>
                  Tab
                </button>
                <button type="button" aria-label={t.system.term.before} onClick={() => recall(-1)} disabled={!session.history.length}>
                  <Icon name="up" />
                </button>
                <button type="button" aria-label={t.system.term.after} onClick={() => recall(1)} disabled={hIdx === null}>
                  <Icon name="down" />
                </button>
              </div>
            )}
            <div ref={chipsRef} className="os-term-chips" role="group" aria-label={t.system.term.suggestions} data-more={more || undefined} onScroll={seeMore} data-lenis-prevent>
              {chips.map((c) => (
                <button key={c} type="button" onClick={() => (value.trim() ? take(c) : submit(c))}>
                  {c}
                </button>
              ))}
            </div>
          </div>
          {line}
        </div>
      </div>
    </ActionsCtx.Provider>
  );
}

function EntryView({ entry }: { entry: Entry }) {
  return (
    <div className="os-term-entry">
      {entry.input !== null && (
        <p className="os-term-echo">
          <Prompt cwd={entry.cwd} />
          <span className="os-term-typed">{entry.input}</span>
          {entry.interrupted && <span className="os-term-dim">^C</span>}
        </p>
      )}
      {entry.node != null && <div className="os-term-out">{entry.node}</div>}
    </div>
  );
}

/** the first lines of a session: when you were last here, and how to start */
export function Welcome({ last }: { last: string | null }) {
  const { lang, t } = useI18n();
  const s = t.system.term;
  const when =
    last &&
    new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(last));
  return (
    <div className="os-term-welcome">
      <Postcard />
      <h2>
        elliot<span>@</span>emOS
      </h2>
      {when && <p className="os-term-dim">{fill(s.lastLogin, { date: when })}</p>}
      <p>{nodes(s.welcome, { help: <Cmd value="help" />, projects: <Cmd value="projects" /> })}</p>
    </div>
  );
}

/** Printed after a `lang` switch reloads emOS in the other language. */
export function LangHello() {
  const { t } = useI18n();
  return <p className="os-term-ok">{t.system.term.lang.hello}</p>;
}
