"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useIsMac } from "@/hooks/env";
import { useI18n } from "@/i18n/client";
import { SOCIALS } from "@/lib/places";
import { SITE_MAILTO } from "@/lib/socials";
import { useSound } from "@/lib/sound";
import { clues, sendLetter, type SendError } from "./api";
import type { Mode } from "./Compose";
import { CopyButton } from "./Copy";
import { Franked } from "./Franked";
import { EMAIL_RE, LETTER_MAX, MAILTO_SAFE, fill, launchMail, loadFrom, mailtoHref, saveFrom, type From } from "./mail";
import { ReadTyped } from "./ReadEstimate";
import { useDraft } from "./useDraft";
import type { Field, Machine } from "./useMachine";
import { useTurnstile } from "./turnstile";

const IDEAS = [
  { id: "project", chip: "chipProject", subject: "subjectProject", prompt: "bodyProject" },
  { id: "collab", chip: "chipCollab", subject: "subjectCollab", prompt: "bodyCollab" },
  { id: "question", chip: "chipQuestion", subject: "subjectQuestion", prompt: "bodyQuestion" },
  { id: "hi", chip: "chipHi", subject: "subjectHi", prompt: "bodyHi" },
] as const;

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

type Phase = "compose" | "sending" | "delivered" | "handed" | "ready";
type Refusal = "body" | "email" | "badEmail";
type Parts = { sheet: React.ReactNode; foot: React.ReactNode; again: () => void };
const Lay = ({ out, ...parts }: Parts & { out: (parts: Parts) => React.ReactNode }) => out(parts);

/**
 * The letter: who it's from, what it's about, and the page to type on. Its
 * parts lie in different places (the sheet, and what's under it on the
 * machine), so `children` puts them there. `again` starts a new one.
 */
export function Letter({
  mode,
  turnstileKey,
  machine,
  root,
  onLeft,
  onDelivered,
  onOpenSent,
  onFallback,
  children,
}: {
  mode: Mode;
  turnstileKey?: string;
  machine: Machine;
  root: React.RefObject<HTMLElement | null>;
  /** the letter has left the machine, or a new one is in it */
  onLeft: (left: boolean) => void;
  onDelivered: (token: string, subject: string) => void;
  onOpenSent: (token: string) => void;
  onFallback: () => void;
  children: (parts: Parts) => React.ReactNode;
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

  const emailRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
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
    onLeft(false);
    setPhase("compose");
  };

  if (phase === "delivered" || phase === "handed" || phase === "ready") {
    const title = phase === "delivered" ? c.deliveredTitle : phase === "handed" ? c.sentTitle : c.readyTitle;
    const sheet = (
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
            <button type="button" className="k-key" onClick={() => token && onOpenSent(token)}>
              {c.viewInSent}
            </button>
          ) : (
            <>
              <a className="k-key" data-tone="red" href={href} onClick={() => setPhase("handed")}>
                {phase === "ready" ? c.openMail : c.openAgain}
              </a>
              <button type="button" className="k-key" onClick={() => again(true)}>
                {c.editMessage}
              </button>
            </>
          )}
          <button type="button" className="k-key" onClick={() => again(false)}>
            {c.newMessage}
          </button>
        </div>
        {phase === "handed" && <p className="tw-small">{fill(c.nothingOpened, { email: SOCIALS.email })}</p>}
      </div>
    );
    // what may still be waiting in a mail app isn't thrown away
    return <Lay out={children} sheet={sheet} foot={null} again={() => again(phase !== "delivered")} />;
  }

  const refusal = refused === "email" ? c.needEmail : refused === "badEmail" ? c.badEmail : refused ? c.writeFirst : "";
  const errorText = error === "rate" ? c.errRate : error === "invalid" ? c.errInvalid : error === "verify" ? c.errVerify : error ? c.errFailed : "";
  const bad = refused === "email" || refused === "badEmail" || (error === "invalid" && blocker === "badEmail");
  const status = asking ? c.verifyAsk : checking ? c.verifying : busy ? (sending ? c.sending : c.flying) : refusal;

  const stamp = (
    <button type="submit" form={`${uid}-letter`} className="tw-air" disabled={busy || (sending && tooLong)} aria-keyshortcuts={isMac ? "Meta+Enter" : "Control+Enter"} title={isMac ? "⌘↵" : "Ctrl ↵"}>
      <span aria-hidden>
        <i>Par avion</i>
        <i>By air mail</i>
      </span>
      <b>{c.send}</b>
    </button>
  );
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
          {sending && (
            <>
              <div className="tw-line" data-short data-bad={bad || undefined}>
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
              </div>
              <div className="tw-line" data-short>
                <label htmlFor={`${uid}-name`}>{c.name}</label>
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
            </>
          )}
          <div className="tw-line" data-short={!sending || undefined}>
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
          {!draft.subject.trim() && (
            <div className="tw-ideas" role="group" aria-label={c.subjectIdeas}>
              {IDEAS.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    update({ subject: c[i.subject] });
                    startedAt.current ??= e.timeStamp;
                    blip("tick");
                    prime();
                    // it has done its job and goes: on to the letter
                    bodyRef.current?.focus();
                  }}
                >
                  {c[i.chip]}
                </button>
              ))}
            </div>
          )}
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
      </div>
      <span className="sr-only" aria-live="polite">
        {status}
      </span>
      {stamp}
    </form>
  );
  const foot = (
    <div className="tw-foot">
      {error ? (
        <p className="tw-note" role="alert" data-bad>
          {errorText} {error !== "invalid" && <a href={href}>{c.useMailApp}</a>}
        </p>
      ) : status ? (
        <p className="tw-note" aria-hidden data-bad={!!refusal || undefined}>
          {status}
        </p>
      ) : sending ? (
        // what Send keeps besides the letter, said before anyone writes (CNIL: tell people at collection)
        <details className="tw-note">
          <summary>{c.privacyShort}</summary>
          <p>
            {c.privacyNote}
            {guarded && ` ${c.privacyTurnstile}`}
          </p>
        </details>
      ) : (
        <p className="tw-note">{c.composeLead}</p>
      )}
      {stamp}
      {guarded && <div ref={humanBox} className="tw-human" data-asking={asking || undefined} />}
    </div>
  );
  return <Lay out={children} sheet={sheet} foot={foot} again={() => again(true)} />;
}
