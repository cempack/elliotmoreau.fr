"use client";

import "./slip.css";
import { useId } from "react";
import { useI18n } from "@/i18n/client";
import { useSignup } from "./signup";
import { SIGNUP_URL } from "./util";

/**
 * A library's reservation slip: leave an address and the next post (or the
 * very first) comes by email. Handed in, it gets the stamp.
 */
export function Slip({ alone }: { /** nothing else is on the card: before the "first" post, or when the shelf is "bare" and nobody can say why */ alone?: "first" | "bare" }) {
  const w = useI18n().t.writing;
  const id = useId();
  const { email, state, type, submit } = useSignup();
  const ok = state === "done" || state === "exists";
  const bad = state === "invalid" || state === "error";
  return (
    <form className="reserve" onSubmit={submit} noValidate data-alone={alone} aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`}>{alone === "first" ? w.slipFirst : alone ? w.slipBare : w.slipNext}</h3>
      {!ok && <p>{alone === "first" ? w.slipFirstBody : alone ? w.slipBareBody : w.memberBody}</p>}
      {!ok && (
        <div className="reserve-row">
          <label htmlFor={`${id}-e`} className="sr-only">
            {w.newsLabel}
          </label>
          <input
            id={`${id}-e`}
            type="email"
            required
            value={email}
            onChange={(e) => type(e.target.value)}
            placeholder={w.newsPlaceholder}
            autoComplete="email"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            aria-invalid={state === "invalid" || undefined}
            aria-describedby={`${id}-s`}
          />
          <button type="submit" className="k-key" data-tone="red" disabled={state === "sending"}>
            {state === "sending" ? w.newsSending : w.slipKey}
          </button>
        </div>
      )}
      {ok && (
        <span className="reserve-stamp" aria-hidden>
          {w.slipStamp}
        </span>
      )}
      <p id={`${id}-s`} className="reserve-said" data-bad={bad || undefined} aria-live="polite">
        {state === "done" ? (alone === "first" ? w.slipFirstDone : w.newsDone) : state === "exists" ? w.newsExists : state === "invalid" ? w.newsInvalid : state === "error" ? w.newsError : ""}
        {state === "error" && (
          <>
            {" "}
            <a href={SIGNUP_URL} target="_blank" rel="noopener" className="k-link">
              {w.newsFallback}
            </a>
          </>
        )}
      </p>
    </form>
  );
}
