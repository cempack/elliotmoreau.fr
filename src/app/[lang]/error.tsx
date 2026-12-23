"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { appForPath } from "@/components/os/apps";
import { Fuse } from "@/components/apps/notfound/Fuse";
import { isChunkError, reloadOnce, reportCrash } from "@/lib/oops";

/**
 * An app broke while it ran: it blew a fuse. The room, the bar and the
 * Dock keep running (they live in the layout, above this boundary) and the
 * app can be reopened in place. A
 * piece of the app that failed to load (a new version shipped while the
 * page was open) reloads the page once instead. Reopened and crashed again
 * straight away, the next try reloads the whole page rather than run the
 * same code again. Either way the crash is reported (lib/oops.ts), so it
 * can be found and fixed.
 */
/** when (and where) the last try re-ran an app in place */
let reopened = { at: 0, path: "" };

export default function AppCrashed({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { t, path } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const app = appForPath(pathname);
  const c = t.shell.crash;
  const reopen = () => {
    if (reopened.path === pathname && Date.now() - reopened.at < 15_000) return window.location.reload();
    reopened = { at: Date.now(), path: pathname };
    retry();
  };

  useEffect(() => {
    reportCrash(error, "app");
    if (isChunkError(error)) reloadOnce();
  }, [error]);

  return (
    <div style={{ display: "grid", flex: 1, minHeight: "100svh", padding: "calc(var(--menubar-bottom) + 8px) 0 calc(var(--dock-h) + 16px)" }}>
      <Fuse alert title={c.title.replace("{app}", t.shell.apps[app.label])} body={c.body}>
        <button type="button" onClick={reopen} autoFocus>
          {c.reopen}
        </button>
        <button type="button" onClick={() => router.push(path("/"))}>
          {c.desktop}
        </button>
      </Fuse>
    </div>
  );
}
