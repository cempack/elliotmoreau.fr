"use client";

import "./nextpost.css";
import { useEffect, useId, useRef } from "react";
import { Chevron } from "@/components/Out";
import { WinIcon } from "@/components/os/window/WinIcon";
import { useI18n } from "@/i18n/client";
import { useSignup } from "./signup";
import { SIGNUP_URL } from "./util";

/** an address, and the next post comes by email */
export function NextPost({ onClose }: { /** where it takes the place of something else: puts that back */ onClose?: () => void }) {
  const w = useI18n().t.writing;
  const id = useId();
  const { email, state, type, submit } = useSignup();
  const field = useRef<HTMLInputElement>(null);
  const ok = state === "done" || state === "exists";
  const bad = state === "invalid" || state === "error";
  // (asked for, so it's ready to be written in)
  const asked = !!onClose;
  useEffect(() => {
    if (asked) field.current?.focus({ preventScroll: true });
  }, [asked]);
  return (
    <form className="nextpost" onSubmit={submit} noValidate>
      {!ok && (
        <div>
          <label htmlFor={`${id}-e`} className="sr-only">
            {w.newsLabel}
          </label>
          <input
            ref={field}
            id={`${id}-e`}
            type="email"
            required
            value={email}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && onClose?.()}
            placeholder={w.newsPlaceholder}
            autoComplete="email"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            aria-invalid={state === "invalid" || undefined}
            aria-describedby={`${id}-s`}
          />
          <button type="submit" data-main data-round disabled={state === "sending"} aria-label={state === "sending" ? w.newsSending : w.newsSubscribe}>
            <Chevron />
          </button>
          {onClose && (
            <button type="button" data-round onClick={onClose} aria-label={w.cancel}>
              <WinIcon kind="close" />
            </button>
          )}
        </div>
      )}
      <p id={`${id}-s`} aria-live="polite" data-bad={bad || undefined}>
        {state === "done" ? w.newsDone : state === "exists" ? w.newsExists : state === "invalid" ? w.newsInvalid : state === "error" ? w.newsError : w.memberBody}
        {state === "error" && (
          <>
            {" "}
            <a href={SIGNUP_URL} target="_blank" rel="noopener">
              {w.newsFallback}
            </a>
          </>
        )}
      </p>
    </form>
  );
}
