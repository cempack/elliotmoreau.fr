"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Chevron } from "@/components/Out";
import { useI18n } from "@/i18n/client";
import { useToast } from "@/components/Toasts";
import { useSound } from "@/lib/sound";
import { rpc, type MailHealth, type Overview, type Thread, type ThreadStatus } from "../api";
import { go } from "../route";
import { useReason } from "../useSave";
import { Btn, Empty, Notice, Page, Segmented, Waiting, Warning, fill, useAgo } from "../ui";
import { SenderDetails } from "./SenderDetails";

type Box = "inbox" | "archived" | "spam";
const boxOf = (s: ThreadStatus): Box => (s === "archived" || s === "spam" ? s : "inbox");

/** replies being written, by letter: they outlive a look elsewhere, and a reload */
const DRAFT = "em-admin-reply:";
const readDraft = (id: string) => {
  try {
    return sessionStorage.getItem(DRAFT + id) ?? "";
  } catch {
    return "";
  }
};
const writeDraft = (id: string, text: string) => {
  try {
    if (text) sessionStorage.setItem(DRAFT + id, text);
    else sessionStorage.removeItem(DRAFT + id);
  } catch {}
};

/** a letter in a list: who, about what, when, and whether it's new or answered */
export function LetterRow({ letter: x, on, onOpen }: { letter: Thread; on?: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  const m = t.admin.mail;
  const ago = useAgo();
  return (
    <li className="adm-item" data-on={on || undefined}>
      <button type="button" className="adm-row" onClick={onOpen} aria-current={on ? "true" : undefined}>
        <span className="adm-row-main">
          <span className="adm-row-title" data-new={x.adminUnread ? "" : undefined}>
            {x.name || x.email}
          </span>
          <span className="adm-row-sub">{x.subject || m.noSubject}</span>
        </span>
        <span className="adm-row-side">
          <time dateTime={x.lastAt}>{ago(x.lastAt)}</time>
          {x.adminUnread ? <span className="adm-tag" data-tone="new">{m.new}</span> : x.status === "answered" ? <span className="adm-tag">{m.answered}</span> : null}
        </span>
        <Chevron />
      </button>
    </li>
  );
}

/**
 * The real inbox: letters from the Mail app and replies picked up from the
 * mailbox. The list and the letter stand side by side; narrower, they take
 * turns. A letter can be answered (from Elliot's address, threaded, with
 * the visitor's link), archived or marked spam, and that can be undone.
 */
export function MailPane({ data, id, onChanged }: { data: Overview; id?: string; onChanged: () => void }) {
  const { t } = useI18n();
  const m = t.admin.mail;
  const reason = useReason();
  const ago = useAgo();
  const { notify } = useToast();
  const { blip } = useSound();
  const [box, setBox] = useState<Box>("inbox");
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [failed, setFailed] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Thread | null>(null);
  const [openFailed, setOpenFailed] = useState("");
  const [busy, setBusy] = useState<"check" | "test" | "move" | null>(null);
  const [undo, setUndo] = useState<{ thread: Thread; from: ThreadStatus; text: string } | null>(null);
  const [trouble, setTrouble] = useState("");
  const [health, setHealth] = useState<MailHealth>(data.mail.health);
  // only the last box asked for may answer
  const asked = useRef<Box>("inbox");

  const load = useCallback(
    (b: Box) => {
      asked.current = b;
      return rpc<{ threads: Thread[] }>("mail.list", { status: b }).then((r) => {
        if (asked.current !== b) return;
        if (!r.ok) return setFailed(reason(r));
        setFailed("");
        setThreads(r.threads);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the words only change with the page's language
    [],
  );
  useEffect(() => {
    load(box);
  }, [load, box]);

  const fetchOpen = useCallback(
    (which: string, alive: () => boolean = () => true) =>
      rpc<{ thread: Thread }>("mail.get", { id: which }).then((r) => {
        if (!alive()) return;
        if (!r.ok) return setOpenFailed(r.error === "notfound" ? m.gone : reason(r));
        setOpenFailed("");
        setOpen(r.thread);
        // reading it clears its mark, here and beside Mail
        setThreads((ts) => ts?.map((x) => (x.id === which ? { ...x, adminUnread: 0 } : x)) ?? ts);
        onChanged();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [onChanged],
  );
  useEffect(() => {
    if (!id) return;
    let live = true;
    fetchOpen(id, () => live);
    return () => {
      live = false;
    };
  }, [id, fetchOpen]);

  const letter = id && open?.id === id ? open : null;
  const unwell = !!health.lastError || !health.smtp || !health.imap;
  const q = query.trim().toLowerCase();
  const shown = threads?.filter((x) => !q || [x.name, x.email, x.subject].some((v) => v.toLowerCase().includes(q)));

  const setStatus = async (thread: Thread, status: ThreadStatus) => {
    setBusy("move");
    const r = await rpc("mail.status", { id: thread.id, status });
    setBusy(null);
    if (!r.ok) {
      blip("error");
      setTrouble(reason(r));
      return false;
    }
    setTrouble("");
    blip(status === "spam" ? "trash" : status === "open" ? "tap" : "close");
    load(box);
    onChanged();
    return true;
  };
  const move = async (status: ThreadStatus) => {
    if (!letter) return;
    if (!(await setStatus(letter, status))) return;
    const name = letter.name || letter.email;
    setUndo({ thread: letter, from: letter.status, text: fill(status === "spam" ? m.didSpam : status === "archived" ? m.didArchive : m.didRestore, { name }) });
    go({ pane: "mail" }, { replace: true });
  };

  const check = async () => {
    setBusy("check");
    const r = await rpc<{ health: MailHealth }>("mail.sync");
    setBusy(null);
    if (!r.ok) return setTrouble(reason(r));
    setTrouble("");
    setHealth(r.health);
    load(box);
    onChanged();
  };
  const test = async () => {
    setBusy("test");
    const r = await rpc("mail.test");
    setBusy(null);
    notify(r.ok ? fill(m.testSent, { to: data.mail.addresses.to }) : fill(m.failedSend, { message: reason(r) }), t.shell.apps.admin);
  };

  return (
    <Page
      title={m.title}
      wide
      back={id ? { label: m.back, onClick: () => go({ pane: "mail" }) } : undefined}
    >
      {trouble && <Notice tone="bad">{trouble}</Notice>}
      <div className="adm-split" data-item={id ? "" : undefined}>
        <div className="adm-split-list">
          <Segmented<Box>
            label={m.title}
            value={box}
            onChange={(b) => {
              setThreads(null);
              setBox(b);
            }}
            options={[
              { value: "inbox", label: m.inbox },
              { value: "archived", label: m.archived },
              { value: "spam", label: m.spam },
            ]}
          />
          {undo && (
            <Notice
              action={
                <Btn
                  onClick={async () => {
                    if (await setStatus(undo.thread, undo.from)) setUndo(null);
                  }}
                  disabled={busy === "move"}
                >
                  {t.admin.common.undo}
                </Btn>
              }
            >
              {undo.text}
            </Notice>
          )}
          {threads && threads.length > 7 && (
            <input type="search" className="adm-input" value={query} placeholder={m.search} aria-label={m.search} onChange={(e) => setQuery(e.target.value)} />
          )}
          {!shown ? (
            <Waiting error={failed} onRetry={() => load(box)} />
          ) : shown.length ? (
            <ol className="adm-list">
              {shown.map((x) => (
                <LetterRow key={x.id} letter={x} on={x.id === id} onOpen={() => go({ pane: "mail", id: x.id })} />
              ))}
            </ol>
          ) : (
            <p className="adm-quiet">{q ? m.noMatch : box === "inbox" ? m.empty : box === "archived" ? m.emptyArchived : m.emptySpam}</p>
          )}
          <details className="adm-more" data-bad={unwell || undefined}>
            <summary>
              {unwell && <Warning />}
              {unwell ? m.healthBad : m.healthOk}
            </summary>
            <dl className="adm-facts">
              <div>
                <dt>{m.smtp}</dt>
                <dd>{health.smtp ? m.ok : m.off}</dd>
              </div>
              <div>
                <dt>{m.imap}</dt>
                <dd>
                  {health.imap ? m.ok : m.off}
                  {health.imap && <>, {health.lastSync ? fill(m.lastSync, { time: ago(health.lastSync) }) : m.never}</>}
                </dd>
              </div>
            </dl>
            {health.lastError && <p className="adm-error">{health.lastError}</p>}
            {!health.smtp && <p>{m.smtpFix}</p>}
            {!health.imap && <p>{m.imapFix}</p>}
            {(health.imap || health.smtp) && (
              <div className="adm-keys">
                {health.imap && (
                  <Btn onClick={check} disabled={busy === "check"}>
                    {busy === "check" ? m.checking : m.check}
                  </Btn>
                )}
                {health.smtp && (
                  <Btn onClick={test} disabled={busy === "test"}>
                    {m.test}
                  </Btn>
                )}
              </div>
            )}
          </details>
        </div>

        <div className="adm-split-item">
          {letter ? (
            <Letter
              key={letter.id}
              letter={letter}
              canSend={health.smtp}
              actions={
                boxOf(letter.status) !== "inbox" ? (
                  <Btn onClick={() => move("open")} disabled={busy === "move"}>
                    {letter.status === "spam" ? m.notSpam : m.unarchive}
                  </Btn>
                ) : (
                  <>
                    <Btn onClick={() => move("archived")} disabled={busy === "move"}>
                      {m.archive}
                    </Btn>
                    <Btn kind="danger" onClick={() => move("spam")} disabled={busy === "move"}>
                      {m.markSpam}
                    </Btn>
                  </>
                )
              }
              onSent={async () => {
                setUndo(null);
                await fetchOpen(letter.id);
                load(box);
              }}
            />
          ) : id ? (
            <Waiting error={openFailed} onRetry={() => fetchOpen(id)} />
          ) : (
            <Empty art="letter">{m.pick}</Empty>
          )}
        </div>
      </div>
    </Page>
  );
}

function Letter({
  letter,
  canSend,
  actions,
  onSent,
}: {
  letter: Thread;
  canSend: boolean;
  /** archive, spam, or back: beside the letter they move */
  actions: React.ReactNode;
  onSent: () => Promise<unknown>;
}) {
  const { t, lang } = useI18n();
  const m = t.admin.mail;
  const reason = useReason();
  const { notify } = useToast();
  const { blip } = useSound();
  const [reply, setReplyState] = useState(() => readDraft(letter.id));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const setReply = (v: string) => {
    setReplyState(v);
    writeDraft(letter.id, v);
  };
  const date = new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  const mailto = Object.entries({ subject: letter.subject ? `Re: ${letter.subject}` : "", body: reply })
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");

  const send = async () => {
    if (!reply.trim() || sending) return;
    setSending(true);
    setError("");
    const r = await rpc("mail.reply", { id: letter.id, body: reply });
    if (!r.ok) {
      setSending(false);
      blip("error");
      return setError(fill(m.failedSend, { message: reason(r) }));
    }
    blip("send");
    notify(m.sent, t.shell.apps.admin);
    setReply("");
    await onSent();
    setSending(false);
  };

  return (
    <article className="adm-letter">
      <header>
        <div>
          <h2 className="adm-letter-subject">{letter.subject || m.noSubject}</h2>
          <p className="adm-letter-from">
            {letter.name && <strong>{letter.name}</strong>}
            <a href={`mailto:${letter.email}`}>{letter.email}</a>
            <span>{letter.lang === "fr" ? m.inFrench : m.inEnglish}</span>
          </p>
        </div>
        <div className="adm-keys">{actions}</div>
      </header>
      <ol className="adm-messages">
        {letter.messages?.map((x) => (
          <li key={x.id} data-dir={x.direction}>
            <p className="adm-message-meta">
              <strong>{x.direction === "out" ? m.you : letter.name || letter.email}</strong>{" "}
              <time dateTime={x.createdAt}>{date.format(new Date(x.createdAt))}</time>{" "}
              {x.source === "site" ? m.viaSite : x.source === "imap" ? m.viaMail : m.viaAdmin}
            </p>
            <p className="adm-message-body" lang={letter.lang}>
              {x.body}
            </p>
            {x.error && <p className="adm-error">{x.error}</p>}
            {x.direction === "in" && x.sender && <SenderDetails s={x.sender} />}
          </li>
        ))}
      </ol>
      {/* nothing can leave from here: no box to write in, the mail app instead (with whatever was already written) */}
      {letter.status !== "spam" && !canSend && (
        <Notice
          tone="warn"
          title={m.noSmtp}
          action={
            <a className="adm-key" data-kind="primary" href={`mailto:${letter.email}?${mailto}`}>
              {m.useMailApp}
            </a>
          }
        >
          {m.noSmtpReply}
        </Notice>
      )}
      {letter.status !== "spam" && canSend && (
        <form
          className="adm-reply"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label className="adm-label" htmlFor="admin-reply">
            {fill(m.replyTo, { name: letter.name || letter.email })}
          </label>
          <textarea
            id="admin-reply"
            className="adm-input adm-area"
            style={{ "--rows": 5 } as React.CSSProperties}
            rows={5}
            lang={letter.lang}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                send();
              }
            }}
          />
          {error && (
            <p className="adm-error" role="alert">
              {error}
            </p>
          )}
          <Btn kind="primary" type="submit" disabled={!reply.trim() || sending}>
            {sending ? m.sending : m.send}
          </Btn>
        </form>
      )}
    </article>
  );
}
