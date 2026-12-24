"use client";

import "@/components/room/scene.css";
import "@/components/room/sign.css";
import "./library.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Post } from "@/lib/posts";
import { Chevron } from "@/components/Out";
import { useSiteData } from "@/components/os/SiteData";
import { useContextMenu, useCopy } from "@/components/os/context/ContextMenu";
import { room, useRoom, useRoomEffect, useRoomStatus } from "@/components/room/stage";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { Blank, Book } from "./Book";
import { PixelGlyph } from "@/components/glyphs";
import { G_LETTER } from "../contact/glyphs";
import { G_FEED, G_LIST } from "./glyphs";
import { letGo, putBack, takeDown } from "./hand";
import { HOLDS, SAID, boxOf, onPhoto, slotOf } from "./shelf";
import { justClosed, last, useShelfSeat } from "./shelfRoom";
import { NextPost } from "./NextPost";
import { RSS_URL, dateLong, fmt } from "./util";

/** from how many posts a search box is worth its place */
const MANY = 8;

/**
 * Blog: the bookcase itself. The newest posts stand on it with their covers
 * out, the newest first and larger, with a blank one for the post to come.
 * The one that leans out is dated under the shelf; its cover says the rest. A
 * tap on a book takes it down and opens it.
 */
export function Library({ catalog }: { catalog: Post[] | null }) {
  const data = useSiteData();
  const { t, path, lang } = useI18n();
  const w = t.writing;
  const { blip } = useSound();
  const copy = useCopy();
  const router = useRouter();
  const posts = catalog?.length ? catalog : data.posts;
  const out = data.posts.slice(0, HOLDS);
  /** the blog didn't answer, so nobody can say what is on it */
  const silent = data.sources.posts === "none";
  /** how many things stand on the shelf: the posts, and a blank one for the next */
  const n = Math.min(HOLDS, out.length + 1);
  const href = (p: Post) => path(`/blog/${encodeURIComponent(p.slug)}`);
  const [picked, pick] = useState(0);
  const post = out[Math.min(picked, out.length - 1)] as Post | undefined;
  const [asking, ask] = useState(false);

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
  // the one that is named leans out of the row
  const none = useRoomStatus() === "off";
  const slot = post ? picked : null;
  useRoomEffect((it) => {
    it.pull(slot);
    return () => it.pull(null);
  }, [slot]);

  // coming back from a book: it returns to its place
  useLayoutEffect(() => {
    const from = justClosed();
    if (!from) return letGo();
    // everything is where it was, so nothing makes an entrance (only known here: the book closes after this first renders)
    root.current?.setAttribute("data-back", "");
    last.slug = "";
    // (now, and once more after the router, which may leave a long article's scroll behind)
    const top = () => window.scrollTo({ top: 0, behavior: "instant" });
    top();
    requestAnimationFrame(top);
    const i = slotOf(data.posts, from);
    // (it is also the one that's named)
    if (i) queueMicrotask(() => pick(i));
    const place = i === null ? null : root.current?.querySelector<HTMLElement>(`[data-slot="${i}"]`);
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

  const open = (p: Post, e: React.MouseEvent<HTMLElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    const i = slotOf(out, p.slug);
    // from the shelf if it stands there, else from the list
    const stands = i === null ? null : root.current?.querySelector(`[data-slot="${i}"]`);
    if (!takeDown(p.slug, stands ?? e.currentTarget)) return e.preventDefault();
    blip("page");
    if (stands) r?.lend(i);
  };
  const along = (by: number) => {
    pick((picked + by + out.length) % out.length);
    blip("tap");
  };

  useContextMenu(root, ({ link }) => {
    const slug = link?.pathname.match(/\/blog\/([^/]+)\/?$/)?.[1];
    const it = slug ? posts.find((p) => p.slug === decodeURIComponent(slug)) : undefined;
    if (!link || !it) return null;
    const c = t.shell.context;
    return {
      coversLink: true,
      items: [
        { label: w.read, onSelect: () => link.click() },
        { label: c.newTab, onSelect: () => window.open(link.href, "_blank", "noopener,noreferrer") },
        { label: c.copyLink, onSelect: () => copy(link.href, c.linkCopied) },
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
    <section ref={root} className="scene lib" data-real={r ? "" : undefined} aria-label={t.shell.apps.writing}>
      <h1 className="sr-only">{t.shell.apps.writing}</h1>
      {out.map((p, i) => (
        <Link
          key={p.slug}
          data-slot={i}
          className="lib-book"
          data-picked={(none && !asking && i === picked) || undefined}
          href={href(p)}
          aria-label={fmt(w.readLabel, { title: p.title })}
          onClick={(e) => open(p, e)}
          onPointerEnter={(e) => e.pointerType === "mouse" && pick(i)}
          onFocus={() => pick(i)}
        >
          <Book post={p} band={i ? undefined : SAID[lang].newest} />
        </Link>
      ))}
      {n > out.length && (
        <button type="button" data-slot={out.length} className="lib-book" aria-label={w.memberTitle} onClick={() => ask(true)}>
          <Blank label={out.length || silent ? SAID[lang].next : SAID[lang].first} />
        </button>
      )}
      <article className="sign lib-sign" data-quiet={(post && !asking) || undefined} aria-live="polite">
        {/* (the cover says it already, in large letters: the title, or that the first one is coming) */}
        <h2 className={asking || silent ? undefined : "sr-only"}>{asking ? w.memberTitle : (post?.title ?? (silent ? w.slipBare : w.slipFirst))}</h2>
        {post && !asking && (
          <p>
            <time dateTime={post.published_at}>{dateLong(w, post.published_at)}</time>
            <span>{fmt(w.minutes, { n: Math.max(1, post.reading_time || 1) })}</span>
          </p>
        )}
        {asking || !post ? (
          <NextPost onClose={post ? () => ask(false) : undefined} />
        ) : (
          <div>
            <Link href={href(post)} data-main onClick={(e) => open(post, e)}>
              {w.read}
            </Link>
            {out.length > 1 && (
              <>
                <button type="button" data-round onClick={() => along(-1)} aria-label={w.newer}>
                  <Chevron back />
                </button>
                <button type="button" data-round onClick={() => along(1)} aria-label={w.older}>
                  <Chevron />
                </button>
              </>
            )}
            {posts.length > out.length && (
              <button type="button" data-round popoverTarget="lib-all" aria-label={w.allPosts} title={w.allPosts}>
                <PixelGlyph cells={G_LIST} size={21} />
              </button>
            )}
            <button type="button" data-round onClick={() => ask(true)} aria-label={w.memberTitle} title={w.memberTitle}>
              <PixelGlyph cells={G_LETTER} size={21} />
            </button>
            <a href={RSS_URL} data-round target="_blank" rel="noopener" aria-label={w.rss} title={w.rss}>
              <PixelGlyph cells={G_FEED} size={21} />
            </a>
          </div>
        )}
      </article>
      {posts.length > out.length && <Everything posts={posts} href={href} open={open} />}
    </section>
  );
}

/** the posts that are no longer on the shelf too, once there are more than it holds */
function Everything({ posts, href, open }: { posts: Post[]; href: (p: Post) => string; open: (p: Post, e: React.MouseEvent<HTMLElement>) => void }) {
  const w = useI18n().t.writing;
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? posts.filter((p) => [p.title, p.excerpt, p.plaintext, ...p.tags.map((x) => x.name)].join(" ").toLowerCase().includes(q)) : posts;
  return (
    <div id="lib-all" popover="auto" className="lib-all" data-lenis-prevent>
      <h2>{w.allPosts}</h2>
      {posts.length >= MANY && <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={w.search} placeholder={`${w.search}…`} />}
      <ol>
        {shown.map((p) => (
          <li key={p.slug}>
            <Link href={href(p)} onClick={(e) => open(p, e)}>
              <Book post={p} small />
              <span>
                <strong>{p.title}</strong>
                <time dateTime={p.published_at}>{dateLong(w, p.published_at)}</time>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {!shown.length && <p>{w.noMatch}</p>}
    </div>
  );
}
