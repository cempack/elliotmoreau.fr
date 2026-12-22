"use client";

import "./mail.css";
import "./stationery.css";
import "./paper.css";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AppWindow } from "@/components/os/AppWindow";
import { InlineScript } from "@/components/InlineScript";
import { useContextMenu, useCopy } from "@/components/os/context/ContextMenu";
import { SHEET_L, SHEET_W } from "@/components/room/sheet";
import { useRoom, writing } from "@/components/room/stage";
import { useIsMac, useReduced } from "@/hooks/env";
import { useI18n } from "@/i18n/client";
import { SOCIALS } from "@/lib/places";
import { SITE_MAILTO } from "@/lib/socials";
import { useSound } from "@/lib/sound";
import { clues, sendLetter, type SendError } from "./api";
import { Addresses } from "./Addresses";
import type { Mode } from "./Compose";
import { CopyButton } from "./Copy";
import { KeySheet } from "./KeySheet";
import { EMAIL_RE, LETTER_MAX, MAILTO_SAFE, fill, launchMail, loadFrom, mailtoHref, saveFrom, type From } from "./mail";
import { Franked } from "./Franked";
import { ReadTyped } from "./ReadEstimate";
import { SentBox } from "./SentBox";
import { HASH, type Box } from "./Sidebar";
import { threadStore } from "./threads";
import { useDraft } from "./useDraft";
import { HASH_SCRIPT, useMailboxes } from "./useMailboxes";
import { useTurnstile } from "./turnstile";

const IDEAS = [
  { id: "project", chip: "chipProject", subject: "subjectProject", prompt: "bodyProject" },
  { id: "collab", chip: "chipCollab", subject: "subjectCollab", prompt: "bodyCollab" },
  { id: "question", chip: "chipQuestion", subject: "subjectQuestion", prompt: "bodyQuestion" },
  { id: "hi", chip: "chipHi", subject: "subjectHi", prompt: "bodyHi" },
] as const;

/** a letter written faster than this is refused by the server; an honest quick one just waits the rest */
const MIN_COMPOSE_MS = 3_100;
type Phase = "compose" | "sending" | "delivered" | "handed" | "ready";
type Refusal = "body" | "email" | "badEmail";
type Field = HTMLInputElement | HTMLTextAreaElement;

const typesetting = () => import("./typeset");

/**
 * Mail, in the room: no window. The letter is typed on the sheet in the red
 * typewriter. The sheet comes up out of the roller line by line as the letter
 * grows, the keys go down as it's written (and write, if you press them), and
 * the ribbon follows the caret. To send it, stick the air mail label: the
 * sheet folds itself into a dart, waits for the server's word, and leaves by
 * the window. If it can't leave it opens again, with nothing lost.
 *
 * The addresses, the key and the letters already sent are other sheets for the
 * same machine. Without a room (or on a phone's photo of it) the sheet is
 * simply a sheet of paper on the page.
 */
export function Paper({ mailReady = false, turnstileKey }: { mailReady?: boolean; turnstileKey?: string }) {
  const { t, path } = useI18n();
  const c = t.contact;
  const boxes = useMailboxes(mailReady);
  const { box, mode } = boxes;
  const { blip } = useSound();
  const root = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const machine = useMachine(root, sheet);
  const { change } = machine;

  const turn = (b: Box) => {
    if (b === box) return;
    change();
    boxes.select(b);
  };
  const copy = useCopy();
  const names: [Box, string][] = [
    ["compose", c.boxComposeShort],
    ...(boxes.hasSent ? [["sent", c.boxSent] as [Box, string]] : []),
    ["elsewhere", c.boxElsewhere],
    ["key", c.boxKey],
  ];
  useContextMenu(sheet, () => [
    { items: [{ label: c.copyAddress, onSelect: () => copy(SOCIALS.email, c.copied) }] },
    { items: names.map(([b, label]) => ({ label, checked: box === b, onSelect: () => turn(b) })) },
  ]);

  return (
    <AppWindow app="contact" className="app-contact" bare>
      <div ref={root} className="tw" data-room={machine.on || undefined}>
        <section
          ref={sheet}
          className="tw-sheet app-contact-views"
          data-ready={boxes.ready || undefined}
          // the pre-paint script adds data-hash before React arrives
          suppressHydrationWarning
        >
          <InlineScript html={HASH_SCRIPT} />
          <span id={HASH.elsewhere} className="app-contact-anchor" aria-hidden />
          <span id={HASH.key} className="app-contact-anchor" aria-hidden />
          <nav className="tw-nav" aria-label={c.mailboxes}>
            {names.map(([b, label]) => (
              <a
                key={b}
                href={HASH[b] ? `#${HASH[b]}` : path("/contact")}
                aria-current={box === b ? "page" : undefined}
                onClick={(e) => {
                  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  turn(b);
                }}
              >
                {label}
                {b === "sent" && boxes.sent.unread > 0 && <b>{boxes.sent.unread}</b>}
              </a>
            ))}
          </nav>
          <div className="app-contact-view tw-view" data-view="compose" data-off={box !== "compose" || undefined}>
            <Letter
              mode={mode}
              turnstileKey={turnstileKey}
              machine={machine}
              sheet={sheet}
              onDelivered={(token, subject) => threadStore.add({ token, subject, at: new Date().toISOString() })}
              onOpenSent={(token) => {
                boxes.setSelected(token);
                turn("sent");
              }}
              onFallback={boxes.giveUp}
            />
          </div>
          <div className="app-contact-view tw-view" data-view="sent" data-off={box !== "sent" || undefined}>
            <div className="tw-roll">
              <SentBox
                active={box === "sent"}
                items={boxes.sent.items}
                loading={boxes.sent.loading}
                failed={boxes.sent.failed}
                selected={boxes.selected}
                onSelect={boxes.setSelected}
                refresh={boxes.sent.refresh}
                canReply={mode === "send"}
              />
            </div>
          </div>
          <div className="app-contact-view tw-view" data-view="elsewhere" data-off={box !== "elsewhere" || undefined}>
            <div className="tw-roll">
              <Addresses />
            </div>
          </div>
          <div className="app-contact-view tw-view" data-view="key" data-off={box !== "key" || undefined}>
            <div className="tw-roll">
              <KeySheet active={box === "key"} />
            </div>
          </div>
        </section>
        {/* the machine's own keys write too */}
        <div
          className="tw-keys"
          aria-hidden
          onPointerDown={(e) => {
            const key = machine.keyAt(e.clientX, e.clientY);
            if (!key || box !== "compose") return;
            e.preventDefault();
            blip(key === " " ? "space" : "type");
            root.current?.dispatchEvent(new CustomEvent("tw-key", { detail: key }));
          }}
        />
      </div>
    </AppWindow>
  );
}

type Machine = ReturnType<typeof useMachine>;

/**
 * The sheet of the page and the sheet in the room are one thing: this keeps
 * them the same size in the same place, and prints the page's words on the
 * room's paper whenever the page itself can't be there.
 */
function useMachine(root: React.RefObject<HTMLDivElement | null>, sheet: React.RefObject<HTMLElement | null>) {
  const r = useRoom();
  const reduced = useReduced();
  const { blip } = useSound();
  /** no sheet in the machine, a new one on its way in (0 to 1), or null: it's in */
  const feed = useRef<number | null>(null);
  const gone = useRef(false);
  /** when the folding started: the tap that sent it doesn't also skip it */
  const began = useRef(0);
  const sound = useRef(blip);
  useEffect(() => {
    sound.current = blip;
  }, [blip]);

  useEffect(() => {
    writing.set(true);
    return () => writing.set(false);
  }, []);

  useEffect(() => {
    const el = root.current;
    const paper = sheet.current;
    if (!r || !el || !paper) return;
    const m = r.machine;
    let dead = false;
    let was = "";
    let last = performance.now();
    let inked: boolean | null = null;
    let fresh = 0;
    // the words on the room's paper until the page's own can lie on it
    const ink = async (on: boolean) => {
      if (inked === on) return;
      inked = on;
      const { typeset, blank } = await typesetting();
      const tex = on ? await typeset(paper, paper.offsetHeight) : blank(paper.offsetWidth, 420);
      if (dead || inked !== on) return tex.dispose();
      r.show("letter", tex);
    };
    const vv = window.visualViewport;
    const keyboard = () => m.raise(vv && window.innerWidth < 1024 && vv.height < window.innerHeight - 130 ? vv.height + vv.offsetTop : null);
    vv?.addEventListener("resize", keyboard);
    vv?.addEventListener("scroll", keyboard);
    // a room that keeps still only draws when asked
    const grown = new ResizeObserver(() => r.redraw());
    grown.observe(paper);
    const stop = r.onFrame(() => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = r.page();
      const key = `${p.x},${p.w},${p.base.toFixed(1)},${p.top}`;
      if (key !== was) {
        was = key;
        el.style.setProperty("--x", `${p.x}px`);
        el.style.setProperty("--w", `${p.w}px`);
        el.style.setProperty("--base", `${p.base.toFixed(1)}px`);
        el.style.setProperty("--top", `${p.top}px`);
      }
      const long = (paper.offsetHeight / p.w) * SHEET_W;
      if (!m.busy) {
        if (gone.current) m.roll(0);
        else if (feed.current != null) {
          // it comes up in clicks, like the ratchet that brings it
          if (r.arriving) feed.current = Math.min(1, feed.current + dt / 0.5);
          const k = Math.round(feed.current * 14) / 14;
          m.roll(long * (1 - (1 - k) ** 2), long);
          if (feed.current >= 1) feed.current = null;
        } else if (m.roll(long)) r.redraw();
      }
      const there = r.seated && !m.busy && !gone.current && feed.current == null;
      if (there !== el.hasAttribute("data-there")) el.toggleAttribute("data-there", there);
      // a new sheet comes in already typed; a few frames, so that the page has set it
      fresh = feed.current != null && feed.current === 0 ? fresh + 1 : feed.current != null ? 9 : 0;
      if (fresh === 1) inked = null;
      if (there) void ink(false);
      else if (!m.busy && !gone.current && inked !== true && (feed.current == null || fresh > 8)) void ink(true);
    });
    return () => {
      dead = true;
      stop();
      grown.disconnect();
      vv?.removeEventListener("resize", keyboard);
      vv?.removeEventListener("scroll", keyboard);
      m.raise(null);
      m.settle();
      m.rest();
      el.removeAttribute("data-there");
    };
  }, [r, root, sheet]);

  /** the sheet makes way for another */
  const change = () => {
    if (!r || reduced) return;
    feed.current = 0;
    sound.current("page");
  };

  /** what the caret is doing, for the keys, the ribbon and the bell */
  const strike = (el: Field, typed: string | null, kind: string) => {
    const b = sound.current;
    if (kind.startsWith("delete")) b("space");
    else if (kind === "insertLineBreak" || typed === "\n") b("carriage");
    else if (typed) b(typed === " " ? "space" : "type");
    const m = r?.machine;
    if (!m) return;
    if (kind === "insertLineBreak") m.feed();
    else m.press(typed?.slice(-1) || " ");
  };
  const follow = async (el: Field) => {
    const m = r?.machine;
    const paper = sheet.current;
    if (!m || !paper || !el.isConnected) return;
    const { columns, pitch, wrapType } = await typesetting();
    const cs = getComputedStyle(el);
    let col = 0;
    try {
      col = el.selectionEnd ?? el.value.length;
    } catch {}
    if (el instanceof HTMLTextAreaElement) {
      const cols = columns(el);
      const line = wrapType(el.value, cols).findLast((l) => l.from <= col);
      col -= line?.from ?? 0;
      // the bell, a few letters before the edge
      if (col === cols - 5) sound.current("ding");
    }
    const x = el.getBoundingClientRect().left - paper.getBoundingClientRect().left + parseFloat(cs.paddingLeft) + (col + 0.5) * pitch(cs);
    m.aim((Math.min(x, paper.offsetWidth - 20) / paper.offsetWidth - 0.5) * SHEET_W);
  };
  const keyAt = (x: number, y: number) => {
    const k = r?.seated ? r.keyAt(x, y) : null;
    if (k) r?.machine.press(k);
    return k;
  };
  /** the sheet folds; false when there is nothing to fold */
  const fold = async () => {
    const m = r?.machine;
    const paper = sheet.current;
    if (!m || !paper || reduced) return false;
    began.current = performance.now();
    const { typeset } = await typesetting();
    // the whole letter goes, from its first line
    paper.querySelector(".tw-letter .tw-roll")?.scrollTo(0, 0);
    const print = await typeset(paper, (paper.offsetWidth * SHEET_L) / SHEET_W, ".tw-nav, .tw-ideas, .tw-small, button, a");
    const b = sound.current;
    b("page");
    // a crease each time
    const ids = [450, 680, 900, 1120].map((ms) => window.setTimeout(() => b("fold"), ms));
    await m.fold(print);
    ids.forEach((id) => window.clearTimeout(id));
    return true;
  };
  // a tap anywhere, or a key, and it's done
  useEffect(() => {
    if (!r) return;
    const m = r.machine;
    const hurry = () => m.busy && performance.now() - began.current > 250 && m.hurry();
    window.addEventListener("pointerdown", hurry);
    window.addEventListener("keydown", hurry);
    return () => {
      window.removeEventListener("pointerdown", hurry);
      window.removeEventListener("keydown", hurry);
    };
  }, [r]);
  const fly = async () => {
    sound.current("send");
    if (!r || reduced) return;
    gone.current = true;
    await r.machine.fly();
  };
  const unfold = async () => {
    if (r && !reduced) await r.machine.open();
  };
  /** a clean sheet after one has gone */
  const next = () => {
    if (r && !reduced) {
      if (!gone.current) sound.current("page");
      feed.current = 0;
    }
    gone.current = false;
  };

  return { on: !!r, change, strike, follow, keyAt, fold, fly, unfold, next };
}

/** who it's from, remembered in this browser */
function useFrom() {
  const [from, setFrom] = useState<From>({ email: "", name: "" });
  const ready = useRef(false);
  useEffect(() => {
    const f = loadFrom();
    queueMicrotask(() => {
      if (f) setFrom(f);
      ready.current = true;
    });
  }, []);
  useEffect(() => {
    if (!ready.current) return;
    const id = window.setTimeout(() => saveFrom(from), 400);
    return () => window.clearTimeout(id);
  }, [from]);
  return [from, setFrom] as const;
}

function Letter({
  mode,
  turnstileKey,
  machine,
  sheet,
  onDelivered,
  onOpenSent,
  onFallback,
}: {
  mode: Mode;
  turnstileKey?: string;
  machine: Machine;
  sheet: React.RefObject<HTMLElement | null>;
  onDelivered: (token: string, subject: string) => void;
  onOpenSent: (token: string) => void;
  onFallback: () => void;
}) {
  const { t, lang } = useI18n();
  const c = t.contact;
  const uid = useId();
  const isMac = useIsMac();
  const { blip } = useSound();
  const { draft, update, sent, restore, clear } = useDraft();
  const [from, setFrom] = useFrom();
  const sending = mode === "send";
  const { boxRef: humanBox, asking, prime, take, on: guarded } = useTurnstile(sending ? turnstileKey : undefined, lang);
  const [phase, setPhase] = useState<Phase>("compose");
  const [refused, setRefused] = useState<Refusal | null>(null);
  const [error, setError] = useState<SendError | null>(null);
  const [checking, setChecking] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [fellBack, setFellBack] = useState(false);

  const form = useRef<HTMLFormElement>(null);
  const roll = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const hp = useRef<HTMLInputElement>(null);
  const said = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<"body" | "email" | "said" | null>(null);
  const pasted = useRef(false);
  const startedAt = useRef<number | null>(null);
  const mountedAt = useRef(0);
  /** the subject the visitor typed, kept while an idea stands in for it */
  const custom = useRef("");
  const timer = useRef(0);
  useEffect(() => {
    mountedAt.current = performance.now();
    return () => window.clearTimeout(timer.current);
  }, []);

  const href = mailtoHref(SITE_MAILTO, draft);
  const address = from.email.trim();
  const blocker: Refusal | null = !sending
    ? !draft.subject.trim() && !draft.body.trim()
      ? "body"
      : null
    : !draft.body.trim()
      ? "body"
      : !address
        ? "email"
        : !EMAIL_RE.test(address)
          ? "badEmail"
          : null;
  const idea = IDEAS.find((i) => c[i.subject] === draft.subject.trim());
  const busy = phase === "sending" || checking;
  const tooLong = sending ? draft.body.length > LETTER_MAX : href.length > MAILTO_SAFE;

  // the page is as long as the letter (field-sizing does it where it exists)
  useLayoutEffect(() => {
    const ta = bodyRef.current;
    if (!ta || CSS.supports("field-sizing", "content")) return;
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  }, [draft.body, phase]);

  // focus lands where the last step points, once the sheet for it is in
  useEffect(() => {
    const f = focusNext.current;
    if (!f) return;
    focusNext.current = null;
    const el = f === "said" ? said.current : f === "email" ? emailRef.current : bodyRef.current;
    el?.focus({ preventScroll: f === "said" });
  }, [phase, error]);

  // arriving from Spotlight's dead letter: straight to the message
  useEffect(() => {
    let wants = false;
    try {
      wants = sessionStorage.getItem("em-mail-focus") === "body";
    } catch {}
    if (!wants) return;
    const id = window.setTimeout(() => {
      try {
        sessionStorage.removeItem("em-mail-focus");
      } catch {}
      bodyRef.current?.focus({ preventScroll: true });
    }, 1900);
    return () => window.clearTimeout(id);
  }, []);

  // the machine's own keys write at the end of the letter
  useEffect(() => {
    const el = sheet.current?.parentElement;
    if (!el || phase !== "compose") return;
    const onKey = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      const start = !draft.body.trim() || /[.!?\n]\s*$/.test(draft.body);
      startedAt.current ??= performance.now();
      prime();
      update({ body: draft.body + (start ? key.toUpperCase() : key) });
      requestAnimationFrame(() => {
        const ta = bodyRef.current;
        if (!ta) return;
        ta.setSelectionRange(ta.value.length, ta.value.length);
        void machine.follow(ta);
        roll.current?.scrollTo(0, roll.current.scrollHeight);
      });
    };
    el.addEventListener("tw-key", onKey);
    return () => el.removeEventListener("tw-key", onKey);
  });

  /** anything typed in any field: the machine works along */
  const typed = (e: React.FormEvent<Field>) => {
    const n = e.nativeEvent as InputEvent;
    startedAt.current ??= e.timeStamp;
    if (error) setError(null);
    if (refused) setRefused(null);
    prime();
    machine.strike(e.currentTarget, n.data ?? null, n.inputType ?? "");
    const el = e.currentTarget;
    void machine.follow(el);
    // the last line stays above the roller
    if (el === bodyRef.current && el.selectionEnd === el.value.length) requestAnimationFrame(() => roll.current?.scrollTo(0, roll.current.scrollHeight));
  };
  const post = async (ts: string | undefined) => {
    const elapsed = performance.now() - (startedAt.current ?? mountedAt.current);
    if (elapsed < MIN_COMPOSE_MS) await new Promise((done) => window.setTimeout(done, MIN_COMPOSE_MS - elapsed));
    return sendLetter({
      email: address,
      name: from.name.trim(),
      subject: draft.subject.trim(),
      body: draft.body,
      lang,
      elapsed: Math.max(elapsed, MIN_COMPOSE_MS),
      hp: hp.current?.value ?? "",
      ts,
      clues: clues(pasted.current),
    });
  };

  /** on a new sheet, what became of the letter */
  const report = (p: Phase) => {
    focusNext.current = "said";
    machine.next();
    setPhase(p);
  };
  const back = async (why: SendError) => {
    await machine.unfold();
    blip("error");
    setError(why);
    setPhase("compose");
  };

  const send = async () => {
    if (busy || phase !== "compose" || (sending && tooLong)) return;
    if (blocker) {
      setRefused(blocker);
      blip("error");
      (blocker === "body" ? bodyRef : emailRef).current?.focus();
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setRefused(null), 2600);
      return;
    }
    setError(null);
    blip("stamp");
    navigator.vibrate?.(8);
    let ts: string | null | undefined;
    if (sending) {
      setChecking(true);
      ts = await take();
      setChecking(false);
      if (ts === null) {
        setError("verify");
        blip("error");
        return;
      }
    }
    setPhase("sending");
    (document.activeElement as HTMLElement | null)?.blur();
    const folded = machine.fold();
    if (sending) {
      const [res] = await Promise.all([post(ts ?? undefined), folded]);
      if (res.ok) {
        sent();
        setToken(res.token);
        onDelivered(res.token, draft.subject.trim());
        await machine.fly();
        return report("delivered");
      }
      if (res.error !== "unavailable") return back(res.error);
      onFallback();
      setFellBack(true);
    }
    await folded;
    // the mail app has to open while the click still counts
    const opened = launchMail(href);
    sent();
    if (!opened) {
      await machine.unfold();
      return report("ready");
    }
    await machine.fly();
    report("handed");
  };

  const again = (keep: boolean) => {
    if (keep) restore();
    else {
      clear();
      pasted.current = false;
    }
    setToken(null);
    setFellBack(false);
    startedAt.current = null;
    mountedAt.current = performance.now();
    focusNext.current = "body";
    machine.next();
    setPhase("compose");
  };

  if (phase === "delivered" || phase === "handed" || phase === "ready") {
    const title = phase === "delivered" ? c.deliveredTitle : phase === "handed" ? c.sentTitle : c.readyTitle;
    return (
      <div className="tw-roll tw-said">
        <h2 ref={said} tabIndex={-1}>
          {title}
        </h2>
        <p>{phase === "delivered" ? c.deliveredBody : fellBack ? c.fallbackBody : phase === "handed" ? c.sentBody : c.readyBody}</p>
        {phase === "delivered" && (
          <>
            <ReadTyped />
            <Franked />
          </>
        )}
        <div className="tw-do">
          {phase === "delivered" ? (
            <button type="button" onClick={() => token && onOpenSent(token)}>
              {c.viewInSent}
            </button>
          ) : (
            <>
              <a href={href} onClick={() => setPhase("handed")}>
                {phase === "ready" ? c.openMail : c.openAgain}
              </a>
              <button type="button" onClick={() => again(true)}>
                {c.editMessage}
              </button>
            </>
          )}
          <button type="button" onClick={() => again(false)}>
            {c.newMessage}
          </button>
        </div>
        {phase === "handed" && <p className="tw-small">{fill(c.nothingOpened, { email: SOCIALS.email })}</p>}
      </div>
    );
  }

  const refusal = refused === "email" ? c.needEmail : refused === "badEmail" ? c.badEmail : refused ? c.writeFirst : "";
  const errorText = error === "rate" ? c.errRate : error === "invalid" ? c.errInvalid : error === "verify" ? c.errVerify : error ? c.errFailed : "";
  const bad = refused === "email" || refused === "badEmail" || (error === "invalid" && blocker === "badEmail");
  // ideas for a subject, until there is one
  const hints = !draft.subject.trim() || (!!idea && !draft.body.trim());
  const status = asking ? c.verifyAsk : checking ? c.verifying : busy ? (sending ? c.sending : c.flying) : refusal;

  return (
    <form
      ref={form}
      className="tw-letter"
      aria-label={c.composeLabel}
      aria-busy={busy || undefined}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
          e.preventDefault();
          void send();
        } else if (e.key === "Enter" && !e.nativeEvent.isComposing && e.target instanceof HTMLInputElement) {
          // a new line goes to the next one, and the message comes last
          e.preventDefault();
          blip("carriage");
          const lines = [...e.currentTarget.querySelectorAll<HTMLElement>("input:not([tabindex]), textarea")];
          lines[lines.indexOf(e.target) + 1]?.focus();
        }
      }}
    >
      <div className="tw-head">
        {sending && (
          <div className="tw-line tw-from" data-bad={bad || undefined}>
            <label htmlFor={`${uid}-email`}>{c.from}</label>
            <input
              ref={emailRef}
              id={`${uid}-email`}
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              required
              maxLength={254}
              value={from.email}
              placeholder={c.fromEmailPlaceholder}
              aria-label={c.fromEmail}
              aria-invalid={bad || undefined}
              readOnly={busy}
              onChange={(e) => {
                setFrom((f) => ({ ...f, email: e.target.value }));
                typed(e);
              }}
              onSelect={(e) => void machine.follow(e.currentTarget)}
            />
            <input
              id={`${uid}-name`}
              type="text"
              name="name"
              autoComplete="name"
              enterKeyHint="next"
              maxLength={80}
              value={from.name}
              placeholder={c.fromNamePlaceholder}
              aria-label={c.fromName}
              readOnly={busy}
              onChange={(e) => {
                setFrom((f) => ({ ...f, name: e.target.value }));
                typed(e);
              }}
              onSelect={(e) => void machine.follow(e.currentTarget)}
            />
          </div>
        )}
        <div className="tw-line">
          <label htmlFor={`${uid}-subject`}>{c.subject}</label>
          <input
            ref={subjectRef}
            id={`${uid}-subject`}
            type="text"
            name="subject"
            autoComplete="off"
            enterKeyHint="next"
            maxLength={160}
            value={draft.subject}
            placeholder={c.subjectPlaceholder}
            readOnly={busy}
            onChange={(e) => {
              update({ subject: e.target.value });
              typed(e);
            }}
            onSelect={(e) => void machine.follow(e.currentTarget)}
          />
        </div>
        {hints && (
          <div className="tw-ideas" role="group" aria-label={c.subjectIdeas}>
            {IDEAS.map((i) => (
              <button
                key={i.id}
                type="button"
                aria-pressed={idea?.id === i.id}
                disabled={busy}
                onClick={(e) => {
                  const on = idea?.id === i.id;
                  if (!idea) custom.current = draft.subject;
                  update({ subject: on ? custom.current : c[i.subject] });
                  startedAt.current ??= e.timeStamp;
                  blip("tick");
                  prime();
                  if (!on && e.detail > 0 && !draft.body.trim()) bodyRef.current?.focus();
                }}
              >
                {c[i.chip]}
              </button>
            ))}
          </div>
        )}
        {/* what Send keeps besides the letter, said before anyone writes (CNIL: tell people at collection) */}
        {status ? (
          <p className="tw-small tw-status" aria-hidden data-refused={!!refusal || undefined}>
            {status}
          </p>
        ) : (
          sending && (
            <details className="tw-small">
              <summary>{c.privacyShort}</summary>
              <p>
                {c.privacyNote}
                {guarded && ` ${c.privacyTurnstile}`}
              </p>
            </details>
          )
        )}
        {error && (
          <p className="tw-error" role="alert">
            {errorText} {error !== "invalid" && <a href={href}>{c.useMailApp}</a>}
          </p>
        )}
        {guarded && <div ref={humanBox} className="tw-human" data-asking={asking || undefined} />}
      </div>
      {/* the letter itself: its last line lies at the ribbon, and the sheet goes up from there */}
      <div ref={roll} className="tw-roll">
        <label className="sr-only" htmlFor={`${uid}-body`}>
          {c.message}
        </label>
        <textarea
          ref={bodyRef}
          id={`${uid}-body`}
          className="tw-body"
          name="body"
          rows={2}
          maxLength={sending ? LETTER_MAX : undefined}
          value={draft.body}
          placeholder={idea ? `${c.bodyPlaceholder}\n\n${c[idea.prompt]}` : c.bodyPlaceholder}
          readOnly={busy}
          onChange={(e) => {
            update({ body: e.target.value });
            typed(e);
          }}
          onSelect={(e) => void machine.follow(e.currentTarget)}
          onPaste={() => {
            pasted.current = true;
          }}
        />
        {/* only bots fill this in */}
        <div className="app-contact-hp" aria-hidden>
          <label>
            {c.hpLabel}
            <input ref={hp} type="text" name="emos_url" tabIndex={-1} autoComplete="off" defaultValue="" />
          </label>
        </div>
        {tooLong && (
          <p className="tw-small" role="note">
            {c.longNote}{" "}
            <CopyButton
              text={`${draft.subject.trim() ? `${draft.subject.trim()}\n\n` : ""}${draft.body}`}
              ok={c.copiedMessage}
              fail={c.copyMessageFailed}
              className="tw-word"
            >
              <span>{c.copyMessage}</span>
            </CopyButton>
          </p>
        )}
      </div>
      <span className="sr-only" aria-live="polite">
        {status}
      </span>
      <button type="submit" className="tw-air" disabled={busy || (sending && tooLong)} aria-keyshortcuts={isMac ? "Meta+Enter" : "Control+Enter"} title={isMac ? "⌘↵" : "Ctrl ↵"}>
        <span aria-hidden>
          <i>Par avion</i>
          <i>By air mail</i>
        </span>
        <b>{c.send}</b>
      </button>
    </form>
  );
}
