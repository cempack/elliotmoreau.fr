"use client";

import { useId } from "react";
import { useI18n } from "@/i18n/client";
import { PressButton } from "@/components/ui/Pressable";
import { useSignup } from "./signup";
import { SIGNUP_URL } from "./util";

/** The classic desktop's newsletter form; in the room it's a slip of paper (Slip.tsx). */
export function SubscribeForm({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const w = t.writing;
  const id = useId();
  const { email, state, type, submit } = useSignup();

  const status = state === "done" ? w.newsDone : state === "exists" ? w.newsExists : state === "invalid" ? w.newsInvalid : state === "error" ? w.newsError : "";
  const ok = state === "done" || state === "exists";
  const bad = state === "invalid" || state === "error";

  return (
    <form onSubmit={submit} className={`app-writing-news-form ${className}`} noValidate data-state={state}>
      {!ok && (
        <div className="app-writing-news-row">
          <label htmlFor={`${id}-email`} className="sr-only">
            {w.newsLabel}
          </label>
          <input
            id={`${id}-email`}
            type="email"
            required
            value={email}
            onChange={(e) => type(e.target.value)}
            placeholder={w.newsPlaceholder}
            autoComplete="email"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={state === "invalid" || undefined}
            aria-describedby={`${id}-status`}
            className="app-writing-news-input"
          />
          <PressButton type="submit" disabled={state === "sending"} className="app-writing-news-btn">
            {state === "sending" ? w.newsSending : w.newsSubscribe}
          </PressButton>
        </div>
      )}
      <p id={`${id}-status`} className="app-writing-news-status" data-tone={ok ? "ok" : bad ? "bad" : undefined} aria-live="polite">
        {status}
        {state === "error" && (
          <>
            {" "}
            <a href={SIGNUP_URL} target="_blank" rel="noopener" className="app-writing-news-fallback">
              {w.newsFallback}
            </a>
          </>
        )}
      </p>
    </form>
  );
}
