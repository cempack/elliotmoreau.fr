"use client";

import { useEffect, useRef, useState } from "react";
import { draft as onTheDesk } from "@/components/room/stage";
import { loadDraft, saveDraft, type Draft } from "./mail";

const EMPTY: Draft = { subject: "", body: "" };

/** `?subject=…&body=…` on /contact, read once and taken out of the address */
function prefillFromUrl(): Draft | null {
  const u = new URL(window.location.href);
  const subject = (u.searchParams.get("subject") ?? "").slice(0, 200);
  const body = (u.searchParams.get("body") ?? "").slice(0, 2000);
  if (!subject && !body) return null;
  u.searchParams.delete("subject");
  u.searchParams.delete("body");
  window.history.replaceState(window.history.state, "", `${u.pathname}${u.search}${u.hash}`);
  return { subject, body };
}

/**
 * The message being written, kept in this browser between visits (like a
 * draft in Mail). Restored after mount so the server HTML matches, saved
 * half a second after the last keystroke. `saved` turns true once the
 * current text is on disk.
 */
export function useDraft() {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saved, setSaved] = useState(false);
  const ready = useRef(false);
  const skipNext = useRef(false);
  /** written, and not yet on disk */
  const unsaved = useRef<Draft | null>(null);

  useEffect(() => {
    const d = loadDraft();
    const asked = prefillFromUrl();
    queueMicrotask(() => {
      // a link that asks for a subject (Write back) fills an empty draft; a
      // letter already in progress is never replaced
      if (asked && !(d && (d.subject.trim() || d.body.trim()))) {
        setDraft(asked);
      } else if (d) {
        skipNext.current = true;
        setDraft(d);
        setSaved(true);
      }
      ready.current = true;
    });
  }, []);

  useEffect(() => {
    if (!ready.current) return;
    if (skipNext.current) {
      skipNext.current = false;
      return;
    }
    unsaved.current = draft;
    const id = window.setTimeout(() => {
      unsaved.current = null;
      saveDraft(draft);
      setSaved(true);
    }, 500);
    return () => window.clearTimeout(id);
  }, [draft]);
  // leaving within that half second keeps the last words too
  useEffect(() => {
    const keep = () => {
      if (unsaved.current) saveDraft(unsaved.current);
      unsaved.current = null;
    };
    window.addEventListener("pagehide", keep);
    document.addEventListener("visibilitychange", keep);
    return () => {
      window.removeEventListener("pagehide", keep);
      document.removeEventListener("visibilitychange", keep);
      keep();
    };
  }, []);

  // the typewriter in the room types along
  useEffect(() => onTheDesk.set({ subject: draft.subject, body: draft.body }), [draft.subject, draft.body]);

  const update = (patch: Partial<Draft>) => {
    setSaved(false);
    setDraft((d) => ({ ...d, ...patch }));
  };

  /** The message left for the mail app: forget the stored copy (keep it in memory for "Edit"). */
  const sent = () => {
    unsaved.current = null;
    saveDraft(EMPTY);
  };
  /** Back to editing after a send: store it again. */
  const restore = () => {
    saveDraft(draft);
    setSaved(true);
  };
  const clear = () => {
    setSaved(false);
    setDraft(EMPTY);
  };

  return { draft, saved, update, sent, restore, clear };
}
