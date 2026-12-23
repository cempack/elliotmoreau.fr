"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useIsMac } from "@/hooks/env";
import { useI18n } from "@/i18n/client";
import { SITE_URL } from "@/i18n/config";
import { PixelGlyph } from "@/components/glyphs";
import { useSound } from "@/lib/sound";
import { clues, sendLetter, type SendError } from "./api";
import { Franked } from "./Franked";
import { G_LOCK, G_SEND } from "./glyphs";
import { EMAIL_RE, LETTER_MAX, loadFrom, saveFrom, type From } from "./mail";
import { ReadTyped } from "./ReadEstimate";
import { Stamp } from "./Stamp";
import { useDraft } from "./useDraft";
import type { Field, Machine } from "./useMachine";
import { useTurnstile } from "./turnstile";

/** a letter written faster than this is refused by the server; an honest quick one just waits the rest */
const MIN_COMPOSE_MS = 3_100;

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

/** a copy of the site with no mailbox (a preview, someone's machine): Send shows everything, and says that nothing left */
const rehearsing = (ready: boolean) => {
  const site = new URL(SITE_URL).hostname;
  return !ready && ![site, `www.${site}`].includes(window.location.hostname);
};

type Phase = "compose" | "sending" | "delivered" | "rehearsed";
type Refusal = "body" | "email" | "badEmail";
type Parts = { sheet: React.ReactNode; foot: React.ReactNode; again: () => void };
const Lay = ({ out, ...parts }: Parts & { out: (parts: Parts) => React.ReactNode }) => out(parts);

/**
 * The letter: who it's from, what it's about, and the page to type on. Its
 * parts lie in different places (the sheet, and what's under it on the
 * machine), so `children` puts them there. `again` starts a new one.
 */
export function Letter({
  mailReady,
  turnstileKey,
  machine,
  root,
  onLeft,
  onDelivered,
  onOpenSent,
  children,
}: {
  mailReady: boolean;
  turnstileKey?: string;
  machine: Machine;
  root: React.RefObject<HTMLElement | null>;
  /** the letter has left the machine, or a new one is in it */
  onLeft: (left: boolean) => void;
  onDelivered: (token: string, subject: string) => void;
  onOpenSent: (token: string) => void;
  children: (parts: Parts) => React.ReactNode;
}) {
  const { t, lang } = useI18n();
  const c = t.contact;
  const uid = useId();
  const isMac = useIsMac();
  const { blip } = useSound();
  const { draft, update, sent, clear } = useDraft();
  const [from, setFrom] = useFrom();
  const { boxRef: humanBox, asking, prime, take, on: guarded } = useTurnstile(turnstileKey, lang);
  const [phase, setPhase] = useState<Phase>("compose");
  const [refused, setRefused] = useState<Refusal | null>(null);
  const [error, setError] = useState<SendError | null>(null);
  const [checking, setChecking] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  const emailRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const hp = useRef<HTMLInputElement>(null);
  const said = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<"body" | "email" | "said" | null>(null);
  const pasted = useRef(false);
  const startedAt = useRef<number | null>(null);
  const mountedAt = useRef(0);
  const timer = useRef(0);
  useEffect(() => {
    mountedAt.current = performance.now();
    return () => window.clearTimeout(timer.current);
  }, []);

  const address = from.email.trim();
  const blocker: Refusal | null = !draft.body.trim() ? "body" : !address ? "email" : !EMAIL_RE.test(address) ? "badEmail" : null;
  const busy = phase === "sending" || checking;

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
    const el = root.current;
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
        void machine.follow(ta, true);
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
    // (once the page has made room for it)
    requestAnimationFrame(() => void machine.follow(el, true));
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
    onLeft(true);
    setPhase(p);
  };
  const back = async (why: SendError) => {
    await machine.unfold();
    blip("error");
    setError(why);
    setPhase("compose");
  };

  const send = async () => {
    if (busy || phase !== "compose") return;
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
    machine.pull();
    const rehearsal = rehearsing(mailReady);
    let ts: string | null | undefined;
    if (!rehearsal) {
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
    if (rehearsal) await folded;
    else {
      const [res] = await Promise.all([post(ts ?? undefined), folded]);
      // it stays here, with nothing lost
      if (!res.ok) return back(res.error);
      setToken(res.token);
      onDelivered(res.token, draft.subject.trim());
    }
    sent();
    await machine.fly();
    report(rehearsal ? "rehearsed" : "delivered");
  };

  const again = () => {
    clear();
    pasted.current = false;
    setToken(null);
    startedAt.current = null;
    mountedAt.current = performance.now();
    focusNext.current = "body";
    machine.next();
    onLeft(false);
    setPhase("compose");
  };

  if (phase === "delivered" || phase === "rehearsed") {
    const sheet = (
      <div className="tw-roll tw-said">
        <Stamp>
          <Franked />
        </Stamp>
        <h2 ref={said} tabIndex={-1}>
          {c.deliveredTitle}
        </h2>
        {phase === "rehearsed" ? <p>{c.rehearsed}</p> : <ReadTyped />}
        <div className="tw-do">
          {token && (
            <button type="button" className="tw-btn" data-main onClick={() => onOpenSent(token)}>
              {c.viewInSent}
            </button>
          )}
          <button type="button" className="tw-btn" data-main={!token || undefined} onClick={again}>
            {c.newMessage}
          </button>
        </div>
      </div>
    );
    return <Lay out={children} sheet={sheet} foot={null} again={again} />;
  }

  const refusal = refused === "email" ? c.needEmail : refused === "badEmail" ? c.badEmail : refused ? c.writeFirst : "";
  const errorText = error === "rate" ? c.errRate : error === "invalid" ? c.errInvalid : error === "verify" ? c.errVerify : error === "unavailable" ? c.errUnavailable : error ? c.errFailed : "";
  const bad = refused === "email" || refused === "badEmail" || (error === "invalid" && blocker === "badEmail");
  const status = asking ? c.verifyAsk : checking ? c.verifying : busy ? c.sending : refusal;

  const sheet = (
    <form
      id={`${uid}-letter`}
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
      <div className="tw-scroll">
        <div className="tw-head">
          <div className="tw-who">
            <div className="tw-line">
              <label className="sr-only" htmlFor={`${uid}-name`}>
                {c.fromName}
              </label>
              <input
                id={`${uid}-name`}
                type="text"
                name="name"
                autoComplete="name"
                enterKeyHint="next"
                maxLength={80}
                value={from.name}
                placeholder={c.fromName}
                readOnly={busy}
                onChange={(e) => {
                  setFrom((f) => ({ ...f, name: e.target.value }));
                  typed(e);
                }}
                onSelect={(e) => void machine.follow(e.currentTarget)}
              />
            </div>
            <div className="tw-line" data-bad={bad || undefined}>
              <label className="sr-only" htmlFor={`${uid}-email`}>
                {c.fromEmail}
              </label>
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
                placeholder={c.fromEmail}
                aria-invalid={bad || undefined}
                readOnly={busy}
                onChange={(e) => {
                  setFrom((f) => ({ ...f, email: e.target.value }));
                  typed(e);
                }}
                onSelect={(e) => void machine.follow(e.currentTarget)}
              />
            </div>
          </div>
          <Stamp />
          <label className="sr-only" htmlFor={`${uid}-subject`}>
            {c.subject}
          </label>
          <input
            id={`${uid}-subject`}
            className="tw-subject"
            data-long={draft.subject.length > 26 ? "very" : draft.subject.length > 15 || undefined}
            type="text"
            name="subject"
            autoComplete="off"
            enterKeyHint="next"
            maxLength={160}
            value={draft.subject}
            placeholder={c.subject}
            readOnly={busy}
            onChange={(e) => {
              update({ subject: e.target.value });
              typed(e);
            }}
            onSelect={(e) => void machine.follow(e.currentTarget)}
          />
        </div>
        {/* the letter itself: its last line lies at the ribbon, and the sheet goes up from there */}
        <div className="tw-roll">
          <label className="sr-only" htmlFor={`${uid}-body`}>
            {c.message}
          </label>
          <textarea
            ref={bodyRef}
            id={`${uid}-body`}
            className="tw-body"
            name="body"
            rows={2}
            maxLength={LETTER_MAX}
            value={draft.body}
            placeholder={c.bodyPlaceholder}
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
        </div>
      </div>
      <span className="sr-only" aria-live="polite">
        {status}
      </span>
    </form>
  );
  const says = error ? errorText : status;
  const foot = (
    <div className="tw-foot">
      {says && (
        <p className="tw-note" role={error ? "alert" : undefined} aria-hidden={!error || undefined} data-bad={!!(error || refusal) || undefined}>
          {says}
        </p>
      )}
      {/* what's kept besides the letter, within reach before anyone writes (CNIL: tell people at collection) */}
      <details className="tw-private">
        <summary>
          <PixelGlyph cells={G_LOCK} size={14} />
          <span>{c.privacy}</span>
        </summary>
        <p>
          {c.privacyNote}
          {guarded && ` ${c.privacyTurnstile}`}
        </p>
      </details>
      <button type="submit" form={`${uid}-letter`} className="tw-send" disabled={busy} aria-keyshortcuts={isMac ? "Meta+Enter" : "Control+Enter"} title={isMac ? "⌘↵" : "Ctrl ↵"}>
        <PixelGlyph cells={G_SEND} size={28} />
        <span>{c.send}</span>
      </button>
      {guarded && <div ref={humanBox} className="tw-human" data-asking={asking || undefined} />}
    </div>
  );
  return <Lay out={children} sheet={sheet} foot={foot} again={() => setPhase("compose")} />;
}
