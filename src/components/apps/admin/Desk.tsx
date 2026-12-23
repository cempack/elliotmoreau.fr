"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { rememberLocale, switchLocaleHref, useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { rpc, type Overview } from "./api";
import { MailPane } from "./panes/MailPane";
import { NowPane } from "./panes/NowPane";
import { OverviewPane } from "./panes/OverviewPane";
import { ProjectsPane } from "./panes/ProjectsPane";
import { SettingsPane } from "./panes/SettingsPane";
import { SystemPane } from "./panes/SystemPane";
import { TextsPane } from "./panes/TextsPane";
import { TravelsPane } from "./panes/TravelsPane";
import { go, settle, useRoute, useWaiting, type Pane, type View } from "./route";
import { StatsPane } from "./stats/StatsPane";
import { Ask, Page, Waiting, fill } from "./ui";
import { useReason } from "./useSave";

/** each section's object, from the Dock's series (scripts/desk/print.ts and admin.ts) */
const ART: Record<View, string> = {
  overview: "house",
  mail: "letter",
  stats: "admin-stats",
  projects: "crt",
  texts: "admin-texts",
  places: "globe",
  now: "tape",
  settings: "admin-settings",
  system: "admin-system",
  menu: "windows",
};
const GROUPS: Pane[][] = [
  ["overview", "mail", "stats"],
  ["projects", "texts", "places", "now"],
  ["settings", "system"],
];
/** the phone's bar: what's looked at most, and the page with the rest */
const TABS: View[] = ["overview", "mail", "stats", "menu"];

function Art({ of, size }: { of: View; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="adm-art" src={`/desk/${ART[of]}.png`} alt="" width={size} height={size} draggable={false} />;
}

/**
 * The admin, signed in. The computer's green glass runs edge to edge, with
 * the sections on it; the section that's open is a sheet of paper on top.
 * Wide: the sections stand on the left. Narrow: four tabs at the thumb,
 * the last one a page with everything, as icons.
 */
export function Desk({ onLock }: { onLock: () => void }) {
  const { t, lang, other, path } = useI18n();
  const a = t.admin;
  const { pane, id } = useRoute();
  const waiting = useWaiting();
  const pathname = usePathname();
  const reason = useReason();
  const { blip } = useSound();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const main = useRef<HTMLElement>(null);

  const refresh = useCallback(
    () =>
      rpc<Overview>("overview").then((r) => {
        if (!r.ok) return setError(reason(r));
        setError("");
        setData(r);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the words only change with the page's language
    [lang],
  );
  useEffect(() => {
    refresh();
  }, [refresh]);

  // a new section starts at its top, and a screen reader hears its name
  const last = useRef(pane);
  useEffect(() => {
    if (last.current === pane) return;
    last.current = pane;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pane]);

  const unread = data?.mail.unread ?? 0;
  const name = pane === "menu" ? a.desk.all : a.nav[pane];
  useEffect(() => {
    document.title = `${unread ? `(${unread}) ` : ""}${name} · ${t.shell.apps.admin}`;
  }, [name, unread, t]);

  const open = (p: View) => {
    if (p === pane && !id) return window.scrollTo({ top: 0, behavior: "smooth" });
    blip("select");
    go({ pane: p });
  };
  const badge = (p: View) =>
    p === "mail" && unread ? (
      <span className="adm-badge">
        {unread}
        <span className="sr-only"> {a.desk.unread}</span>
      </span>
    ) : null;

  const away = (
    <>
      <Link href={path("/")} className="adm-glass-link">
        {a.desk.site}
      </Link>
      <a href={switchLocaleHref(pathname, other)} className="adm-glass-link" lang={other} onClick={() => rememberLocale(other)}>
        {other === "fr" ? "Français" : "English"}
      </a>
      <button type="button" className="adm-glass-link" onClick={onLock}>
        {a.common.lock}
      </button>
    </>
  );

  return (
    <div className="adm" data-pane={pane} data-item={id ? "" : undefined}>
      <nav className="adm-rail" aria-label={a.nav.label}>
        <p className="adm-mark" aria-hidden>
          emOS
        </p>
        {GROUPS.map((g) => (
          <ul key={g[0]}>
            {g.map((p) => (
              <li key={p}>
                <button type="button" className="adm-nav" aria-current={p === pane ? "page" : undefined} onClick={() => open(p)}>
                  <Art of={p} size={34} />
                  <span>{a.nav[p]}</span>
                  {badge(p)}
                </button>
              </li>
            ))}
          </ul>
        ))}
        <div className="adm-rail-foot">{away}</div>
      </nav>

      <section className="adm-sheet" ref={main} tabIndex={-1} aria-label={name}>
        {pane === "menu" ? (
          <Page title={a.desk.all}>
            <ul className="adm-menu">
              {GROUPS.flat().map((p) => (
                <li key={p}>
                  <button type="button" onClick={() => open(p)}>
                    <Art of={p} size={66} />
                    <span>{a.nav[p]}</span>
                    {badge(p)}
                  </button>
                </li>
              ))}
            </ul>
            <div className="adm-menu-foot">{away}</div>
          </Page>
        ) : !data ? (
          <Page title={a.nav[pane]}>
            <Waiting error={error} onRetry={refresh} />
          </Page>
        ) : (
          <>
            {pane === "overview" && <OverviewPane data={data} onSaved={refresh} />}
            {pane === "mail" && <MailPane data={data} id={id} onChanged={refresh} />}
            {pane === "stats" && <StatsPane />}
            {pane === "projects" && <ProjectsPane data={data} onSaved={refresh} />}
            {pane === "texts" && <TextsPane />}
            {pane === "places" && <TravelsPane data={data} id={id} onSaved={refresh} />}
            {pane === "now" && <NowPane data={data} onSaved={refresh} />}
            {pane === "settings" && <SettingsPane data={data} onSaved={refresh} />}
            {pane === "system" && <SystemPane data={data} onChanged={refresh} />}
          </>
        )}
      </section>

      <nav className="adm-tabs" aria-label={a.nav.label}>
        {TABS.map((p) => (
          <button
            key={p}
            type="button"
            aria-current={(p === "menu" ? !TABS.includes(pane) || pane === "menu" : p === pane) ? "page" : undefined}
            onClick={() => open(p)}
          >
            <span className="adm-tab-art">
              <Art of={p} size={36} />
              {badge(p)}
            </span>
            {p === "menu" ? a.desk.all : a.nav[p]}
          </button>
        ))}
      </nav>

      {waiting && (
        <Ask
          title={a.desk.leaveTitle}
          text={fill(a.desk.leaveText, { section: name })}
          yes={a.desk.leave}
          no={a.desk.stay}
          onYes={() => settle(true)}
          onNo={() => settle(false)}
        />
      )}
    </div>
  );
}

