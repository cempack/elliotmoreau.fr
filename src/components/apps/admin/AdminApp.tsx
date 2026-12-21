"use client";

import "./admin.css";
import "./desk.css";
import { Picker } from "@/components/Picker";
import { AdminGlyph } from "./AdminGlyph";
import { SystemPane } from "./panes/SystemPane";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppWindow, WinNav, WinNavItem } from "@/components/os/AppWindow";
import { AppIcon } from "@/components/os/icons";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { auth, rpc, type AuthState, type Overview } from "./api";
import { Codes, Lock } from "./Lock";
import { Btn } from "./ui";
import { OverviewPane } from "./panes/OverviewPane";
import { TravelsPane } from "./panes/TravelsPane";
import { NowPane } from "./panes/NowPane";
import { MailPane } from "./panes/MailPane";
import { ProjectsPane } from "./panes/ProjectsPane";
import { SettingsPane } from "./panes/SettingsPane";
import { TextsPane } from "./panes/TextsPane";
import { StatsPane } from "./stats/StatsPane";

const PANES = [
  "overview",
  "stats",
  "mail",
  "projects",
  "texts",
  "places",
  "now",
  "settings",
  "system",
] as const;
export type Pane = (typeof PANES)[number];
/** links from before the redesign still land somewhere sensible */
const OLD: Record<string, Pane> = { status: "overview", travels: "places", live: "settings" };

const paneFromHash = (): Pane => {
  const h = typeof window === "undefined" ? "" : window.location.hash.slice(1);
  return (PANES as readonly string[]).includes(h) ? (h as Pane) : (OLD[h] ?? "overview");
};

/**
 * Elliot's admin panel. Locked until a passkey opens it; then nine
 * sections: Overview (what visitors are told, where you are, the mail
 * waiting, today's visitors), Stats (the visitors' dashboard), Mail,
 * Projects, Texts (every sentence on the site), Places, Now, Settings and System.
 * Opened from the Terminal (`sudo -i`); hidden everywhere else.
 */
export function AdminApp() {
  const { t } = useI18n();
  const a = t.admin;
  const { blip } = useSound();
  const [state, setState] = useState<AuthState | null>(null);
  const [failed, setFailed] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);

  const load = useCallback(() => {
    auth<AuthState>("state").then((r) => {
      if (r.ok) setState({ signedIn: r.signedIn, setup: r.setup, setupReady: r.setupReady });
      else setFailed(true);
    });
  }, []);

  useEffect(load, [load]);

  // any call that finds the session gone locks the window again
  useEffect(() => {
    const onExpired = () => setState((s) => (s ? { ...s, signedIn: false } : s));
    window.addEventListener("emos-admin-expired", onExpired);
    return () => window.removeEventListener("emos-admin-expired", onExpired);
  }, []);

  const lock = async () => {
    setUnread(0);
    await auth("logout");
    blip("close");
    setState((s) => (s ? { ...s, signedIn: false, setup: false } : s));
  };

  const signedIn = Boolean(state?.signedIn) && !codes;

  return (
    <AppWindow
      app="admin"
      className="app-admin"
      subtitle={<span className="app-admin-sub">{a.sub}</span>}
      toolbar={
        signedIn ? (
          <Btn kind="ghost" onClick={lock} className="app-admin-btn app-admin-locktool">
            <AdminGlyph pane="system" /> {a.common.lock}
          </Btn>
        ) : undefined
      }
      sidebar={signedIn ? <AdminNav /> : undefined}
    >
      {codes ? (
        <Codes
          codes={codes}
          onDone={() => {
            setCodes(null);
            load();
          }}
        />
      ) : !state ? (
        <div className="app-admin-lock">
          <div className="app-admin-lock-card">
            <div className="app-admin-lock-key" aria-hidden data-busy={!failed || undefined}>
              <AppIcon app="admin" size={88} />
            </div>
            <h2 className="app-admin-lock-title">{a.lock.locked}</h2>
            <p className="app-admin-lock-lede" role="status">
              {failed ? a.lock.errors.unavailable : a.common.loading}
            </p>
            {failed && (
              <Btn
                kind="primary"
                onClick={() => {
                  setFailed(false);
                  load();
                }}
              >
                {a.lock.retry}
              </Btn>
            )}
          </div>
        </div>
      ) : state.signedIn ? (
        <Panel />
      ) : (
        <Lock key={state.setup ? "setup" : "lock"} state={state} onUnlocked={load} onCodes={setCodes} />
      )}
    </AppWindow>
  );
}

/* ───────────────────────────── signed in ───────────────────────────── */

// the selected section lives in the URL hash so a reload keeps it
const listeners = new Set<() => void>();
function subscribePane(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("hashchange", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("hashchange", cb);
  };
}
function setPane(p: Pane) {
  history.replaceState(null, "", `#${p}`);
  listeners.forEach((l) => l());
}
const usePane = () => useSyncExternalStore(subscribePane, paneFromHash, () => "overview" as Pane);

// the Mail count in the sidebar (the sidebar renders outside the panel)
let unreadCount = 0;
const unreadListeners = new Set<() => void>();
function setUnread(n: number) {
  unreadCount = n;
  unreadListeners.forEach((l) => l());
}
function subscribeUnread(cb: () => void) {
  unreadListeners.add(cb);
  return () => {
    unreadListeners.delete(cb);
  };
}
const useUnread = () =>
  useSyncExternalStore(
    subscribeUnread,
    () => unreadCount,
    () => 0,
  );

function AdminNav() {
  const { t } = useI18n();
  const n = t.admin.nav;
  const pane = usePane();
  const unread = useUnread();
  const { blip } = useSound();
  const select = (p: Pane) => {
    if (pane === p) return;
    blip("select");
    setPane(p);
  };
  return (
    <>
      <div className="admin-compact">
        <AdminGlyph pane={pane} />
        <Picker
          label={n.label}
          value={pane}
          onChange={select}
          options={PANES.map((value) => ({
            value,
            label: n[value],
            detail: value === "mail" && unread ? String(unread) : undefined,
          }))}
        />
      </div>
      <WinNav label={n.label} className="admin-rail">
        {PANES.map((p) => (
          <WinNavItem
            key={p}
            icon={<AdminGlyph pane={p} />}
            active={pane === p}
            count={p === "mail" && unread ? unread : undefined}
            onClick={() => select(p)}
          >
            {n[p]}
          </WinNavItem>
        ))}
      </WinNav>
    </>
  );
}

function Panel() {
  const { t } = useI18n();
  const pane = usePane();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.closest(".os-win-main")?.scrollTo(0, 0);
  }, [pane]);
  const [data, setData] = useState<Overview | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");

  const refresh = useCallback(() => {
    rpc<Overview>("overview").then((r) => {
      if (!r.ok) return setError(r.error === "offline" ? t.admin.common.offline : r.error);
      setError("");
      const o: Overview = r;
      setData(o);
      setUnread(o.mail.unread);
      setVersion((v) => v + 1);
    });
  }, [t]);

  useEffect(refresh, [refresh]);

  if (!data)
    return (
      <div className="app-admin-lock">
        <div className="app-admin-lock-card">
          <p className="app-admin-lock-lede" role="status">
            {error || t.admin.common.loading}
          </p>
          {error && <Btn onClick={refresh}>{t.admin.lock.retry}</Btn>}
        </div>
      </div>
    );

  // each pane keeps its own draft; a fresh overview (after a save) remounts it
  const k = `${pane}-${version}`;
  return (
    <div className="app-admin-panel" ref={root} data-pane={pane}>
      {error && (
        <p className="app-admin-error" role="alert">
          {error} <Btn onClick={refresh}>{t.admin.lock.retry}</Btn>
        </p>
      )}
      {pane === "system" && <SystemPane data={data} onChanged={refresh} />}
      {pane === "overview" && (
        <OverviewPane
          key={k}
          data={data}
          onSaved={refresh}
          onMail={() => setPane("mail")}
          onStats={() => setPane("stats")}
        />
      )}
      {pane === "stats" && <StatsPane />}
      {pane === "mail" && <MailPane data={data} onChanged={refresh} />}
      {pane === "projects" && <ProjectsPane key={k} data={data} onSaved={refresh} />}
      {pane === "texts" && <TextsPane />}
      {pane === "places" && <TravelsPane key={`places-${version}`} data={data} onSaved={refresh} />}
      {pane === "now" && <NowPane key={k} data={data} onSaved={refresh} />}
      {pane === "settings" && <SettingsPane key={k} data={data} onSaved={refresh} />}
    </div>
  );
}
