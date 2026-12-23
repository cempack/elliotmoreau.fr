"use client";

import "@/components/ui/small.css";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";

type Slip = { id: number; text: string; title?: string; gone?: boolean };
type Notify = (text: string, title?: string) => void;

const Ctx = createContext<{ notify: Notify }>({ notify: () => {} });
export const useToast = () => useContext(Ctx);

const MAX = 3;
const LIFETIME = 4200;
/** ms its way out takes (small.css) */
const LEAVE = 180;

function subscribeVisibility(cb: () => void) {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
}

/**
 * What just happened, on a slip of paper: `notify(text, title)`. On a
 * phone it lies over the top bar, the one strip nobody works on; with more
 * room, in the bottom left corner. It goes by itself, sooner with a tap,
 * and waits while someone holds it or looks at another tab.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [slips, setSlips] = useState<Slip[]>([]);
  const last = useRef(0);
  const { t } = useI18n();

  const dismiss = useCallback((id: number) => {
    setSlips((all) => all.map((x) => (x.id === id ? { ...x, gone: true } : x)));
    window.setTimeout(() => setSlips((all) => all.filter((x) => x.id !== id)), LEAVE);
  }, []);
  const notify = useCallback<Notify>((text, title) => {
    const id = ++last.current;
    setSlips((all) => [{ id, text, title }, ...all].slice(0, MAX));
  }, []);
  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <ol className="slips" aria-live="polite" aria-label={t.shell.toast.region}>
        {slips.map((s) => (
          <SlipOf key={s.id} slip={s} onDismiss={dismiss} close={t.shell.dismiss} />
        ))}
      </ol>
    </Ctx.Provider>
  );
}

function SlipOf({ slip: { id, text, title, gone }, onDismiss, close }: { slip: Slip; onDismiss: (id: number) => void; close: string }) {
  const [held, setHeld] = useState(false);
  const hidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => false);
  const wait = held || hidden || gone;

  useEffect(() => {
    if (wait) return;
    const timer = window.setTimeout(() => onDismiss(id), LIFETIME);
    return () => window.clearTimeout(timer);
  }, [wait, id, onDismiss]);

  return (
    <li className="slip" data-gone={gone || undefined} onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)} onPointerLeave={() => setHeld(false)}>
      <button type="button" className="slip-paper k-paper" title={close} onClick={() => onDismiss(id)} onFocus={(e) => setHeld(e.currentTarget.matches(":focus-visible"))} onBlur={() => setHeld(false)}>
        {title && <strong>{title}</strong>}
        <span>{text}</span>
      </button>
    </li>
  );
}
