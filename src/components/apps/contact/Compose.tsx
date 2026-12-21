"use client";

import { Chevron } from "@/components/Out";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { m } from "motion/react";
import { useI18n } from "@/i18n/client";
import { useIsMac, useReduced } from "@/hooks/env";
import { useSound } from "@/lib/sound";
import { spring } from "@/lib/motion";
import { contentTop, scrollToY, scrollTop, scroller, scrollerBottom, scrollerTop } from "@/lib/scroller";
import { SOCIALS } from "@/lib/places";
import { SITE_MAILTO } from "@/lib/socials";
import { PixelGlyph } from "@/components/glyphs";
import { EmosMark } from "@/components/os/menubar/glyphs";
import { clues, sendLetter, type SendError } from "./api";
import { CopyButton } from "./Copy";
import { useStatus } from "@/components/os/SiteData";
import { markAt, type Mark } from "./postmark";
import { ReadEstimate } from "./ReadEstimate";
import { MailStage, type StageHandle } from "./MailStage";
import { Postmark } from "./Postmark";
import { Postcard, Postcards, views } from "./Postcard";
import { SITE_URL } from "@/i18n/config";
import { G_ARROW, G_OPEN } from "./glyphs";
import {
  EMAIL_RE,
  LETTER_MAX,
  MAILTO_SAFE,
  draftFile,
  fill,
  launchMail,
  loadFrom,
  mailtoHref,
  plural,
  saveFrom,
  slug,
  wordCount,
  type From,
} from "./mail";
import { useDraft } from "./useDraft";
import { useTurnstile } from "./turnstile";

export type Phase = "compose" | "sending" | "sent" | "ready";
/** "send": the site delivers it (SMTP is set up); "mailto": the visitor's own mail app does */
export type Mode = "send" | "mailto";

const CHIPS = [
  { id: "project", chip: "chipProject", subject: "subjectProject", prompt: "bodyProject" },
  { id: "collab", chip: "chipCollab", subject: "subjectCollab", prompt: "bodyCollab" },
  { id: "question", chip: "chipQuestion", subject: "subjectQuestion", prompt: "bodyQuestion" },
  { id: "hi", chip: "chipHi", subject: "subjectHi", prompt: "bodyHi" },
] as const;

/** a letter written faster than this is refused by the server; an honest quick one just waits the rest */
const MIN_COMPOSE_MS = 3_100;

type Refusal = "body" | "email" | "badEmail";

/**
 * Windows: once the message box scrolls inside itself, Lenis leaves the
 * wheel to it (`data-lenis-prevent`); phones grow it with the page instead.
 */
function scrollsInside(ta: HTMLTextAreaElement) {
  const inside = window.matchMedia("(min-width: 768px)").matches && ta.scrollHeight > ta.clientHeight + 1;
  ta.toggleAttribute("data-lenis-prevent", inside);
}

/** Spotlight's dead letter asks for the message field on arrival (a
    session flag, taken once; kept here until focus actually lands, so a
    remount on the way doesn't lose it) */
let bodyFocusPending = false;
function takeBodyFocus() {
  try {
    if (sessionStorage.getItem("em-mail-focus") === "body") {
      sessionStorage.removeItem("em-mail-focus");
      bodyFocusPending = true;
    }
  } catch {}
  return bodyFocusPending;
}

/** who it's from, remembered in this browser (restored after mount, saved shortly after a change) */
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

/**
 * New message: a Mail compose sheet (To, From, Subject with quick ideas,
 * the message) beside Elliot's letterbox in Toulouse, which prints his real
 * hours and when he's likely to read it, and a typewriter that types the
 * letter as it's written. One action, Send (or ⌘↵), and everything around
 * it shows what it does: the franking meter strikes a Toulouse postmark on
 * the letter, and the globe flies it there.
 *
 * With mail set up (mode "send"), Send delivers it from the site: the
 * envelope seals while the server sends, and flies only once Elliot's
 * mailbox has accepted it (then, while he's home, it drops into the
 * letterbox's slot); the card says when it's likely to be read, and the
 * letter joins the visitor's Sent mailbox. Without it (or if
 * the server says it can't), the message is handed to the viewer's own
 * mail app through a mailto: link, and the UI says so.
 *
 * The draft lives here so typing only updates this sheet.
 */
export function Compose({
  formId,
  mode,
  turnstileKey,
  onDelivered,
  onOpenSent,
  onFallback,
}: {
  formId: string;
  mode: Mode;
  turnstileKey?: string;
  /** the site delivered it: here is the visitor's key to the thread */
  onDelivered: (token: string, subject: string) => void;
  onOpenSent: (token: string) => void;
  /** the server can't send right now: the rest of the visit uses the mailto path */
  onFallback: () => void;
}) {
  const { t, lang } = useI18n();
  const c = t.contact;
  const [front, showFront] = useState(true);
  const [plain, setPlain] = useState(false);
  const [view, setView] = useState(1);
  const review = useRef<HTMLDialogElement>(null);
  const fr = lang === "fr";
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.has("subject") || params.has("body"))
      queueMicrotask(() => {
        showFront(false);
        setPlain(true);
      });
    try {
      const id = views.indexOf(localStorage.getItem("emos.card") ?? "");
      if (id >= 0) queueMicrotask(() => setView(id));
    } catch {}
  }, []);
  const state = useDraft();
  const { draft, saved, update } = state;
  const [from, setFrom] = useFrom();
  const status = useStatus();
  const reduced = useReduced();
  const isMac = useIsMac();
  const { blip } = useSound();
  const email = SOCIALS.email;
  const uid = useId();
  const sending = mode === "send";
  const {
    boxRef: humanBox,
    asking,
    prime,
    take,
    on: guarded,
  } = useTurnstile(sending ? turnstileKey : undefined, lang);

  const [phase, go] = useState<Phase>("compose");
  const [returned, setReturned] = useState(false);
  /** the franking meter's postmark on the letter, once it is franked, and how hard it was struck */
  const [mark, setMark] = useState<Mark | null>(null);
  /** Send was refused (nothing written, no address): the status says why for a moment */
  const [refused, setRefused] = useState<Refusal | null>(null);
  /** the server turned the letter down, or couldn't send it */
  const [sendError, setSendError] = useState<SendError | null>(null);
  /** delivered by the site: the token for "Open in Sent" */
  const [delivered, setDelivered] = useState<string | null>(null);
  /** the server couldn't send, so this one went the mailto way */
  const [fellBack, setFellBack] = useState(false);
  /** Send is waiting for Turnstile's word */
  const [checking, setChecking] = useState(false);
  /** part of the message was pasted in (sent with the letter, for spotting copy-paste spam) */
  const pasted = useRef(false);
  const refuseTimer = useRef(0);
  const sendTimer = useRef(0);
  useEffect(
    () => () => {
      window.clearTimeout(refuseTimer.current);
      window.clearTimeout(sendTimer.current);
    },
    [],
  );

  const stageRef = useRef<StageHandle>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const footRef = useRef<HTMLDivElement>(null);
  const footEndRef = useRef<HTMLSpanElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const hpRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<"subject" | "body" | "email" | "result" | null>(null);
  /** the subject the visitor typed, kept while a quick idea stands in for it */
  const custom = useRef("");
  /** when writing started (first keystroke, or the sheet appearing) and the server's answer */
  const startedAt = useRef<number | null>(null);
  const mountedAt = useRef(0);
  const outcome = useRef<Awaited<ReturnType<typeof sendLetter>> | null>(null);
  useEffect(() => {
    mountedAt.current = performance.now();
  }, []);

  const suffix = plain ? "" : "\n\n— Toulouse · " + SITE_URL + "/studio/" + views[view] + ".png";
  const outgoing = { ...draft, body: draft.body + suffix };
  const href = mailtoHref(SITE_MAILTO, outgoing);
  const reviewLabel = fr ? "Vérifier la lettre" : "Review letter";
  const words = wordCount(draft.body);
  const wordsLabel = plural(lang, words, c.wordOne, c.words);
  const empty = !draft.subject.trim() && !draft.body.trim();
  const tooLong = !sending && href.length > MAILTO_SAFE;
  const emailTyped = from.email.trim();
  /** what stops Send right now, if anything */
  const blocker: Refusal | null = sending
    ? !draft.body.trim()
      ? "body"
      : !emailTyped
        ? "email"
        : !EMAIL_RE.test(emailTyped)
          ? "badEmail"
          : null
    : empty
      ? "body"
      : null;
  const activeChip = CHIPS.find((ch) => c[ch.subject] === draft.subject.trim());
  const placeholder = activeChip ? `${c.bodyPlaceholder}\n\n${c[activeChip.prompt]}` : c.bodyPlaceholder;
  const replyDays = Math.max(1, status.replyDays);

  // the window subtitle names the file once the draft is saved
  useEffect(() => {
    if (saved) draftFile.set(slug(draft.subject));
  }, [saved, draft.subject]);
  useEffect(() => () => draftFile.set(""), []);

  // Cloudflare wants a tick: bring its box into view (the pinned footer would cover it)
  useEffect(() => {
    if (asking) humanBox.current?.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
  }, [asking, humanBox, reduced]);

  // arriving from Spotlight's dead letter: straight to the message
  useEffect(() => {
    if (!takeBodyFocus()) return;
    queueMicrotask(() => showFront(false));
    // after the window has opened (and anything restoring focus has run)
    const ids = [420, 900].map((ms) =>
      window.setTimeout(() => {
        const el = bodyRef.current;
        if (!el) return;
        if (document.activeElement !== el) el.focus({ preventScroll: true });
        if (document.activeElement === el) bodyFocusPending = false;
      }, ms),
    );
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, []);

  // focus lands where the last action points, once the new state is on screen
  useEffect(() => {
    const f = focusNext.current;
    if (!f) return;
    focusNext.current = null;
    if (f !== "result") {
      (f === "subject" ? subjectRef.current : f === "email" ? emailRef.current : bodyRef.current)?.focus();
      return;
    }
    const h = resultRef.current;
    const card = h?.closest<HTMLElement>(".app-contact-result");
    if (!h || !card) return;
    // keep the confirmation (and the landed globe over it, on phones) clear of the sticky title bar before focusing it
    const flight = card.parentElement?.querySelector<HTMLElement>(
      '.app-contact-flight:not([data-show="rest"])',
    );
    const anchor =
      flight && flight.getBoundingClientRect().top < card.getBoundingClientRect().top ? flight : card;
    const top = parseFloat(getComputedStyle(card).scrollMarginTop) || 0;
    const rTop = anchor.getBoundingClientRect().top - scrollerTop();
    if (rTop < top || rTop > (scrollerBottom() - scrollerTop()) * 0.55)
      scrollToY(scrollTop() + rTop - top, !reduced);
    h.focus({ preventScroll: true });
  }, [phase, reduced, sendError]);

  /**
   * Windows: the message box takes whatever height is left above the Dock,
   * like a compose window's body, so the whole sheet and Send are in view
   * at once and a long message scrolls inside it. Only on very short
   * windows does the card still run past the fold (the footer then pins).
   * Measured before paint, written straight to the DOM (no re-render).
   */
  useLayoutEffect(() => {
    const ta = bodyRef.current;
    const form = ta?.form;
    const foot = footRef.current;
    const root = form?.parentElement;
    if (!ta || !form || !foot || !root || phase !== "compose") return;
    const wide = window.matchMedia("(min-width: 768px)");
    let raf = 0;
    const fit = () => {
      if (!wide.matches) {
        form.style.removeProperty("--app-contact-fit");
        scrollsInside(ta);
        return;
      }
      const r = ta.getBoundingClientRect();
      // where it sits with the window scrolled to the top
      const top = scrollerTop() + contentTop(ta);
      // what the sheet keeps below the textarea (its footer)
      const below = form.getBoundingClientRect().bottom - r.bottom;
      const pin = parseFloat(getComputedStyle(foot).bottom) || 0;
      // (2px short of the line, so the footer reads as resting, not pinned)
      const room = Math.floor(scrollerBottom() - pin - top - below) - 2;
      if (form.style.getPropertyValue("--app-contact-fit") !== `${room}px`)
        form.style.setProperty("--app-contact-fit", `${room}px`);
      scrollsInside(ta);
    };
    const later = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fit);
    };
    fit();
    const ro = new ResizeObserver(later);
    ro.observe(root);
    window.addEventListener("resize", later);
    wide.addEventListener("change", later);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", later);
      wide.removeEventListener("change", later);
    };
  }, [phase, sending]);

  // the footer pins above the Dock while the card runs below the fold; it gets its own material only then
  useEffect(() => {
    const foot = footRef.current;
    const end = footEndRef.current;
    if (!foot || !end || phase !== "compose") return;
    let io: IntersectionObserver | null = null;
    let raf = 0;
    const observe = () => {
      io?.disconnect();
      const pin = parseFloat(getComputedStyle(foot).bottom);
      if (getComputedStyle(foot).position !== "sticky" || Number.isNaN(pin)) {
        delete foot.dataset.stuck;
        return;
      }
      io = new IntersectionObserver(
        ([en]) => {
          if (!en.isIntersecting && en.rootBounds && en.boundingClientRect.top > en.rootBounds.bottom)
            foot.dataset.stuck = "";
          else delete foot.dataset.stuck;
        },
        // the window's own scroller, not the viewport: a window ends above the Dock, so
        // against the viewport the footer never reads as pinned and sits bare over the text
        { root: scroller(), rootMargin: `0px 0px ${-Math.round(pin) - 1}px 0px`, threshold: 0 },
      );
      io.observe(end);
    };
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(observe);
    };
    observe();
    window.addEventListener("resize", onResize);
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [phase]);

  /** `at`: the input event's timestamp (same clock as performance.now()) */
  const typing = (at: number) => {
    if (startedAt.current == null) startedAt.current = at;
    if (sendError) setSendError(null);
    prime();
  };

  /**
   * The letter is on its way. Sending from the site: delivered (the card
   * and Sent follow), refused or failed (back to the sheet, saying why), or
   * unavailable (over to the mail app after all). The mailto path: over to
   * the mail app, unless the browser would refuse (`canOpen` false), in
   * which case the card offers the click. Returns whether it went out.
   */
  const land = (canOpen: boolean) => {
    const r = outcome.current;
    if (r) {
      outcome.current = null;
      if (r.ok) {
        state.sent();
        setDelivered(r.token);
        onDelivered(r.token, draft.subject.trim());
        focusNext.current = "result";
        go("sent");
        return true;
      }
      if (r.error === "unavailable") {
        onFallback();
        setFellBack(true);
        state.sent();
        const opened = launchMail(href);
        focusNext.current = "result";
        go(opened ? "sent" : "ready");
        return opened;
      }
      setSendError(r.error);
      blip("error");
      setMark(null);
      go("compose");
      stageRef.current?.reset();
      return false;
    }
    state.sent();
    const opened = canOpen && launchMail(href);
    focusNext.current = "result";
    go(opened ? "sent" : "ready");
    return opened;
  };

  // Every submission path goes through the same review, including the keyboard shortcut.
  const send = () => {
    if (phase !== "compose" || front || checking || (sending && outgoing.body.length > LETTER_MAX)) return;
    if (blocker !== null) onRefuse();
    else review.current?.showModal();
  };

  /** the postmark goes on, and off it goes */
  const onStrike = () => {
    if (phase !== "compose" || front || checking || (sending && outgoing.body.length > LETTER_MAX)) return;
    setMark(markAt(new Date()));
    // the franking machine's postmark, struck
    blip("stamp");
    navigator.vibrate?.(8);
    window.clearTimeout(sendTimer.current);
    sendTimer.current = window.setTimeout(leave, reduced ? 0 : 140);
  };

  const onRefuse = () => {
    const why = blocker ?? "body";
    setRefused(why);
    blip("error");
    if (why !== "body" || sending) (why === "body" ? bodyRef : emailRef).current?.focus();
    window.clearTimeout(refuseTimer.current);
    refuseTimer.current = window.setTimeout(() => setRefused(null), 2400);
  };

  /** the letter, to the server: an honest quick writer just waits out the minimum */
  const post = async (ts: string | undefined) => {
    const elapsed = performance.now() - (startedAt.current ?? mountedAt.current);
    if (elapsed < MIN_COMPOSE_MS) await new Promise((r) => window.setTimeout(r, MIN_COMPOSE_MS - elapsed));
    const r = await sendLetter({
      email: from.email.trim(),
      name: from.name.trim(),
      subject: draft.subject.trim(),
      body: outgoing.body,
      lang,
      elapsed: Math.max(elapsed, MIN_COMPOSE_MS),
      hp: hpRef.current?.value ?? "",
      ts,
      clues: clues(pasted.current),
    });
    outcome.current = r;
    return r.ok;
  };

  const leave = async () => {
    if (sending) {
      setSendError(null);
      outcome.current = null;
      // Turnstile's token, usually ready by now; if Cloudflare wants a tick, the sheet (and its box) is still there
      setChecking(true);
      const ts = await take();
      setChecking(false);
      if (ts === null) {
        setMark(null);
        setSendError("verify");
        blip("error");
        return;
      }
      go("sending");
      blip("send");
      stageRef.current?.send(post(ts));
      return;
    }
    blip("send");
    if (!reduced) go("sending");
    stageRef.current?.send();
  };

  const backToCompose = (clear: boolean) => {
    setMark(null);
    setDelivered(null);
    setFellBack(false);
    if (clear) state.clear();
    else state.restore();
    startedAt.current = null;
    mountedAt.current = performance.now();
    if (clear) pasted.current = false;
    focusNext.current = clear ? "subject" : "body";
    setReturned(true);
    go("compose");
    stageRef.current?.reset();
    blip("open");
  };

  const pickChip = (ch: (typeof CHIPS)[number], viaPointer: boolean, at: number) => {
    const on = activeChip?.id === ch.id;
    if (!activeChip) custom.current = draft.subject;
    // off again: whatever the visitor had typed comes back
    update({ subject: on ? custom.current : c[ch.subject] });
    blip("tick");
    typing(at);
    if (!on && viaPointer && !draft.body.trim()) bodyRef.current?.focus();
  };

  const busy = phase === "sending";
  const done = phase === "sent" || phase === "ready";
  const keys = isMac ? "⌘↵" : "Ctrl ↵";
  const refusal =
    refused === "email" ? c.needEmail : refused === "badEmail" ? c.badEmail : refused ? c.writeFirst : "";
  const errorText =
    sendError === "rate"
      ? c.errRate
      : sendError === "invalid"
        ? c.errInvalid
        : sendError === "verify"
          ? c.errVerify
          : sendError
            ? c.errFailed
            : "";
  const busyText = asking ? c.verifyAsk : checking ? c.verifying : sending ? c.sending : c.flying;
  const waiting = busy || checking;
  const emailInvalid =
    (refused === "email" || refused === "badEmail" || sendError === "invalid") &&
    blocker !== null &&
    blocker !== "body";
  const deliveredHere = phase === "sent" && delivered != null;

  return (
    <div
      className="app-contact-compose postal"
      data-phase={phase}
      data-front={front}
      data-plain={plain}
      data-card={views[view]}
    >
      {front && (
        <Postcards
          view={view}
          hasDraft={!empty}
          choose={(i) => {
            setView(i);
            blip("page");
            try {
              localStorage.setItem("emos.card", views[i]);
            } catch {}
          }}
          write={(p) => {
            setPlain(p);
            showFront(false);
            blip("page");
            requestAnimationFrame(() => subjectRef.current?.focus({ preventScroll: true }));
          }}
        />
      )}
      {!front && phase === "compose" && (
        <button
          type="button"
          className="postal-return"
          onClick={() => {
            showFront(true);
            blip("page");
          }}
        >
          <Chevron back /> {fr ? "Cartes postales" : "Postcards"}
        </button>
      )}
      <dialog ref={review} aria-label={reviewLabel} className="postal-review">
        <h2>{reviewLabel}</h2>
        <div>
          {!plain && <Postcard view={view} />}
          <section>
            <strong>{draft.subject || c.noSubject}</strong>
            <p>{outgoing.body}</p>
            {sending && <small>{from.email}</small>}
          </section>
        </div>
        <footer>
          <button type="button" onClick={() => review.current?.close()}>
            {fr ? "Modifier" : "Edit"}
          </button>
          <button
            className="postal-action"
            type="button"
            onClick={() => {
              review.current?.close();
              onStrike();
            }}
          >
            {sending ? c.send : fr ? "Ouvrir la messagerie" : "Open mail app"}
          </button>
        </footer>
      </dialog>
      <div className="app-contact-intro" hidden={front}>
        <header className="app-contact-head">
          <h2 className="app-contact-title">{c.composeTitle}</h2>
        </header>
        <p className="app-contact-lead">{sending ? c.composeLeadSend : c.composeLead}</p>
        <p className="app-contact-habits">
          {replyDays === 1 ? c.habitsOne : fill(c.habits, { n: replyDays })}{" "}
          <a href="#pgp" className="app-contact-habits-key">
            {c.keyLink}
          </a>
        </p>
        {/* what Send keeps besides the letter, said before anyone writes (CNIL: tell people at collection) */}
        {sending && (
          <p className="app-contact-habits app-contact-privacy">
            {c.privacyNote}
            {guarded && ` ${c.privacyTurnstile}`}
          </p>
        )}
      </div>

      <div className="app-contact-stagecol">
        <MailStage
          ref={stageRef}
          phase={phase}
          stamped={mark != null}
          ready={blocker === null}
          reduced={reduced}
          onLand={land}
          doneLabel={delivered ? c.delivered : undefined}
        />
      </div>

      {!done ? (
        <m.form
          key="compose"
          id={formId}
          hidden={front}
          className="app-contact-card app-contact-sheet"
          aria-label={c.composeLabel}
          aria-busy={busy || undefined}
          noValidate
          initial={returned ? (reduced ? { opacity: 0 } : { opacity: 0, y: 14 }) : false}
          animate={{ opacity: 1, y: 0 }}
          transition={reduced ? { duration: 0.15 } : spring.gentle}
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
        >
          <Postmark className="app-contact-postmark" />
          <div className="app-contact-row app-contact-row--to">
            <span className="app-contact-row-label" id={`${uid}-to`}>
              {c.to}
            </span>
            <div className="app-contact-to" role="group" aria-labelledby={`${uid}-to`}>
              <span className="app-contact-to-chip">
                <span className="app-contact-avatar" aria-hidden>
                  <EmosMark size={14} />
                </span>
                <span className="app-contact-to-name">{c.me}</span>
                <span className="app-contact-to-addr">{email}</span>
              </span>
              <CopyButton
                text={email}
                ok={c.copied}
                fail={fill(c.copyFailed, { email })}
                label={fill(c.copyAddressLabel, { email })}
                className="app-contact-iconbtn"
              />
            </div>
          </div>

          {sending && (
            <div className="app-contact-row app-contact-row--from" data-invalid={emailInvalid || undefined}>
              <label className="app-contact-row-label" htmlFor={`${uid}-email`}>
                {c.from}
              </label>
              <div className="app-contact-from">
                <input
                  ref={emailRef}
                  id={`${uid}-email`}
                  className="app-contact-input app-contact-from-email"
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
                  aria-invalid={emailInvalid || undefined}
                  readOnly={busy}
                  onChange={(e) => {
                    setFrom((f) => ({ ...f, email: e.target.value }));
                    if (refused === "email" || refused === "badEmail") setRefused(null);
                    if (startedAt.current == null) startedAt.current = e.timeStamp;
                    if (sendError) setSendError(null);
                    prime();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      (
                        e.currentTarget.parentElement?.querySelector<HTMLInputElement>("input[name=name]") ??
                        subjectRef.current
                      )?.focus();
                    }
                  }}
                />
                <span className="app-contact-from-sep" aria-hidden />
                <input
                  id={`${uid}-name`}
                  className="app-contact-input app-contact-from-name"
                  type="text"
                  name="name"
                  autoComplete="name"
                  enterKeyHint="next"
                  maxLength={80}
                  value={from.name}
                  placeholder={c.fromNamePlaceholder}
                  aria-label={c.fromName}
                  readOnly={busy}
                  onChange={(e) => setFrom((f) => ({ ...f, name: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      subjectRef.current?.focus();
                    }
                  }}
                />
              </div>
            </div>
          )}

          <div className="app-contact-row app-contact-row--subject">
            <label className="app-contact-row-label" htmlFor={`${uid}-subject`}>
              {c.subject}
            </label>
            <input
              ref={subjectRef}
              id={`${uid}-subject`}
              className="app-contact-input"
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
                typing(e.timeStamp);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  bodyRef.current?.focus();
                }
              }}
            />
          </div>

          <div className="app-contact-chips" role="group" aria-label={c.subjectIdeas}>
            {CHIPS.map((ch) => (
              <button
                key={ch.id}
                type="button"
                className="app-contact-chip"
                aria-pressed={activeChip?.id === ch.id}
                disabled={busy}
                onClick={(e) => pickChip(ch, e.detail > 0, e.timeStamp)}
              >
                {activeChip?.id === ch.id && (
                  <m.span
                    layoutId={reduced ? undefined : "app-contact-chip-thumb"}
                    className="app-contact-chip-thumb"
                    transition={spring.snappy}
                    aria-hidden
                  />
                )}
                <span className="app-contact-chip-label">{c[ch.chip]}</span>
              </button>
            ))}
          </div>

          {sending && outgoing.body.length > LETTER_MAX && (
            <p role="alert">
              {fr ? "Message trop long pour une carte." : "Message too long for a postcard. Use plain email."}
            </p>
          )}
          <div className="app-contact-body">
            <label className="sr-only" htmlFor={`${uid}-body`}>
              {c.message}
            </label>
            <textarea
              ref={bodyRef}
              id={`${uid}-body`}
              className="app-contact-textarea"
              name="body"
              rows={9}
              maxLength={sending ? LETTER_MAX - suffix.length : undefined}
              value={draft.body}
              placeholder={placeholder}
              readOnly={busy}
              onChange={(e) => {
                update({ body: e.target.value });
                typing(e.timeStamp);
                scrollsInside(e.currentTarget);
              }}
              onPaste={() => {
                pasted.current = true;
              }}
            />
          </div>

          {/* only bots fill this in */}
          <div className="app-contact-hp" aria-hidden>
            <label>
              {c.hpLabel}
              <input
                ref={hpRef}
                type="text"
                name="emos_url"
                tabIndex={-1}
                autoComplete="off"
                defaultValue=""
              />
            </label>
          </div>

          {tooLong && (
            <div className="app-contact-long" role="note">
              <p>{c.longNote}</p>
              <CopyButton
                text={`${draft.subject.trim() ? `${draft.subject.trim()}\n\n` : ""}${draft.body}`}
                ok={c.copiedMessage}
                fail={c.copyMessageFailed}
                className="app-contact-btn app-contact-btn--small"
              >
                <span>{c.copyMessage}</span>
              </CopyButton>
            </div>
          )}

          {sendError && (
            <div className="app-contact-long app-contact-error" role="alert">
              <p>{errorText}</p>
              {sendError !== "invalid" && (
                <a href={href} className="app-contact-btn app-contact-btn--small">
                  <PixelGlyph cells={G_OPEN} size={12} />
                  <span>{c.useMailApp}</span>
                </a>
              )}
            </div>
          )}

          {/* Cloudflare's check: empty, unless it needs a tick */}
          {guarded && (
            <div ref={humanBox} className="app-contact-turnstile" data-asking={asking || undefined} />
          )}

          <div ref={footRef} className="app-contact-foot">
            <span className="sr-only" aria-live="polite">
              {waiting || asking ? busyText : refusal}
            </span>
            <p className="app-contact-status">
              {waiting || asking ? (
                <span className="app-contact-status-busy">{busyText}</span>
              ) : refused ? (
                <span className="app-contact-status-refused">{refusal}</span>
              ) : (
                <>
                  <span className="tabular">{wordsLabel}</span>
                  {saved && (
                    <>
                      <span aria-hidden> · </span>
                      <span className="app-contact-status-saved">{c.draftSaved}</span>
                    </>
                  )}
                </>
              )}
            </p>
            <button
              ref={sendRef}
              type="submit"
              className="app-contact-btn app-contact-btn--primary app-contact-send"
              aria-label={reviewLabel}
              aria-keyshortcuts={isMac ? "Meta+Enter" : "Control+Enter"}
              disabled={waiting || (sending && outgoing.body.length > LETTER_MAX)}
            >
              <span>{reviewLabel}</span>
              <kbd className="app-contact-kbd" aria-hidden>
                {keys}
              </kbd>
            </button>
          </div>
          <span ref={footEndRef} className="app-contact-foot-end" aria-hidden />
        </m.form>
      ) : deliveredHere ? (
        <m.section
          key="delivered"
          className="app-contact-card app-contact-result"
          aria-labelledby={`${uid}-result`}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduced ? { duration: 0.15 } : spring.gentle}
        >
          <p className="app-contact-eyebrow app-contact-eyebrow--signal">{c.deliveredEyebrow}</p>
          <h3 id={`${uid}-result`} ref={resultRef} tabIndex={-1} className="app-contact-result-title">
            {c.deliveredTitle}
          </h3>
          <p className="app-contact-result-body">{c.deliveredBody}</p>
          <p className="app-contact-result-summary">
            <span className="app-contact-result-subject">{draft.subject.trim() || c.noSubject}</span>
            <span aria-hidden> · </span>
            <span className="tabular">{wordsLabel}</span>
          </p>
          <ReadEstimate />
          <div className="app-contact-actions app-contact-result-actions">
            <button type="button" className="app-contact-btn" onClick={() => onOpenSent(delivered!)}>
              <PixelGlyph cells={G_ARROW} size={14} />
              <span>{c.viewInSent}</span>
            </button>
            <button
              type="button"
              className="app-contact-btn app-contact-btn--ghost app-contact-result-new"
              onClick={() => backToCompose(true)}
            >
              {c.newMessage}
            </button>
          </div>
        </m.section>
      ) : (
        <m.section
          key="result"
          className="app-contact-card app-contact-result"
          aria-labelledby={`${uid}-result`}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduced ? { duration: 0.15 } : spring.gentle}
        >
          <p className="app-contact-eyebrow app-contact-eyebrow--signal">
            {phase === "sent" ? c.sentEyebrow : c.readyEyebrow}
          </p>
          <h3 id={`${uid}-result`} ref={resultRef} tabIndex={-1} className="app-contact-result-title">
            {phase === "sent" ? c.sentTitle : c.readyTitle}
          </h3>
          <p className="app-contact-result-body">
            {fellBack ? c.fallbackBody : phase === "sent" ? c.sentBody : c.readyBody}
          </p>
          <p className="app-contact-result-summary">
            <span className="app-contact-result-subject">{draft.subject.trim() || c.noSubject}</span>
            <span aria-hidden> · </span>
            <span className="tabular">{wordsLabel}</span>
          </p>
          <div className="app-contact-actions app-contact-result-actions">
            <a
              href={href}
              className={`app-contact-btn ${phase === "ready" ? "app-contact-btn--primary" : ""}`}
              onClick={(e) => {
                // a real click opens the mail app: the sealed letter makes the trip it waited for
                if (phase === "ready") {
                  if (!mark) setMark(markAt(new Date()));
                  go("sent");
                }
                stageRef.current?.deliver(e.currentTarget);
              }}
            >
              <PixelGlyph cells={G_OPEN} size={14} />
              <span>{phase === "sent" ? c.openAgain : c.openMail}</span>
            </a>
            <button type="button" className="app-contact-btn" onClick={() => backToCompose(false)}>
              {c.editMessage}
            </button>
            <button
              type="button"
              className="app-contact-btn app-contact-btn--ghost app-contact-result-new"
              onClick={() => backToCompose(true)}
            >
              {c.newMessage}
            </button>
          </div>
          {phase === "sent" && <NothingOpened email={email} />}
        </m.section>
      )}
    </div>
  );
}

/** "Nothing opened? Write to {email} from anywhere.", the address and its copy button kept together. */
function NothingOpened({ email }: { email: string }) {
  const { t } = useI18n();
  const c = t.contact;
  const [before, after = ""] = c.nothingOpened.split("{email}");
  return (
    <p className="app-contact-result-note">
      {before}
      <span className="app-contact-result-addr">
        <span>{email}</span>
        <CopyButton
          text={email}
          ok={c.copied}
          fail={fill(c.copyFailed, { email })}
          label={fill(c.copyAddressLabel, { email })}
          className="app-contact-iconbtn"
        />
      </span>
      {after}
    </p>
  );
}
