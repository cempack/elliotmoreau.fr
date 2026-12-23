"use client";

import "./admin.css";
import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { auth, type AuthState } from "./api";
import { Desk } from "./Desk";
import { Codes, Lock, Screen } from "./Lock";
import { hasUnsaved } from "./route";
import { Btn } from "./ui";

/**
 * Elliot's admin. Locked, it asks for a passkey (Lock); open, it is the
 * sections and the one that's picked (Desk). A page of its own: no top bar, Dock or live room
 * (OSShell), so it opens fast. Reached from the Terminal (`sudo -i`);
 * hidden everywhere else.
 */
export function AdminApp() {
  const { t } = useI18n();
  const a = t.admin;
  const { blip } = useSound();
  const [state, setState] = useState<AuthState | null>(null);
  const [failed, setFailed] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  /** the session ran out over unsaved changes: they're kept behind the lock */
  const [held, setHeld] = useState(false);

  const load = useCallback(
    () =>
      auth<AuthState>("state").then((r) => {
        if (!r.ok) return setFailed(true);
        setState({ signedIn: r.signedIn, setup: r.setup, setupReady: r.setupReady });
        if (r.signedIn) setHeld(false);
      }),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  // any call that finds the session gone locks the admin again
  useEffect(() => {
    const onExpired = () => {
      setHeld(hasUnsaved());
      setState((s) => (s ? { ...s, signedIn: false } : s));
    };
    window.addEventListener("emos-admin-expired", onExpired);
    return () => window.removeEventListener("emos-admin-expired", onExpired);
  }, []);

  const lock = async () => {
    await auth("logout");
    blip("close");
    setHeld(false);
    setState((s) => (s ? { ...s, signedIn: false, setup: false } : s));
  };

  if (codes)
    return (
      <Codes
        codes={codes}
        onDone={() => {
          setCodes(null);
          load();
        }}
      />
    );
  if (!state && failed)
    return (
      <Screen>
        <p role="status">{a.lock.errors.unavailable}</p>
        <Btn
          kind="primary"
          onClick={() => {
            setFailed(false);
            load();
          }}
        >
          {a.lock.retry}
        </Btn>
      </Screen>
    );
  // a moment of plain night: whichever page comes next brings its own river
  if (!state)
    return (
      <main className="adm-lock">
        <div className="adm-river" data-tall="strip" />
        <p role="status" className="sr-only">
          {a.common.loading}
        </p>
      </main>
    );
  return (
    <>
      {(state.signedIn || held) && (
        <div hidden={!state.signedIn}>
          <Desk onLock={lock} />
        </div>
      )}
      {!state.signedIn && (
        <Lock key={state.setup ? "setup" : "lock"} state={state} note={held ? a.lock.held : undefined} onUnlocked={load} onCodes={setCodes} />
      )}
    </>
  );
}
