"use client";

import "../terminal.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { useKeyboardRoom } from "@/components/apps/work/useKeyboardRoom";
import { Icon } from "@/components/apps/work/icons";
import { useReduced } from "@/hooks/env";
import { useI18n } from "@/i18n/client";
import { useTerminal } from "../Terminal";
import { Session } from "./Session";

/** `rm -rf /`: whatever the terminal stands in shudders once */
function useShake() {
  const [shaking, setShaking] = useState(false);
  const timer = useRef(0);
  const shake = useCallback(() => {
    window.clearTimeout(timer.current);
    setShaking(true);
    timer.current = window.setTimeout(() => setShaking(false), 560);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [shaking, shake] as const;
}

/** the Terminal as a program of the old computer in Projects */
export function TerminalScreen() {
  const [shaking, shake] = useShake();
  return (
    <div className="os-term" data-shaking={shaking || undefined} tabIndex={-1}>
      <Session onShake={shake} />
    </div>
  );
}

/** and as a small screen that comes down over whatever the visitor was doing */
export default function TerminalView() {
  const { over } = useTerminal();
  return <AnimatePresence>{over && <Small key="small" />}</AnimatePresence>;
}

function Small() {
  const { setOpen } = useTerminal();
  const { t } = useI18n();
  const reduced = useReduced();
  const [shaking, shake] = useShake();
  const root = useRef<HTMLDivElement>(null);
  useKeyboardRoom(root);
  const away = reduced ? { opacity: 0 } : { y: "-104%" };
  return (
    <m.div
      ref={root}
      role="dialog"
      aria-label={t.system.term.dialog}
      className="os-term-small"
      initial={away}
      animate={reduced ? { opacity: 1 } : { y: 0 }}
      exit={away}
      transition={{ duration: reduced ? 0.12 : 0.26, ease: [0.2, 0.9, 0.25, 1] }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }}
    >
      <div className="os-term" data-shaking={shaking || undefined} tabIndex={-1}>
        <Session onShake={shake} />
      </div>
      <div className="os-term-lip">
        <span className="k-label">{t.system.term.title}</span>
        <button type="button" className="k-key" data-tone="dark" onClick={() => setOpen(false)}>
          <Icon name="up" /> {t.system.term.close}
        </button>
      </div>
    </m.div>
  );
}
