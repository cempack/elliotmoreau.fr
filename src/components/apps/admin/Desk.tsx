"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Chevron } from "@/components/Out";
import { rememberLocale, switchLocaleHref, useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { rpc, type Overview } from "./api";
import { BlogPane } from "./blog/BlogPane";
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
  blog: "books",
  stats: "admin-stats",
  projects: "admin-projects",
  texts: "admin-texts",
  places: "globe",
  now: "tape",
  settings: "admin-settings",
  system: "admin-system",
  menu: "admin-menu",
};
const GROUPS: Pane[][] = [
  ["overview", "mail", "blog", "stats"],
  ["projects", "texts", "places", "now"],
  ["settings", "system"],
];
/** the phone's bar: what's looked at most, and the page with the rest */
const TABS: View[] = ["overview", "mail", "blog", "stats", "menu"];

function Art({ of, size }: { of: View; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="adm-art" src={`/desk/${ART[of]}.png`} alt="" width={size} height={size} draggable={false} />;
}

/**
 * The admin, signed in: the sections, and the one that's open.
 * Wide: the sections stand in a line over the river, and stay at the top
 * once it has scrolled away. Narrow: five tabs at the thumb, the last one
 * a page with everything.
 */
export function Desk({ first, onLock }: { first: Overview | null; onLock: () => void }) {
  const { t, lang, other, path } = useI18n();
  const a = t.admin;
  const { pane, id } = useRoute();
  const waiting = useWaiting();
  const pathname = usePathname();
  const reason = useReason();
  const { blip } = useSound();
  const [data, setData] = useState<Overview | null>(first);
  const [error, setError] = useState("");
  const main = useRef<HTMLElement>(null);
  /** the river has scrolled out from under the sections: they need a ground of their own */
  const [stuck, setStuck] = useState(false);
  const mark = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!mark.current) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting));
    io.observe(mark.current);
    return () => io.disconnect();
  }, []);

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
  // (it comes with what it needs, unless that failed)
  const came = useRef(first);
  useEffect(() => {
    if (came.current) came.current = null;
    else refresh();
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
      <Link href={path("/")} className="adm-out">
        {a.desk.site}
      </Link>
      <a href={switchLocaleHref(pathname, other)} className="adm-out" lang={other} onClick={() => rememberLocale(other)}>
        {other === "fr" ? "Français" : "English"}
      </a>
      <button type="button" className="adm-out" onClick={onLock}>
        {a.common.lock}
      </button>
    </>
  );

  return (
    <div className="adm" data-pane={pane} data-item={id ? "" : undefined}>
      <i ref={mark} className="adm-nav-mark" aria-hidden />
      <nav className="adm-nav" data-stuck={stuck || undefined} aria-label={a.nav.label}>
        <ul>
          {GROUPS.flat().map((p) => (
            <li key={p}>
              <button type="button" aria-current={p === pane ? "page" : undefined} onClick={() => open(p)}>
                <Art of={p} size={28} />
                {a.nav[p]}
                {badge(p)}
              </button>
            </li>
          ))}
        </ul>
        <div className="adm-nav-away">{away}</div>
      </nav>

      <section className="adm-sheet" ref={main} tabIndex={-1} aria-label={name}>
        {pane === "menu" ? (
          <Page title={a.desk.all}>
            {GROUPS.map((g) => (
              <ul key={g[0]} className="adm-menu">
                {g.map((p) => (
                  <li key={p}>
                    <button type="button" onClick={() => open(p)}>
                      <Art of={p} size={44} />
                      <span>{a.nav[p]}</span>
                      {badge(p)}
                      <Chevron />
                    </button>
                  </li>
                ))}
              </ul>
            ))}
            <div className="adm-menu-away">{away}</div>
          </Page>
        ) : !data ? (
          <Page title={a.nav[pane]}>
            <Waiting error={error} onRetry={refresh} />
          </Page>
        ) : (
          <>
            {pane === "overview" && <OverviewPane data={data} onSaved={refresh} />}
            {pane === "mail" && <MailPane data={data} id={id} onChanged={refresh} />}
            {pane === "blog" && <BlogPane id={id} canSend={data.mail.health.smtp} />}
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
              <Art of={p} size={33} />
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

