"use client";

import { useEffect, useSyncExternalStore } from "react";
import { isChunkError, reloadOnce, reportCrash } from "@/lib/oops";

const noop = () => () => {};

/**
 * The shell itself broke (the root layout): nothing of emOS is left to
 * draw with, global styles included, so this is a plain page in its
 * colours with a way back in. Reported like any crash; a failed chunk
 * reloads once on its own.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string }; retry: () => void }) {
  const fr = useSyncExternalStore(noop, () => /^\/fr(\/|$)/.test(location.pathname), () => false);

  useEffect(() => {
    reportCrash(error, "root");
    if (isChunkError(error)) reloadOnce();
  }, [error]);

  return (
    <html lang={fr ? "fr" : "en"}>
      <body
        style={{
          margin: 0,
          minHeight: "100svh",
          display: "grid",
          placeItems: "center",
          background: "#191a22",
          color: "#f6f1e9",
          font: "15px/1.5 ui-sans-serif, system-ui, -apple-system, sans-serif",
        }}
      >
        <main style={{ maxWidth: 340, padding: 32, background: "#1c1c23", border: "1px solid #ffffff26", borderRadius: 10, textAlign: "center" }}>
          <p style={{ margin: 0, color: "#ffc08d", font: "600 15px/1.4 ui-monospace, SFMono-Regular, monospace" }}>
            emOS
          </p>
          <h1 style={{ margin: "14px 0 8px", font: "600 19px/1.3 ui-sans-serif, system-ui, -apple-system, sans-serif", letterSpacing: "-0.012em" }}>
            {fr ? "emOS s’est arrêté" : "emOS stopped"}
          </h1>
          <p style={{ margin: "0 0 22px", color: "#b8b7c1" }}>{fr ? "Rechargez la page pour rouvrir le bureau." : "Reload the page to reopen the desktop."}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              height: 40,
              padding: "0 22px",
              border: 0,
              borderRadius: 6,
              background: "#ffc08d",
              color: "#191a22",
              font: "600 14px/1 ui-sans-serif, system-ui, -apple-system, sans-serif",
              cursor: "pointer",
            }}
          >
            {fr ? "Recharger" : "Reload"}
          </button>
        </main>
      </body>
    </html>
  );
}
