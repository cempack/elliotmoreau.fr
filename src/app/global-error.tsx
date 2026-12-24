"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Fuse } from "@/components/apps/notfound/Fuse";
import { isChunkError, reloadOnce, reportCrash } from "@/lib/oops";

const noop = () => () => {};

/**
 * The shell itself broke (the root layout): the room, its styles and its
 * strings are gone, so this page carries its own (Fuse.tsx) and two plain
 * ways back in. Reported like any crash; a failed chunk reloads once on
 * its own.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string }; retry: () => void }) {
  const fr = useSyncExternalStore(noop, () => /^\/fr(\/|$)/.test(location.pathname), () => false);

  useEffect(() => {
    reportCrash(error, "root");
    if (isChunkError(error)) reloadOnce();
  }, [error]);

  return (
    <html lang={fr ? "fr" : "en"}>
      <head>
        <title>{fr ? "Un fusible a sauté · Elliot Moreau" : "A fuse blew · Elliot Moreau"}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body style={{ display: "grid", minHeight: "100svh", margin: 0, padding: "16px 0", boxSizing: "border-box", background: "#0c0a1e", colorScheme: "light" }}>
        <main style={{ display: "grid", minWidth: 0 }}>
          <Fuse
            title={fr ? "Un fusible a sauté" : "A fuse blew"}
            body={fr ? "Toute la pièce est dans le noir. Recharger la page suffit presque toujours." : "The whole room went dark. Reloading the page is almost always enough."}
          >
            <button type="button" onClick={() => window.location.reload()}>
              {fr ? "Réessayer" : "Try again"}
            </button>
            {/* a plain page load on purpose: the router broke with the rest */}
            <a href={fr ? "/fr" : "/"}>{fr ? "Retour à la pièce" : "Back to the room"}</a>
          </Fuse>
        </main>
      </body>
    </html>
  );
}
