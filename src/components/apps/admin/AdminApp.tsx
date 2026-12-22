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
 * Elliot's admin, on the room's old computer. Locked, it is the machine
 * itself with the question on its glass; a passkey opens it, and the glass
 * fills the page (Desk). A page of its own: no top bar, Dock or live room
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
  if (!state)
    return (
      <Screen busy={!failed}>
        <h1>{a.lock.locked}</h1>
        <p role="status">{failed ? a.lock.errors.unavailable : a.common.loading}</p>
        {failed && (
          <Btn
            kind="primary"
            onClick={() => {
              setFailed(false);
              load();
            }}
          >
            {a.lock.retry}
          </Btn>
        )}
      </Screen>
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
