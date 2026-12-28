"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { useToast } from "@/components/Toasts";
import { useSound } from "@/lib/sound";
import { announceContentChange } from "@/lib/contentSync";
import { rpc, type Fail } from "./api";
import { useUnsaved } from "./route";
import { saidIn } from "./said";
import { fill } from "./ui";

/** a failed call in words */
export function useReason() {
  const { t, lang } = useI18n();
  const c = t.admin.common;
  return (r: Fail) =>
    r.error === "offline" || r.error === "unavailable" ? c.offline : r.error === "expired" ? c.expired : (r.message ? saidIn(lang, r.message) : c.wentWrong);
}

/**
 * One section's save: calls the op, says so on success, hands back the
 * server's message (and the field it names) on failure. It counts as
 * saving until the fresh content is in.
 */
export function useSave(onSaved: () => void | Promise<unknown>) {
  const { t } = useI18n();
  const c = t.admin.common;
  const reason = useReason();
  const { notify } = useToast();
  const { blip } = useSound();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);

  const run = async (op: string, args: Record<string, unknown>) => {
    setSaving(true);
    setError(null);
    const res = await rpc(op, args);
    if (res.ok) {
      blip("success");
      notify(c.saved, t.shell.apps.admin);
      // every open page shows it now, not on the next visit
      announceContentChange();
      await onSaved();
      setSaving(false);
      return true;
    }
    setSaving(false);
    blip("error");
    setError({ message: fill(c.failed, { message: reason(res) }), field: res.field });
    return false;
  };

  /** the message for one field, when the server named it (prefix match: "away" covers "away.city") */
  const fieldError = (field: string) =>
    error?.field && (error.field === field || error.field.startsWith(`${field}.`) || error.field.startsWith(`${field}[`))
      ? error.message.replace(/^[^:]*:\s*/, "")
      : undefined;

  return { saving, error: error?.message, run, fieldError, clear: () => setError(null) };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What's being edited, over what's saved. Fresh content replaces the draft
 * after a save, or while nothing is unsaved; otherwise the draft stays.
 */
export function useDraft<T>(saved: T, equal: (a: T, b: T) => boolean = same) {
  const [from, setFrom] = useState(saved);
  const [draft, setDraft] = useState(saved);
  const [taken, setTaken] = useState(false);
  if (from !== saved) {
    setFrom(saved);
    if (taken || equal(draft, from)) setDraft(saved);
    if (taken) setTaken(false);
  }
  const dirty = !equal(draft, saved);
  useUnsaved(dirty);
  return {
    draft,
    setDraft,
    dirty,
    revert: () => setDraft(saved),
    /** save it: the content that comes back takes the draft's place, unless the save failed */
    commit: async (run: () => Promise<boolean>) => {
      setTaken(true);
      const ok = await run();
      if (!ok) setTaken(false);
      return ok;
    },
  };
}
