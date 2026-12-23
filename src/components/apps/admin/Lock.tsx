"use client";

import { useState, useSyncExternalStore } from "react";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { auth, type AuthState } from "./api";
import { Btn, fill } from "./ui";

type View = "locked" | "setup" | "recovery";

const noop = () => () => {};

/** "45 s" / "3 min" */
const wait = (ms: number) => (ms < 60_000 ? `${Math.ceil(ms / 1000)} s` : `${Math.ceil(ms / 60_000)} min`);

/** a WebAuthn ceremony's failure, as one of the dictionary's errors */
function ceremonyError(err: unknown): string {
  const name = (err as { name?: string; code?: string })?.name;
  const code = (err as { code?: string })?.code;
  if (code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED" || name === "InvalidStateError") return "exists";
  if (name === "NotAllowedError" || name === "AbortError") return "cancelled";
  return "failed";
}

/**
 * The room's computer, close up, with whatever is asked on its glass. A
 * photo, not the live room: this has to open at once.
 */
export function Screen({ busy, children }: { busy?: boolean; children: React.ReactNode }) {
  return (
    <div className="adm-lock">
      <div className="adm-photo" aria-hidden />
      <div className="adm-glass" data-busy={busy || undefined}>
        <p className="adm-glass-bar" aria-hidden>
          emOS
        </p>
        <div className="adm-glass-body">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="adm-glass-art" src="/desk/admin-system.png" alt="" width={88} height={88} />
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Locked: one button and a passkey. First run (no passkey anywhere) asks
 * for the setup token instead; a recovery code stands in when every device
 * is lost. A new key from setup shows its recovery codes once.
 */
export function Lock({
  state,
  note,
  onUnlocked,
  onCodes,
}: {
  state: AuthState;
  /** why it's locked, when it isn't the usual reason */
  note?: string;
  onUnlocked: () => void;
  onCodes: (codes: string[]) => void;
}) {
  const { t } = useI18n();
  const l = t.admin.lock;
  const { blip } = useSound();
  const [view, setView] = useState<View>(state.setup ? "setup" : "locked");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [code, setCode] = useState("");
  const supported = useSyncExternalStore(noop, browserSupportsWebAuthn, () => true);

  const say = (e: string, retryIn?: number) => {
    const msg = (l.errors as Record<string, string>)[e] ?? l.errors.failed;
    setError(fill(msg, { time: wait(retryIn ?? 0) }));
    blip("error");
  };

  const unlock = async () => {
    setBusy(true);
    setError("");
    try {
      const opts = await auth<{ options: Parameters<typeof startAuthentication>[0]["optionsJSON"] }>("login.options");
      if (!opts.ok) return say(opts.error, opts.retryIn);
      let response;
      try {
        response = await startAuthentication({ optionsJSON: opts.options });
      } catch (err) {
        return say(ceremonyError(err));
      }
      const res = await auth("login.verify", { response });
      if (!res.ok) return say(res.error, res.retryIn);
      // the lock giving: a key turning, the bolt drawn back
      blip("unlock");
      onUnlocked();
    } finally {
      setBusy(false);
    }
  };

  const register = async (grant: { setupToken?: string; recoveryCode?: string }) => {
    setBusy(true);
    setError("");
    try {
      const opts = await auth<{ options: Parameters<typeof startRegistration>[0]["optionsJSON"] }>("register.options", grant);
      if (!opts.ok) return say(opts.error, opts.retryIn);
      let response;
      try {
        response = await startRegistration({ optionsJSON: opts.options });
      } catch (err) {
        return say(ceremonyError(err));
      }
      const res = await auth<{ recoveryCodes?: string[] }>("register.verify", { response });
      if (!res.ok) return say(res.error, res.retryIn);
      blip("success");
      if (res.recoveryCodes?.length) onCodes(res.recoveryCodes);
      else onUnlocked();
    } finally {
      setBusy(false);
    }
  };

  const title = view === "setup" ? l.setupTitle : view === "recovery" ? l.recoveryTitle : l.locked;
  const to = (v: View) => {
    setView(v);
    setError("");
  };
  const problem = (
    <p className="adm-glass-error" role="alert">
      {error}
    </p>
  );

  return (
    <Screen busy={busy}>
      <h1>{title}</h1>
      {!supported ? (
        <p>{l.errors.unsupported}</p>
      ) : view === "locked" ? (
        <>
          <p>{note ?? l.lede}</p>
          <Btn kind="primary" onClick={unlock} disabled={busy} autoFocus>
            {busy ? l.waiting : l.unlock}
          </Btn>
          {problem}
          <button type="button" className="adm-glass-link" onClick={() => to("recovery")}>
            {l.lost}
          </button>
        </>
      ) : view === "setup" ? (
        state.setupReady ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (token.trim()) register({ setupToken: token.trim() });
            }}
          >
            <p id="adm-setup-d">{l.setupLede}</p>
            <input
              className="adm-input"
              data-mono=""
              type="password"
              autoComplete="off"
              spellCheck={false}
              aria-label={l.setupToken}
              aria-describedby="adm-setup-d"
              placeholder={l.setupToken}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              autoFocus
            />
            <Btn kind="primary" type="submit" disabled={busy || !token.trim()}>
              {busy ? l.waiting : l.register}
            </Btn>
            {problem}
          </form>
        ) : (
          <p>{l.setupMissing}</p>
        )
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) register({ recoveryCode: code.trim() });
          }}
        >
          <p id="adm-recovery-d">{l.recoveryLede}</p>
          <input
            className="adm-input"
            data-mono=""
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-label={l.recoveryCode}
            aria-describedby="adm-recovery-d"
            placeholder="XXXX-XXXX-XXXX"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoFocus
          />
          <Btn kind="primary" type="submit" disabled={busy || !code.trim()}>
            {busy ? l.waiting : l.useCode}
          </Btn>
          {problem}
          <button type="button" className="adm-glass-link" onClick={() => to("locked")}>
            {l.back}
          </button>
        </form>
      )}
    </Screen>
  );
}

/** the recovery codes, shown once after the first key (or on regenerate) */
export function Codes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useI18n();
  const l = t.admin.lock;
  const [copied, setCopied] = useState(false);
  const text = codes.join("\n");
  const download = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`emOS admin recovery codes\n${new Date().toISOString().slice(0, 10)}\n\n${text}\n`], { type: "text/plain" }));
    a.download = "emos-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="adm-codes">
      <div>
        <h1 className="adm-title">{l.codesTitle}</h1>
        <p>{l.codesLede}</p>
        <ol>
          {codes.map((c) => (
            <li key={c}>
              <code>{c}</code>
            </li>
          ))}
        </ol>
        <div className="adm-codes-keys">
          <Btn
            onClick={() =>
              navigator.clipboard
                .writeText(text)
                .then(() => setCopied(true))
                .catch(() => {})
            }
          >
            {copied ? l.copied : l.copy}
          </Btn>
          <Btn onClick={download}>{l.download}</Btn>
          <Btn kind="primary" onClick={onDone}>
            {l.saved}
          </Btn>
        </div>
      </div>
    </div>
  );
}
