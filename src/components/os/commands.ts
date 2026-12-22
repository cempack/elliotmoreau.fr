"use client";

import { createElement, useMemo, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Card } from "@/components/ui/CommandPalette";
import { useToast } from "@/components/Toasts";
import { rememberLocale, switchLocaleHref, useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { SITE_MAILTO, SOCIALS } from "@/lib/socials";
import { APPS, type PublicAppId } from "./apps";
import { useSiteData } from "./SiteData";
import { skySound, useSky, type SkyMode } from "./sky";
import { useTerminal } from "./Terminal";
import type { PanelId } from "./menubar/Panel";
import { BLOG_URL, fill, replayArrival, restartOS } from "./menubar/util";
import { shutdownOS } from "./Intro";
import { useFullscreen } from "@/lib/fullscreen";
import { setSystemCursor, useSystemCursor } from "@/lib/cursorPref";
import { openOverview } from "./overview";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { PlaceArt } from "./PlaceArt";
import { loadDraft, saveDraft } from "@/components/apps/contact/mail";
import { suggest } from "@/components/apps/notfound/suggest";
import { PlateThumb } from "@/components/apps/writing/PlateThumb";
import { RepoArt } from "@/components/apps/work/RepoArt";
import { loc } from "@/lib/content";
import { timeAgo } from "@/lib/format";
import { trail } from "./trail";

const SKY_MODES: SkyMode[] = ["auto", "dawn", "day", "dusk", "night"];
const ext = (href: string) => () => window.open(href, "_blank", "noopener,noreferrer");
const openPanel = (id: PanelId) => () => window.dispatchEvent(new CustomEvent<PanelId>("em:menubar", { detail: id }));
const host = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

/** the same pictures as in the Dock */
const PICTURE: Record<PublicAppId | "terminal", string> = { home: "house", work: "crt", writing: "books", atlas: "globe", now: "tape", contact: "letter", terminal: "console" };
const picture = (app: keyof typeof PICTURE) => createElement("img", { src: `/desk/${PICTURE[app]}.png`, width: 32, height: 32, alt: "", className: "ix-object" });

/** a language as a call number: "TS", "SH" */
const SHORT: Record<string, string> = { TypeScript: "TS", JavaScript: "JS", Python: "PY", Shell: "SH", Rust: "RS", Kotlin: "KT", Ruby: "RB", Markdown: "MD" };
const short = (language: string | null | undefined) => (language ? (SHORT[language] ?? language.slice(0, 4).toUpperCase()) : "—");

/* Intl formatters are costly to build: once is enough */
let dayMonth: Intl.DateTimeFormat | null = null;
const date = (iso: string) => (dayMonth ??= new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit" })).format(new Date(iso)).replace("/", ".");

/**
 * Every card in the search drawer: what's new, the things in the room,
 * posts, projects, places, switches and links. A card with `lead` is there
 * before anything is typed, one marked "only" is gone once something is.
 */
export function useSearchCards(): Card[] {
  const router = useRouter();
  const pathname = usePathname();
  const { t, other, path, lang } = useI18n();
  const { muted, toggle, blip } = useSound();
  const { notify } = useToast();
  const { mode, setMode, phase, live } = useSky();
  const { setOpen: setTerminal } = useTerminal();
  const { posts, repos, activity, spotify, places } = useSiteData();
  const stops = useSyncExternalStore(trail.subscribe, trail.get, trail.server);
  const music = useSpotifyStatus(spotify);
  const fs = useFullscreen();
  const systemCursor = useSystemCursor();

  return useMemo(() => {
    const s = t.shell;
    const sp = s.spotlight;
    const c = s.control;
    const visit = (href: string) => () => router.push(href, { transitionTypes: ["app-open"] } as never);

    const postCard = (p: (typeof posts)[number]) => ({
      mark: date(p.published_at),
      hint: p.reading_time ? fill(sp.minRead, { n: p.reading_time }) : p.tags[0]?.name,
      body: p.excerpt,
      art: () => createElement(PlateThumb, { post: p, cols: 96, rows: 72 }),
      go: sp.read,
      perform: visit(path(`/blog/${encodeURIComponent(p.slug)}`)),
    });
    const repoHref = (name: string) => `${path("/work")}?repo=${encodeURIComponent(name)}`;

    const fresh: Card[] = [];
    if (posts[0]) fresh.push({ id: "new-post", group: sp.fresh, label: posts[0].title, lead: "only", ...postCard(posts[0]), note: sp.latestPost });
    if (activity) {
      const r = repos.find((x) => x.name === activity.repo);
      fresh.push({
        id: "new-push",
        group: sp.fresh,
        label: activity.repo,
        lead: "only",
        mark: date(activity.createdAt),
        hint: fill(sp.changed, { ago: timeAgo(activity.createdAt, lang) }),
        note: sp.latestPush,
        body: activity.message,
        art: () => createElement(RepoArt, { name: activity.repo, language: r?.language ?? null }),
        perform: visit(repoHref(activity.repo)),
      });
    }
    const track = music.track;
    if (track)
      fresh.push({
        id: "new-song",
        group: sp.fresh,
        label: track.title,
        lead: "only",
        mark: "♪",
        hint: music.playing ? sp.nowPlaying : sp.lastPlayed,
        body: track.artist,
        art: track.cover ? () => createElement("img", { src: track.cover, alt: "" }) : undefined,
        go: sp.listen,
        perform: track.url ? ext(track.url) : visit(path("/now")),
      });

    // the posts, projects and places opened earlier in this visit
    const here = typeof window === "undefined" ? "" : `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const back: Card[] = stops
      .filter((st) => st.item && st.href !== here)
      .slice(0, 2)
      .map((st) => {
        const place = st.app === "atlas" ? places.find((x) => x.id === st.item) : undefined;
        const post = st.app === "writing" ? posts.find((p) => p.slug === st.item) : undefined;
        return {
          id: `back-${st.app}-${st.item}`,
          group: sp.back,
          label: post?.title ?? (place ? loc(place.name, lang) : st.item),
          lead: "only",
          mark: "↩",
          hint: s.apps[st.app],
          perform: visit(st.href),
        };
      });

    const apps: Card[] = APPS.map((app) => ({
      id: `app-${app.id}`,
      group: sp.apps,
      label: s.apps[app.label],
      keywords: `${app.id} ${app.path} app open ouvrir ${app.id === "contact" ? "write letter message écrire lettre" : ""}`,
      lead: true,
      mark: picture(app.id as PublicAppId),
      hint: sp.appHint[app.id as PublicAppId],
      perform: visit(path(app.path)),
    }));
    apps.push({
      id: "app-terminal",
      group: sp.apps,
      label: s.apps.terminal,
      keywords: "shell console cli bash open ouvrir",
      lead: true,
      mark: picture("terminal"),
      hint: sp.appHint.terminal,
      perform: () => setTerminal(true),
    });

    const ask: Card[] = (["time", "where", "reply"] as const).map((k) => ({ id: `ask-${k}`, group: sp.ask, label: sp.questions[k], lead: "only", mark: "?", types: sp.questions[k], perform: () => {} }));

    const action = (id: string, label: string, keywords: string, perform: () => void, more: Partial<Card> = {}): Card => ({ id, group: sp.actions, label, keywords, mark: "›", go: sp.doIt, perform, ...more });
    const actions: Card[] = [
      action(
        "copy-email",
        sp.copyEmail,
        "mail contact clipboard presse-papiers",
        () => {
          navigator.clipboard?.writeText(SOCIALS.email).catch(() => {});
          blip("copy");
          notify(SOCIALS.email, s.toast.copied);
        },
        { lead: true, body: SOCIALS.email, go: sp.copy, mark: "@" }
      ),
      action(
        "switch-lang",
        sp.switchLang,
        "language langue english français french anglais",
        () => {
          rememberLocale(other);
          blip("toggle");
          router.push(switchLocaleHref(pathname, other));
        },
        { lead: true, mark: other.toUpperCase() }
      ),
      action(
        "toggle-sound",
        muted ? sp.soundOn : sp.soundOff,
        "sound son audio mute muet volume",
        () => {
          toggle();
          if (muted) window.setTimeout(() => blip("on"), 0);
          notify(muted ? s.toast.soundOn : s.toast.soundOff, s.toast.sound);
        },
        { lead: true }
      ),
      ...SKY_MODES.map((md) =>
        action(
          `sky-${md}`,
          fill(sp.sky, { phase: c[md] }),
          `sky ciel theme light lumière ${md} ${c.short[md]}`,
          () => {
            setMode(md);
            blip(skySound(phase, md === "auto" ? (live ?? phase) : md));
            notify(md === "auto" ? s.toast.skySet : fill(s.toast.skyPinned, { phase: c[md] }), s.toast.sky);
          },
          { hint: md === mode ? sp.current : undefined }
        )
      ),
      action("overview", sp.overview, "windows overview expose exposé fenêtres switcher", openOverview, { hint: "Ctrl ↑" }),
      action("about", sp.about, "about emos version system info fastfetch", openPanel("about")),
      action("control-center", sp.controlCenter, "settings réglages lamps lampes", openPanel("control")),
      action("notification-center", sp.notifications, "calendar calendrier clock horloge", openPanel("notifications")),
      ...(fs.supported ? [action("fullscreen", fs.active ? sp.exitFullscreen : sp.fullscreen, "fullscreen maximize agrandir", fs.toggle)] : []),
      action("cursor", systemCursor ? sp.pixelCursor : sp.systemCursor, "pointer mouse arrow souris flèche", () => setSystemCursor(!systemCursor)),
      action("arrival", sp.arrival, "arrival animation space boot again rejouer arrivée espace", replayArrival),
      action("restart", sp.restart, "reboot boot", restartOS),
      action("shutdown", sp.shutdown, "power off turn off halt arrêter extinction", shutdownOS),
    ];

    const writing: Card[] = posts.map((p) => ({
      id: `post-${p.slug}`,
      group: sp.posts,
      label: p.title,
      keywords: `${p.excerpt} ${p.tags.map((x) => x.name).join(" ")} blog post article`,
      ...postCard(p),
    }));

    const projects: Card[] = repos.map((r) => ({
      id: `repo-${r.name}`,
      group: sp.repos,
      label: r.name,
      keywords: `${r.description} ${r.topics.join(" ")} ${r.language ?? ""} repo github project`,
      mark: short(r.language),
      hint: r.stars ? `★ ${r.stars}` : (r.language ?? undefined),
      body: r.description,
      art: () => createElement(RepoArt, { name: r.name, language: r.language }),
      perform: visit(repoHref(r.name)),
    }));

    const atlas: Card[] = places
      .filter((pl) => !pl.home)
      .map((pl) => ({
        id: `place-${pl.id}`,
        group: sp.places,
        label: loc(pl.name, lang),
        keywords: `${pl.id} ${pl.name.en} ${pl.name.fr} ${pl.region.en} ${pl.region.fr} atlas travel voyage`,
        mark: pl.iso,
        hint: pl.status === "been" ? sp.been : sp.want,
        body: pl.note ? loc(pl.note, lang) : pl.tripFrom && pl.tripTo ? fill(sp.trip, { from: pl.tripFrom, to: pl.tripTo }) : loc(pl.region, lang),
        art: () => createElement(PlaceArt, { place: pl }),
        go: sp.go,
        perform: visit(`${path("/atlas")}#${pl.id}`),
      }));

    const links: Card[] = (
      [
        ["ln-github", "GitHub", "@cempack", SOCIALS.github, "code repos"],
        ["ln-linkedin", "LinkedIn", "elliot-moreau", SOCIALS.linkedin, "cv resume career work jobs parcours stage emploi"],
        ["ln-mastodon", "Mastodon", "@cempack", SOCIALS.mastodon, "fediverse"],
        ["ln-youtube", "YouTube", "@cempack", SOCIALS.youtube, "video"],
        ["ln-x", "X", "@cempack_", SOCIALS.x, "twitter"],
        ["ln-spotify", "Spotify", "elliot", SOCIALS.spotifyUser, "music musique playlists"],
        ["ln-blog", sp.blog, host(BLOG_URL), BLOG_URL, "ghost writing articles rss"],
      ] as const
    ).map(([id, label, hint, href, keywords]) => ({ id, group: sp.links, label, hint, keywords, lead: true, mark: "↗", go: sp.visit, perform: ext(href) }));
    links.push({
      id: "ln-email",
      group: sp.links,
      label: sp.email,
      keywords: "mail email contact mailto",
      mark: "↗",
      hint: SOCIALS.email,
      perform: () => {
        window.location.href = `mailto:${SITE_MAILTO}`;
      },
    });

    return [...fresh, ...back, ...apps, ...ask, ...writing, ...projects, ...atlas, ...actions, ...links];
  }, [t, other, path, router, pathname, muted, toggle, blip, notify, mode, setMode, phase, live, setTerminal, posts, repos, activity, music, lang, places, stops, fs.supported, fs.active, fs.toggle, systemCursor]);
}

/**
 * When nothing matches: what a typo probably meant (the 404's own matcher
 * over apps, posts and repos), and a letter to Elliot with the search as
 * its subject.
 */
export function useSearchFallback() {
  const router = useRouter();
  const { t, path } = useI18n();
  const { posts, repos } = useSiteData();
  return useMemo(() => {
    const sp = t.shell.spotlight;
    const visit = (href: string) => () => router.push(href, { transitionTypes: ["app-open"] } as never);
    return (query: string): Card[] => {
      const q = query.trim();
      if (q.length < 2) return [];
      const out: Card[] = [];
      const hit = suggest(q.replace(/\s+/g, "-").toLowerCase(), { posts, repos });
      if (hit) {
        const app = APPS.find((a) => a.id === hit.app)!;
        out.push({
          id: "fb-mean",
          group: sp.didYouMean,
          label: hit.kind === "app" ? t.shell.apps[app.label] : hit.name,
          mark: picture(hit.app),
          perform: visit(path(hit.kind === "app" ? app.path : hit.href)),
        });
      }
      if (q.length >= 3)
        out.push({
          id: "fb-letter",
          group: sp.nothing,
          label: fill(sp.letter, { query: q }),
          mark: picture("contact"),
          body: sp.letterBody,
          go: sp.write,
          perform: () => {
            // the search becomes the subject, unless a draft already has one
            const d = loadDraft();
            if (!d?.subject.trim()) saveDraft({ subject: q, body: d?.body ?? "" });
            try {
              sessionStorage.setItem("em-mail-focus", "body");
            } catch {}
            router.push(path("/contact"), { transitionTypes: ["app-open"] } as never);
          },
        });
      return out;
    };
  }, [t, path, router, posts, repos]);
}
