"use client";

import { createElement, useMemo, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Card } from "@/components/ui/CommandPalette";
import { useToast } from "@/components/Toasts";
import { rememberLocale, switchLocaleHref, useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { SOCIALS } from "@/lib/socials";
import { APPS, type PublicAppId } from "./apps";
import { useSiteData } from "./SiteData";
import { skySound, useSky, type SkyMode } from "./sky";
import { useTerminal } from "./Terminal";
import { BLOG_URL, fill, replayArrival, restartOS } from "./menubar/util";
import { shutdownOS } from "./Intro";
import { useFullscreen } from "@/lib/fullscreen";
import { setSystemCursor, useSystemCursor } from "@/lib/cursorPref";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { PlaceArt } from "./PlaceArt";
import { loadDraft, saveDraft } from "@/components/apps/contact/mail";
import { suggest } from "@/components/apps/notfound/suggest";
import { Picture } from "@/components/ui/Picture";
import { Book } from "@/components/apps/writing/Book";
import { plainOf, titleOf } from "@/components/apps/work/kind";
import { loc } from "@/lib/content";
import { timeAgo } from "@/lib/format";
import { trail } from "./trail";

const SKY_MODES: SkyMode[] = ["auto", "dawn", "day", "dusk", "night"];
const ext = (href: string) => () => window.open(href, "_blank", "noopener,noreferrer");
const host = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

/** the same pictures as in the Dock */
const PICTURE: Record<PublicAppId | "terminal", string> = { home: "house", work: "crt", writing: "books", atlas: "globe", now: "tape", contact: "letter", terminal: "console" };
const picture = (app: keyof typeof PICTURE) => createElement("img", { src: `/desk/${PICTURE[app]}.png`, alt: "" });

/**
 * Everything Search can find: what's new, the things in the room, posts,
 * projects, places, switches and links. A card with `lead` is there before
 * anything is typed, one marked "only" is gone once something is.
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
    // (as the Dock calls them)
    const names = t.dock.names;
    const visit = (href: string) => () => router.push(href, { transitionTypes: ["app-open"] } as never);

    const postCard = (p: (typeof posts)[number]) => ({
      hint: p.reading_time ? fill(sp.minRead, { n: p.reading_time }) : p.tags[0]?.name,
      art: () => createElement(Book, { post: p }),
      shape: "book" as const,
      perform: visit(path(`/blog/${encodeURIComponent(p.slug)}`)),
    });
    /** a project's own picture, or its name as a poster */
    const face = (r: (typeof repos)[number]): Partial<Card> => ({
      poster: titleOf(r),
      ...(r.preview && { art: () => createElement(Picture, { src: r.preview, name: titleOf(r) }) }),
    });
    const repoHref = (name: string) => `${path("/work")}?repo=${encodeURIComponent(name)}`;

    const fresh: Card[] = [];
    if (posts[0]) fresh.push({ id: "new-post", group: sp.fresh, label: posts[0].title, lead: "only", ...postCard(posts[0]), hint: sp.fresh });
    if (activity) {
      const r = repos.find((x) => x.name === activity.repo);
      fresh.push({
        id: "new-push",
        group: sp.fresh,
        label: r ? titleOf(r) : activity.repo,
        lead: "only",
        hint: fill(sp.changed, { ago: timeAgo(activity.createdAt, lang) }),
        ...(r && face(r)),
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
        hint: music.playing ? sp.nowPlaying : sp.lastPlayed,
        art: track.cover ? () => createElement("img", { src: track.cover, alt: "" }) : undefined,
        shape: "disc",
        perform: visit(path("/now")),
      });

    // the posts, projects and places opened earlier in this visit
    const here = typeof window === "undefined" ? "" : `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const back: Card[] = stops
      .filter((st) => st.item && st.href !== here)
      .slice(0, 2)
      .map((st) => {
        const place = st.app === "atlas" ? places.find((x) => x.id === st.item) : undefined;
        const post = st.app === "writing" ? posts.find((p) => p.slug === st.item) : undefined;
        const project = st.app === "work" ? repos.find((x) => x.name === st.item) : undefined;
        return {
          id: `back-${st.app}-${st.item}`,
          group: sp.back,
          label: post?.title ?? (place ? loc(place.name, lang) : (project ? titleOf(project) : st.item)),
          lead: "only",
          hint: names[st.app as PublicAppId],
          ...(post ? { art: () => createElement(Book, { post }), shape: "book" as const } : place && { art: () => createElement(PlaceArt, { place }), shape: "square" as const }),
          perform: visit(st.href),
        };
      });

    const apps: Card[] = APPS.map((app) => ({
      id: `app-${app.id}`,
      group: sp.apps,
      label: names[app.id as PublicAppId],
      keywords: `${app.id} ${app.path} app open ouvrir ${app.id === "contact" ? "write letter message écrire lettre" : ""}`,
      lead: true,
      art: () => picture(app.id as PublicAppId),
      shape: "thing",
      perform: visit(path(app.path)),
    }));
    apps.push({
      id: "app-terminal",
      group: sp.apps,
      label: names.terminal,
      keywords: "shell console cli bash open ouvrir",
      lead: true,
      art: () => picture("terminal"),
      shape: "thing",
      perform: () => setTerminal(true),
    });

    const ask: Card[] = (["time", "where", "reply"] as const).map((k) => ({ id: `ask-${k}`, group: sp.ask, label: sp.questions[k], lead: "only", types: sp.questions[k], perform: () => {} }));

    const action = (id: string, label: string, keywords: string, perform: () => void, more: Partial<Card> = {}): Card => ({ id, group: sp.actions, label, keywords, perform, ...more });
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
        { poster: SOCIALS.email }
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
        { poster: other.toUpperCase() }
      ),
      action(
        "toggle-sound",
        muted ? sp.soundOn : sp.soundOff,
        "sound son audio mute muet volume",
        () => {
          toggle();
          if (muted) window.setTimeout(() => blip("on"), 0);
          notify(muted ? s.toast.soundOn : s.toast.soundOff, s.toast.sound);
        }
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
          { hint: md === mode ? sp.current : undefined, art: md === "auto" ? undefined : () => createElement("img", { src: `/studio/${md}.png`, alt: "" }) }
        )
      ),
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
      label: titleOf(r),
      keywords: `${r.name} ${plainOf(r, lang)} ${r.description} ${r.topics.join(" ")} ${r.language ?? ""} repo github project`,
      ...face(r),
      perform: visit(repoHref(r.name)),
    }));

    const atlas: Card[] = places
      .filter((pl) => !pl.home)
      .map((pl) => ({
        id: `place-${pl.id}`,
        group: sp.places,
        label: loc(pl.name, lang),
        keywords: `${pl.id} ${pl.name.en} ${pl.name.fr} ${pl.region.en} ${pl.region.fr} atlas travel voyage`,
        hint: pl.status === "been" ? sp.been : sp.want,
        art: () => createElement(PlaceArt, { place: pl }),
        shape: "square",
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
    ).map(([id, label, hint, href, keywords]) => ({ id, group: sp.links, label, hint, keywords, perform: ext(href) }));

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
          label: hit.kind === "app" ? t.dock.names[hit.app] : hit.name,
          ...(hit.kind === "app" && { art: () => picture(hit.app), shape: "thing" as const }),
          perform: visit(path(hit.kind === "app" ? app.path : hit.href)),
        });
      }
      if (q.length >= 3)
        out.push({
          id: "fb-letter",
          group: sp.nothing,
          label: fill(sp.letter, { query: q }),
          art: () => picture("contact"),
          shape: "thing",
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
