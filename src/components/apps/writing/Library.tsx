"use client";

import "./writing.css";
import "./library.css";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GhostPost } from "@/lib/ghost";
import { AppWindow } from "@/components/os/AppWindow";
import { useSiteData } from "@/components/os/SiteData";
import { useContextMenu, useCopy } from "@/components/os/context/ContextMenu";
import { useRoom, useRoomEffect } from "@/components/room/stage";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { Bookmark, Out } from "@/components/Out";
import { SubscribeForm } from "./SubscribeForm";
import { BLOG_URL, RSS_URL, dateLong, fmt, primaryTag } from "./util";
import { useBookmarks } from "./Volumes";
import { SLOTS, slotOf } from "./shelf";

/** from how many posts a search box is worth its place */
const MANY = 8;

/**
 * Blog: the bookcase itself. The three newest posts stand on the shelf with
 * their covers out, and the library card beside it lists every one. Pointing
 * at a line pulls its book out a little; opening it takes the book down.
 */
export function Library({ catalog }: { catalog: GhostPost[] | null }) {
  const data = useSiteData();
  const { t, path } = useI18n();
  const w = t.writing;
  const { blip } = useSound();
  const { saved } = useBookmarks();
  const copy = useCopy();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const posts = catalog?.length ? catalog : data.posts;
  const out = data.posts.slice(0, SLOTS.length);
  const href = (p: GhostPost) => path(`/blog/${encodeURIComponent(p.slug)}`);
  const q = query.trim().toLowerCase();
  const shown = q ? posts.filter((p) => [p.title, p.excerpt, p.plaintext, ...p.tags.map((x) => x.name)].join(" ").toLowerCase().includes(q)) : posts;
  const offline = !posts.length && data.sources.posts === "none";

  // the covers in the room are links: each follows its book
  const root = useRef<HTMLDivElement>(null);
  const r = useRoom();
  useEffect(() => {
    if (!r || !root.current) return;
    const el = root.current;
    const links = Array.from(root.current.querySelectorAll<HTMLElement>("[data-slot]"));
    let lip = "";
    return r.onFrame(() => {
      // where the posts' shelf ends: on a phone a short card hangs from it
      const shelf = r.at === "blog" && !r.moving ? r.rect("book1") : null;
      const y = shelf ? `${Math.round(shelf.y + shelf.h - el.getBoundingClientRect().top)}px` : lip;
      if (y !== lip) el.style.setProperty("--lip", (lip = y));
      for (const el of links) {
        const b = r.at === "blog" && !r.moving ? r.rect(`book${el.dataset.slot as "0" | "1" | "2"}`) : null;
        el.style.visibility = b ? "visible" : "hidden";
        if (b) el.style.cssText = `visibility:visible;transform:translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px);width:${b.w.toFixed(1)}px;height:${b.h.toFixed(1)}px`;
      }
    });
  }, [r, out.length]);
  const slot = over ? slotOf(out, over) : null;
  useRoomEffect((room) => {
    room.pull(slot);
    return () => room.pull(null);
  }, [slot]);

  const open = (p: GhostPost) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    blip("page");
    r?.take(slotOf(out, p.slug));
  };
  const point = (p: GhostPost) => ({
    onPointerEnter: () => setOver(p.slug),
    onPointerLeave: () => setOver(null),
    onFocus: () => setOver(p.slug),
    onBlur: () => setOver(null),
  });

  useContextMenu(root, ({ link }) => {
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
        ...(post.url ? [{ label: c.blogPost, onSelect: () => window.open(post.url, "_blank", "noopener") }] : []),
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

  return (
    <AppWindow app="writing" bare>
      <div ref={root} className="library">
        {r &&
          out.map((p) => (
            <Link key={p.slug} data-slot={slotOf(out, p.slug)} className="library-book" href={href(p)} aria-hidden tabIndex={-1} onClick={open(p)} {...point(p)} />
          ))}
        <section className="library-card" aria-label={w.list} data-lenis-prevent>
          <header>
            <h2>{posts.length ? w.card : offline ? w.offlineTitle : w.noneTitle}</h2>
            {posts.length > 0 && <span>{fmt(posts.length === 1 ? w.countOne : w.count, { n: posts.length })}</span>}
          </header>
          {posts.length >= MANY && (
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={w.search} placeholder={`${w.search}…`} />
          )}
          {posts.length > 0 ? (
            <ol>
              {shown.map((p) => (
                <li key={p.slug}>
                  <Link href={href(p)} onClick={open(p)} {...point(p)} aria-label={fmt(w.readLabel, { title: p.title })}>
                    <span className="library-when">
                      <time dateTime={p.published_at}>{dateLong(w, p.published_at)}</time>
                      {primaryTag(p) && <span>{primaryTag(p)!.name}</span>}
                      <span>{fmt(w.minRead, { n: Math.max(1, p.reading_time || 1) })}</span>
                      {saved.includes(p.slug) && <Bookmark saved />}
                    </span>
                    <strong>{p.title}</strong>
                  </Link>
                </li>
              ))}
              {!shown.length && <li className="library-none">{w.noMatch}</li>}
            </ol>
          ) : (
            <p className="library-empty">{offline ? w.offlineBody : w.noneBody}</p>
          )}
          <footer>
            {!offline && (
              <>
                {posts.length > 0 && <h3>{w.memberTitle}</h3>}
                <SubscribeForm />
              </>
            )}
            <p>
              <a href={BLOG_URL} target="_blank" rel="noopener" aria-label={w.openBlog}>
                blog.elliotmoreau.fr <Out />
              </a>
              {/* a button the size they all were: 88 by 31 */}
              <a href={RSS_URL} target="_blank" rel="noopener" className="library-88x31" aria-label={w.rss}>
                <svg viewBox="0 0 11 11" width="22" height="22" shapeRendering="crispEdges" aria-hidden>
                  <path d="M1 8h2v2H1zM1 4h2v1h1v1h1v1h1v3H5V8H4V7H3V6H1zM1 1h3v1h2v1h1v1h1v1h1v2h1v3H9V7H8V5H7V4H6V3H4V2H1z" />
                </svg>
                RSS
              </a>
            </p>
          </footer>
        </section>
      </div>
    </AppWindow>
  );
}
