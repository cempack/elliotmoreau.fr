"use client";
import { Picker } from "@/components/Picker";
import { Bookmark, Chevron } from "@/components/Out";

import "./writing.css";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GhostPost } from "@/lib/ghost";
import { AppWindow } from "@/components/os/AppWindow";
import { useSiteData } from "@/components/os/SiteData";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { EmptyResults } from "../EmptyResults";
import { EmptyState } from "./EmptyState";
import { Cover, design } from "./Cover";
import { Letters } from "./Letters";
import { Room } from "./Room";
import { SubscribeForm } from "./SubscribeForm";
import { BLOG_URL, dateLong, fmt, primaryTag } from "./util";
import { useContextMenu, useCopy } from "@/components/os/context/ContextMenu";

import { useBookmarks } from "./bookmarks";
import { Volume } from "./Volumes";
import { Library } from "./Library";
import { useClassic } from "../home/deskMode";

/** In the room it's the bookcase itself; the classic desktop keeps its window. */
export function WritingApp({ catalog }: { catalog: GhostPost[] | null }) {
  return useClassic() ? <WritingWindow catalog={catalog} /> : <Library catalog={catalog} />;
}

function WritingWindow({ catalog }: { catalog: GhostPost[] | null }) {
  const { saved, toggle } = useBookmarks();
  const [mode, view] = useState(0);
  const [topic, setTopic] = useState("");
  const [slug, choose] = useState("");
  const swipe = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    try {
      const last = sessionStorage.getItem("emos.volume");
      if (last) queueMicrotask(() => choose(last));
    } catch {}
  }, []);

  const data = useSiteData();
  const { t, path, lang } = useI18n();
  const { blip } = useSound();
  const w = t.writing;
  const router = useRouter();
  const [query, setQuery] = useState("");
  const posts = catalog?.length ? catalog : data.posts;
  const emptySaved = mode === 2 && !posts.some((p) => saved.includes(p.slug));
  const available = posts.filter(
    (p) => (mode !== 2 || saved.includes(p.slug)) && (!topic || p.tags.some((t) => t.name === topic)),
  );
  const filtered = query.trim()
    ? available.filter((p) =>
        [p.title, p.excerpt, p.plaintext, ...p.tags.map((t) => t.name)]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
    : available;

  const lead =
    filtered.find((p) => p.slug === slug) ??
    filtered.find((p) => p.slug === data.live.pinnedPost) ??
    filtered[0] ??
    posts[0];
  const href = (p: GhostPost) => path(`/blog/${encodeURIComponent(p.slug)}`);
  const copy = useCopy();
  const rootRef = useRef<HTMLDivElement>(null);

  // right-click a post: read it (here or in a new tab), its link, or the blog's own page
  useContextMenu(rootRef, ({ link }) => {
    const slug = link?.pathname.match(/\/blog\/([^/]+)\/?$/)?.[1];
    const post = slug ? posts.find((p) => p.slug === decodeURIComponent(slug)) : undefined;
    if (!link || !post) return null;
    const c = t.shell.context;
    return {
      coversLink: true,
      items: [
        { label: w.read, onSelect: () => link.click() },
        { label: c.newTab, onSelect: () => window.open(link.href, "_blank", "noopener,noreferrer") },
        { label: c.copyLink, onSelect: () => copy(link.href, c.linkCopied) },
        ...(post.url
          ? [{ label: c.blogPost, onSelect: () => window.open(post.url, "_blank", "noopener") }]
          : []),
      ],
    };
  });

  // ?p=slug (older links): straight to the post
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("p");
    const hit = slug ? posts.find((p) => p.slug === slug) : undefined;
    if (hit) router.replace(path(`/blog/${encodeURIComponent(hit.slug)}`));
    // once, on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toolbar = (
    <a href={BLOG_URL} target="_blank" rel="noopener" className="journal-site" aria-label={w.openBlog}>
      blog.elliotmoreau.fr
    </a>
  );

  if (!lead) {
    const offline = data.sources.posts === "none";
    return (
      <AppWindow app="writing" toolbar={toolbar}>
        {offline ? (
          <div className="app-writing app-writing--empty">
            <EmptyState
              seed="offline-blog"
              tone="offline"
              title={w.offlineTitle}
              body={w.offlineBody}
              action={{ label: w.visitBlog, href: BLOG_URL }}
            />
          </div>
        ) : (
          <div className="book-room" data-empty>
            <Room />
            <div className="shelf-head">
              <h2 className="scene-title">{lang === "fr" ? "Bibliothèque" : "Library"}</h2>
            </div>
            <div className="bookcase">
              <div className="book blank-book" data-active="true">
                <span className="backbone" aria-hidden />
                <span className="cover">
                  <strong>{w.firstBook}</strong>
                  <em>Elliot Moreau</em>
                </span>
              </div>
            </div>
            <div className="shelfdesk shelf-note">
              <p>{w.noneBody}</p>
              <SubscribeForm />
            </div>
          </div>
        )}
      </AppWindow>
    );
  }

  const when = (p: GhostPost) =>
    `${dateLong(w, p.published_at)} · ${fmt(w.minRead, { n: Math.max(1, p.reading_time || 1) })}`;
  const fr = lang === "fr";
  const search = fr ? "Rechercher un article" : "Search articles";

  const i = filtered.indexOf(lead);
  const near = (step: number) => filtered[(i + step + filtered.length) % filtered.length];
  const turn = (p: GhostPost) => {
    choose(p.slug);
    blip("page");
    try {
      sessionStorage.setItem("emos.volume", p.slug);
    } catch {}
  };
  const labels = fr ? ["Livres", "Index", "Favoris", "Lettre"] : ["Shelf", "Index", "Saved", "Subscribe"];
  const volumes =
    filtered.length >= 3 ? [near(-1), lead, near(1)] : [lead, ...filtered.filter((p) => p !== lead)];
  return (
    <AppWindow
      app="writing"
      toolbar={
        <div className="studio-tabs">
          {labels.map((label, n) => (
            <button
              key={n}
              onClick={() => {
                if (mode !== n) blip("select");
                view(n);
                setTopic("");
                setQuery("");
              }}
              aria-pressed={mode === n}
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      <div
        ref={rootRef}
        className={mode === 0 ? "book-room" : mode === 3 ? "letter-desk" : "journal"}
        onKeyDown={(e) => {
          if (
            !e.altKey &&
            !e.metaKey &&
            !e.ctrlKey &&
            mode === 0 &&
            filtered.length &&
            !(e.target as Element).closest("input,select") &&
            ["ArrowRight", "ArrowLeft"].includes(e.key)
          ) {
            e.preventDefault();
            turn(near(e.key === "ArrowLeft" ? -1 : 1));
            if ((e.target as Element).closest(".book")) {
              requestAnimationFrame(() =>
                rootRef.current
                  ?.querySelector<HTMLElement>('.book[data-active="true"]')
                  ?.focus({ preventScroll: true }),
              );
            }
          }
        }}
      >
        {mode === 3 ? (
          <div className="letter-panel">
            <Letters />
            {toolbar}
          </div>
        ) : (
          <>
            {mode === 0 && <Room />}
            <div className="shelf-head">
              <h2 className={mode === 0 ? "scene-title" : undefined}>{mode === 0 ? (fr ? "Bibliothèque" : "Library") : labels[mode]}</h2>
              <Picker
                label={fr ? "Sujet" : "Topic"}
                value={topic}
                onChange={setTopic}
                options={[
                  { value: "", label: fr ? "Tous les sujets" : "All topics" },
                  ...Array.from(new Set(posts.flatMap((p) => p.tags.map((t) => t.name)))).map((t) => ({
                    value: t,
                    label: t,
                  })),
                ]}
              />
              <input
                className="studio-field"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={search}
                placeholder={search + "…"}
              />
            </div>
            {!filtered.length ? (
              <EmptyResults
                kind="articles"
                saved={emptySaved}
                reset={() => {
                  if (emptySaved) view(0);
                  setQuery("");
                  setTopic("");
                }}
              />
            ) : mode === 0 ? (
              <>
                <div
                  className="bookcase"
                  onTouchStart={(e) => {
                    const touch = e.touches[0];
                    swipe.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
                  }}
                  onTouchCancel={() => {
                    swipe.current = null;
                  }}
                  onTouchEnd={(e) => {
                    const start = swipe.current;
                    swipe.current = null;
                    if (!start || filtered.length < 2) return;
                    const touch = e.changedTouches[0];
                    const dx = touch.clientX - start.x;
                    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(touch.clientY - start.y) * 1.5)
                      turn(near(dx < 0 ? 1 : -1));
                  }}
                >
                  {volumes.map((p) => (
                    <Link
                      className="book"
                      key={p.slug}
                      href={href(p)}
                      data-active={p === lead}
                      aria-current={p === lead ? "true" : undefined}
                      data-design={design(p)}
                      onClick={(e) => {
                        if (p !== lead && !e.metaKey && !e.ctrlKey) e.preventDefault();
                        turn(p);
                      }}
                    >
                      <Volume post={p} />
                      {saved.includes(p.slug) && <span className="book-ribbon" aria-hidden />}
                    </Link>
                  ))}
                </div>
                <span className="sr-only" aria-live="polite">
                  {lead.title}
                </span>
                <div className="shelfdesk">
                  <div hidden={filtered.length === 1}>
                    <button
                      aria-label={fr ? "Précédent" : "Previous"}
                      onClick={() => turn(near(-1))}
                      disabled={filtered.length === 1}
                    >
                      <Chevron back />
                    </button>
                    <small>
                      {i + 1} / {filtered.length}
                    </small>
                    <button
                      aria-label={fr ? "Suivant" : "Next"}
                      onClick={() => turn(near(1))}
                      disabled={filtered.length === 1}
                    >
                      <Chevron />
                    </button>
                  </div>
                  <Link
                    aria-label={fmt(w.readLabel, { title: lead.title })}
                    className="take-book"
                    onClick={() => turn(lead)}
                    href={href(lead)}
                  >
                    {w.read}
                  </Link>
                  <button aria-pressed={saved.includes(lead.slug)} onClick={() => toggle(lead.slug)}>
                    <Bookmark saved={saved.includes(lead.slug)} />{" "}
                    {saved.includes(lead.slug) ? (fr ? "Enregistré" : "Saved") : fr ? "Favori" : "Save"}
                  </button>
                </div>
              </>
            ) : (
              filtered.map((p) => (
                <Link key={p.slug} className="journal-row" href={href(p)} onClick={() => turn(p)}>
                  <Cover post={p} />
                  <div>
                    <h3>{p.title}</h3>
                    <small>{when(p)}</small>
                  </div>
                  <span>{primaryTag(p)?.name}</span>
                  {saved.includes(p.slug) && <Bookmark saved />}
                </Link>
              ))
            )}
          </>
        )}
      </div>
    </AppWindow>
  );
}
