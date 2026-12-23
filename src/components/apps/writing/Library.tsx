"use client";

import "./library.css";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GhostPost } from "@/lib/ghost";
import { AppWindow } from "@/components/os/AppWindow";
import { useSiteData } from "@/components/os/SiteData";
import { useContextMenu, useCopy } from "@/components/os/context/ContextMenu";
import { room, useRoom, useRoomEffect } from "@/components/room/stage";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { Bookmark } from "@/components/Out";
import { Book, Parcel } from "./Book";
import { letGo, putBack, takeDown } from "./hand";
import { HOLDS, SAID, boxOf, onPhoto, slotOf } from "./shelf";
import { justClosed, last, useShelfSeat } from "./shelfRoom";
import { Slip } from "./Slip";
import { useBookmarks } from "./bookmarks";
import { BLOG_URL, RSS_URL, dateLong, fmt } from "./util";

/** from how many posts a search box is worth its place */
const MANY = 8;
const year = (p: GhostPost) => p.published_at.slice(0, 4);

/**
 * Blog: the bookcase itself. The newest posts stand on its lit shelf with
 * their covers out, the newest first, larger, in a red band; the card beside
 * it (under it on a phone, where it is the page that scrolls) lists every one
 * in the same order. A tap on either takes the book down and opens it.
 */
export function Library({ catalog }: { catalog: GhostPost[] | null }) {
  const data = useSiteData();
  const { t, path, lang } = useI18n();
  const w = t.writing;
  const { blip } = useSound();
  const { saved } = useBookmarks();
  const copy = useCopy();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const posts = catalog?.length ? catalog : data.posts;
  const out = data.posts.slice(0, HOLDS);
  /** the blog didn't answer, so nobody can say what is on it */
  const silent = data.sources.posts === "none";
  /** how many things stand on the shelf: the posts, and a parcel for the one to come */
  const n = Math.min(HOLDS, out.length + 1);
  const href = (p: GhostPost) => path(`/blog/${encodeURIComponent(p.slug)}`);
  const q = query.trim().toLowerCase();
  const shown = q ? posts.filter((p) => [p.title, p.excerpt, p.plaintext, ...p.tags.map((x) => x.name)].join(" ").toLowerCase().includes(q)) : posts;

  // a cover on the page for each book on the shelf: over the photo it is the book, over the room it is only its link
  const root = useRef<HTMLDivElement>(null);
  const r = useRoom();
  useShelfSeat();
  useEffect(() => {
    const at = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-slot]") ?? []);
    if (!r) {
      const lay = () =>
        at.forEach((el, i) => {
          const b = onPhoto(i, n, window.innerWidth, window.innerHeight);
          el.style.cssText = `visibility:visible;transform:translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px);width:${b.w.toFixed(1)}px;height:${b.h.toFixed(1)}px`;
        });
      lay();
      // (not when only a phone's toolbar comes or goes)
      let W = window.innerWidth;
      const resized = () => {
        if (window.matchMedia("(pointer: coarse)").matches && window.innerWidth === W) return;
        W = window.innerWidth;
        lay();
      };
      window.addEventListener("resize", resized);
      return () => window.removeEventListener("resize", resized);
    }
    let was = "";
    return r.onFrame(() => {
      if (r.at !== "blog" || r.moving) {
        if (was) at.forEach((el) => (el.style.visibility = "hidden"));
        was = "";
        return;
      }
      const boxes = at.map((_, i) => r.rect(boxOf(i, n)));
      const now = boxes.map((b) => b && [b.x, b.y, b.w, b.h].map(Math.round)).join();
      if (now === was) return;
      was = now;
      at.forEach((el, i) => {
        const b = boxes[i];
        el.style.cssText = b ? `visibility:visible;transform:translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px);width:${b.w.toFixed(1)}px;height:${b.h.toFixed(1)}px` : "";
      });
    });
  }, [r, n]);
  const slot = over ? slotOf(out, over) : null;
  useRoomEffect((it) => {
    it.pull(slot);
    return () => it.pull(null);
  }, [slot]);

  // coming back from a book: the list where it was, and the book returns to its place
  useLayoutEffect(() => {
    const from = justClosed();
    if (!from) return letGo();
    // everything is where it was, so nothing makes an entrance (only known here: the book closes after this first renders)
    root.current?.setAttribute("data-back", "");
    const { list } = last;
    last.slug = "";
    // (now, and once more after the router, which may leave a long article's scroll behind)
    const there = () => window.scrollTo({ top: list, behavior: "instant" });
    there();
    requestAnimationFrame(there);
    // on the shelf if it's in sight there, else beside its title in the list
    const i = list > 40 ? null : slotOf(data.posts, from);
    const row = Array.from(root.current?.querySelectorAll<HTMLElement>("ol a") ?? []).find((a) => a.dataset.post === from);
    const place = i === null ? row : root.current?.querySelector<HTMLElement>(`[data-slot="${i}"]`);
    place?.setAttribute("data-out", "");
    const stands = () => {
      place?.removeAttribute("data-out");
      room.get()?.lend(null);
    };
    const cover = place?.querySelector(".bk");
    if (!cover || !putBack(from, cover, () => cover, stands)) {
      letGo();
      stands();
    }
    // once, on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!r) return;
    const from = root.current?.querySelector("[data-slot][data-out]");
    r.lend(from ? Number(from.getAttribute("data-slot")) : null);
  }, [r]);

  const open = (p: GhostPost) => (e: React.MouseEvent<HTMLElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const i = slotOf(out, p.slug);
    // from the shelf if it can be seen there, else from the list
    const stands = i === null || window.scrollY > 40 ? null : root.current?.querySelector(`[data-slot="${i}"]`);
    if (!takeDown(p.slug, stands ?? e.currentTarget)) return e.preventDefault();
    last.list = window.scrollY;
    blip("page");
    if (stands) r?.lend(i);
  };
  const point = (p: GhostPost) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setOver(p.slug),
    onPointerLeave: () => setOver(null),
    onFocus: () => setOver(p.slug),
    onBlur: () => setOver(null),
  });
  // the parcel leans out, and the slip is ready to be filled in
  const reserve = () => {
    r?.pull(out.length);
    window.setTimeout(() => r?.pull(null), 420);
    blip("tap");
    root.current?.querySelector<HTMLElement>(".reserve input")?.focus();
  };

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
      <div ref={root} className="lib" data-real={r ? "" : undefined}>
        {out.map((p, i) => (
          <Link key={p.slug} data-slot={i} className="lib-book" href={href(p)} aria-hidden tabIndex={-1} onClick={open(p)} {...point(p)}>
            <Book post={p} band={i ? undefined : SAID[lang].newest} />
          </Link>
        ))}
        {n > out.length && (
          <button type="button" data-slot={out.length} className="lib-book" aria-hidden tabIndex={-1} onClick={reserve}>
            <Parcel label={out.length || silent ? SAID[lang].next : SAID[lang].first} />
          </button>
        )}
        <section className="lib-card" aria-label={w.list} data-lenis-prevent>
          {posts.length > 0 && (
            <header>
              <h2>{w.card}</h2>
              <span>{fmt(posts.length === 1 ? w.countOne : w.count, { n: posts.length })}</span>
            </header>
          )}
          {posts.length >= MANY && (
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={w.search} placeholder={`${w.search}…`} />
          )}
          {posts.length > 0 && (
            <ol>
              {shown.map((p, i) => (
                <Fragment key={p.slug}>
                  {posts.length >= MANY && !q && i > 0 && year(p) !== year(shown[i - 1]) && <li className="lib-year">{year(p)}</li>}
                  <li>
                    <Link href={href(p)} data-post={p.slug} onClick={open(p)} {...point(p)} aria-label={fmt(w.readLabel, { title: p.title })}>
                      <Book post={p} small band={p === posts[0] ? SAID[lang].newest : undefined} />
                      <span>
                        <strong>{p.title}</strong>
                        <small>
                          <time dateTime={p.published_at}>{dateLong(w, p.published_at)}</time>
                          <span>{fmt(w.minutes, { n: Math.max(1, p.reading_time || 1) })}</span>
                          {saved.includes(p.slug) && <Bookmark saved />}
                        </small>
                        {posts.length < 3 && p.excerpt && <em>{p.excerpt}</em>}
                      </span>
                    </Link>
                  </li>
                </Fragment>
              ))}
              {!shown.length && <li className="lib-none">{w.noMatch}</li>}
            </ol>
          )}
          <Slip alone={posts.length ? undefined : silent ? "bare" : "first"} />
          <footer>
            <a href={BLOG_URL} target="_blank" rel="noopener" className="k-link" aria-label={w.openBlog}>
              blog.elliotmoreau.fr
            </a>
            {/* a button the size they all were: 88 by 31 */}
            <a href={RSS_URL} target="_blank" rel="noopener" className="lib-88x31" aria-label={w.rss}>
              <span>
                <svg viewBox="0 0 11 11" width="22" height="22" shapeRendering="crispEdges" aria-hidden>
                  <path d="M1 8h2v2H1zM1 4h2v1h1v1h1v1h1v3H5V8H4V7H3V6H1zM1 1h3v1h2v1h1v1h1v1h1v2h1v3H9V7H8V5H7V4H6V3H4V2H1z" />
                </svg>
                RSS
              </span>
            </a>
          </footer>
        </section>
      </div>
    </AppWindow>
  );
}
