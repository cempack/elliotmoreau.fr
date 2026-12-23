"use client";

import "./admin.css";
import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { ahead, auth, rpc, type AuthState, type Overview } from "./api";
import { Dawn } from "./Dawn";
import { Desk } from "./Desk";
import { Codes, Lock, Screen } from "./Lock";
import { hasUnsaved, opensOnToday } from "./route";
import { wakePainter } from "./sky/River";
import { Btn } from "./ui";

/** this browser was signed in last time, so what the first page needs is asked for straight away */
const OPEN_KEY = "em-admin-open";
const wasOpen = () => {
  try {
    return localStorage.getItem(OPEN_KEY) === "1";
  } catch {
    return false;
  }
};
const remember = (open: boolean) => {
  try {
    if (open) localStorage.setItem(OPEN_KEY, "1");
    else localStorage.removeItem(OPEN_KEY);
  } catch {}
};

/** everything Today shows, or what every other section needs */
const gather = () => Promise.all([ahead("overview"), ...(opensOnToday() ? [ahead("mail.list", { status: "inbox" }), ahead("stats", { range: 7 }), ahead("stats", { range: 1 })] : [])]);

/** from the lock to the admin and back: the river changes height, the rest crosses over */
function swap(change: () => void) {
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  const root = document.documentElement;
  root.classList.add("adm-swap");
  document
    .startViewTransition(() => flushSync(change))
    .finished.finally(() => root.classList.remove("adm-swap"));
}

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
  /** what the first page needs, fetched before it opens so that it opens whole */
  const [first, setFirst] = useState<Overview | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  /** the session ran out over unsaved changes: they're kept behind the lock */
  const [held, setHeld] = useState(false);

  const load = useCallback(async (unlocking = false) => {
    const early = !unlocking && wasOpen() ? gather() : null;
    const r = await auth<AuthState>("state");
    if (!r.ok) return setFailed(true);
    remember(r.signedIn);
    if (r.signedIn) await (early ?? gather());
    const o = r.signedIn ? await rpc<Overview>("overview") : null;
    const change = () => {
      setFirst(o?.ok ? o : null);
      setState({ signedIn: r.signedIn, setup: r.setup, setupReady: r.setupReady });
      if (r.signedIn) setHeld(false);
    };
    if (unlocking) swap(change);
    else change();
  }, []);

  useEffect(() => {
    wakePainter();
    const id = requestAnimationFrame(() => void load());
    return () => cancelAnimationFrame(id);
  }, [load]);

  // any call that finds the session gone locks the admin again
  useEffect(() => {
    const onExpired = () => {
      remember(false);
      setHeld(hasUnsaved());
      setState((s) => (s ? { ...s, signedIn: false } : s));
    };
    window.addEventListener("emos-admin-expired", onExpired);
    return () => window.removeEventListener("emos-admin-expired", onExpired);
  }, []);

  // signed out from another device: this one locks by itself, within seconds or as it's looked at again
  const open = state?.signedIn;
  useEffect(() => {
    if (!open) return;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      auth<{ stands: boolean }>("stands").then((r) => {
        if (r.ok && !r.stands) window.dispatchEvent(new Event("emos-admin-expired"));
      });
    };
    const timer = window.setInterval(check, 10_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, [open]);

  const lock = async () => {
    await auth("logout");
    blip("close");
    remember(false);
    swap(() => {
      setHeld(false);
      setState((s) => (s ? { ...s, signedIn: false, setup: false } : s));
    });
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
  return (
    <>
      {state && (state.signedIn || held) && (
        <div hidden={!state.signedIn}>
          <Desk first={first} onLock={lock} />
        </div>
      )}
      {state && !state.signedIn && (
        <Lock
          key={state.setup ? "setup" : "lock"}
          state={state}
          note={held ? a.lock.held : undefined}
          onUnlocked={() => load(true)}
          onCodes={setCodes}
        />
      )}
      {!state && <main className="adm-lock" />}
      <Dawn done={!!state} />
    </>
  );
}
