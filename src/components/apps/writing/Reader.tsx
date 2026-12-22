"use client";

import "./reader.css";
import "./prose.css";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GhostPost } from "@/lib/ghost";
import { SITE_URL } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { useToast } from "@/components/Toasts";
import { useSiteData } from "@/components/os/SiteData";
import { useContextMenu } from "@/components/os/context/ContextMenu";
import { useRoomEffect } from "@/components/room/stage";
import { WinIcon } from "@/components/os/window/WinIcon";
import { Bookmark, Chevron, Out } from "@/components/Out";
import { Book } from "./Book";
import { useBookmarks } from "./bookmarks";
import { clothOf, pictureOf } from "./cloth";
import { arrive, takeDown } from "./hand";
import { slotOf } from "./shelf";
import { last, useShelfSeat } from "./shelfRoom";
import { Slip } from "./Slip";
import { Spacing } from "./Spacing";
import { dateLong, fmt, primaryTag, realImage } from "./util";

export type Neighbour = Pick<GhostPost, "slug" | "title" | "tags"> | null;
type Chapter = { id: string; title: string; sub: boolean };

/**
 * A post, open. The book was the way in; from here the page is the screen:
 * its paper fills a phone from edge to edge and the document itself scrolls,
 * so a phone's own toolbar, its tap on the clock and its Back all do what they
 * always do. On a wide screen the facing page stays beside the text with the
 * chapters on it. A phone has the book's board at the foot of the screen
 * instead: back to the shelf, the chapters, and the ribbon.
 */
export function Reader({ post, html, newer, older, sample }: { post: GhostPost; html: string; newer: Neighbour; older: Neighbour; sample: boolean }) {
  const { t, path, lang } = useI18n();
  const w = t.writing;
  const { blip } = useSound();
  const { notify } = useToast();
  const { saved, toggle } = useBookmarks();
  const kept = saved.includes(post.slug);
  const router = useRouter();
  const data = useSiteData();
  const tag = primaryTag(post);
  const here = `${SITE_URL}${path(`/blog/${post.slug}`)}`;
  const back = path("/blog");
  const minutes = Math.max(1, post.reading_time || 1);
  const page = useRef<HTMLElement>(null);
  const prose = useRef<HTMLDivElement>(null);
  const contents = useRef<HTMLDivElement>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [at, setAt] = useState(-1);
  const [left, setLeft] = useState(minutes);

  // its copy on the shelf is the one in your hands
  useShelfSeat();
  const slot = slotOf(data.posts, post.slug);
  useRoomEffect((r) => {
    r.lend(slot);
    return () => r.lend(null);
  }, [slot]);
  useLayoutEffect(() => {
    arrive(post.slug);
    return () => {
      Object.assign(last, { slug: post.slug, when: performance.now() });
    };
  }, [post.slug]);

  /* Where the reader is. Everything is measured once, and again when the page
     changes size (a picture arrives, a phone turns); scrolling only compares
     numbers, moves the ribbon, and lets the chrome step aside. */
  useEffect(() => {
    const body = prose.current;
    const root = page.current;
    if (!body || !root) return;
    const ribbons = Array.from(root.querySelectorAll<HTMLElement>("[data-ribbon]"));
    const heads = Array.from(body.querySelectorAll<HTMLElement>("h2[id], h3[id]")).filter((el) => el.textContent?.trim());
    queueMicrotask(() => setChapters(heads.map((el) => ({ id: el.id, title: el.textContent!.trim(), sub: el.tagName === "H3" }))));
    const { dataset } = document.documentElement;
    let [top, height, tall] = [0, 1, 1];
    let tops: number[] = [];
    let pending = 0;
    let before = window.scrollY;
    const look = () => {
      pending = 0;
      const y = window.scrollY;
      const part = y < 8 ? 0 : Math.min(1, Math.max(0, (y + tall * 0.7 - top) / height));
      ribbons.forEach((el) => el.style.setProperty("--read", part.toFixed(4)));
      setAt(tops.findLastIndex((v) => v <= y + tall * 0.3));
      setLeft(part >= 0.985 ? 0 : Math.max(1, Math.ceil(minutes * (1 - part))));
      // (the menu bar's words are for the picture and the room, not for paper)
      root.toggleAttribute("data-under", y > 60);
      // going down, only the page is left; the top, the end, and a turn back up bring the rest
      if (y < 60 || y > top + height - tall * 0.6) delete dataset.reading;
      else if (y > before + 6) dataset.reading = "";
      else if (y < before - 24) delete dataset.reading;
      else return;
      before = y;
    };
    const soon = () => {
      pending ||= requestAnimationFrame(look);
    };
    const measure = () => {
      const y = window.scrollY;
      const box = body.getBoundingClientRect();
      [top, height, tall] = [box.top + y, Math.max(1, box.height), window.innerHeight];
      tops = heads.map((el) => el.getBoundingClientRect().top + y);
      soon();
    };
    const ro = new ResizeObserver(measure);
    ro.observe(body);
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(pending);
      ro.disconnect();
      window.removeEventListener("scroll", soon);
      window.removeEventListener("resize", measure);
      delete dataset.reading;
    };
  }, [minutes]);

  // the ribbon keeps the page: how far into the text, so that it holds on another screen size
  const key = "emos.reader." + post.slug;
  useEffect(() => {
    const body = prose.current;
    if (!kept || !body) return;
    try {
      const part = Number(localStorage.getItem(key));
      if (part > 0 && part < 1 && window.scrollY < 8 && !window.location.hash) {
        const box = body.getBoundingClientRect();
        window.scrollTo({ top: box.top + window.scrollY + box.height * part, behavior: "instant" });
      }
    } catch {}
    let timer = 0;
    const keep = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const box = body.getBoundingClientRect();
        try {
          localStorage.setItem(key, Math.min(0.98, Math.max(0, -box.top / Math.max(1, box.height))).toFixed(4));
        } catch {}
      }, 250);
    };
    window.addEventListener("scroll", keep, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", keep);
    };
  }, [kept, key]);

  // a key on each piece of code to copy it
  useEffect(() => {
    const keys = Array.from(prose.current?.querySelectorAll(".kg-code") ?? []).map((box) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "leaf-copy";
      b.textContent = w.copyCode;
      b.onclick = async () => {
        await navigator.clipboard.writeText(box.querySelector("pre")?.textContent ?? "").then(
          () => {
            blip("copy");
            b.textContent = w.copiedCode;
            window.setTimeout(() => (b.textContent = w.copyCode), 1600);
          },
          () => blip("error")
        );
      };
      box.append(b);
      return b;
    });
    return () => keys.forEach((b) => b.remove());
  }, [html, w, blip]);

  // Escape closes the book, unless something else is open over it
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector(":popover-open, dialog[open], .os-ctx") || (e.target as Element).closest?.("input, textarea")) return;
      router.push(back);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [router, back]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(here);
      blip("copy");
      notify(w.copied, t.shell.apps.writing);
    } catch {
      blip("error");
      notify(w.copyFailed, t.shell.apps.writing);
    }
  };
  // a phone has its own sheet for that
  const share = () => {
    if (window.matchMedia("(pointer: coarse)").matches && navigator.share) navigator.share({ title: post.title, url: here }).catch(() => {});
    else copy();
  };
  const ribbon = () => {
    toggle(post.slug);
    blip(kept ? "off" : "on");
  };
  useContextMenu(page, () => ({
    items: [
      { label: w.copyLink, onSelect: copy },
      ...(post.url && !sample ? [{ label: t.shell.context.blogPost, onSelect: () => window.open(post.url, "_blank", "noopener") }] : []),
      { label: w.allPosts, onSelect: () => router.push(back) },
    ],
  }));
  const reply = `${path("/contact")}?${new URLSearchParams({
    subject: fmt(w.writeBackSubject, { title: post.title }),
    body: `${fmt(w.writeBackFirstLine, { title: post.title, url: here })}\n\n`,
  })}`;

  const list = chapters.length > 1 && (
    <ol className="leaf-chapters">
      {chapters.map((c, i) => (
        <li key={c.id} data-sub={c.sub || undefined}>
          <a
            href={`#${c.id}`}
            aria-current={at === i ? "location" : undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              if (contents.current?.matches(":popover-open")) contents.current.hidePopover();
              // (no new address: Back leads to the shelf, not through the chapters)
              document.getElementById(c.id)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
            }}
          >
            {c.title}
          </a>
        </li>
      ))}
    </ol>
  );
  const time = left ? fmt(w.minLeft, { n: left }) : w.theEnd;

  return (
    <section ref={page} className="leaf" style={{ "--cloth": clothOf(post) } as React.CSSProperties} aria-labelledby="post-title">
      <i className="leaf-dim" aria-hidden />
      <div className="os-bare-tools leaf-out">
        <Link href={back} aria-label={w.closeBook} title={w.closeBook}>
          <WinIcon kind="close" />
        </Link>
      </div>

      <aside className="leaf-facing">
        <div>
          <Link href={back} className="k-key">
            <Chevron back /> {w.shelf}
          </Link>
          {list && (
            <nav aria-label={w.contents}>
              <h2>{w.contents}</h2>
              {list}
            </nav>
          )}
          <p className="leaf-time">{time}</p>
          <button type="button" className="k-key leaf-keep" aria-pressed={kept} onClick={ribbon}>
            <Bookmark saved={kept} /> {kept ? w.kept : w.keepShort}
          </button>
        </div>
      </aside>
      {/* sewn into the spine, and longer the further you are */}
      <span className="leaf-ribbon" data-ribbon aria-hidden>
        <i />
      </span>

      <article className="leaf-page" data-slug={post.slug}>
        <header>
          <div className="leaf-art" data-print={!realImage(post) || undefined}>
            {/* a print of ours, or the post's own picture from the blog */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pictureOf(post)} alt="" decoding="async" fetchPriority="high" />
          </div>
          <p className="leaf-meta">
            {tag && <span>{tag.name}</span>}
            <time dateTime={post.published_at}>{dateLong(w, post.published_at)}</time>
            <span>{fmt(w.minRead, { n: minutes })}</span>
          </p>
          <h1 id="post-title">{post.title}</h1>
          {post.excerpt && <p className="leaf-dek">{post.excerpt}</p>}
        </header>
        {post.slug === "pixel-font-spacing" && <Spacing />}
        {/* cleaned on the server (src/lib/postHtml.ts): an allowlist, no scripts or handlers */}
        <div ref={prose} className="prose" lang={lang === "fr" && sample ? "en" : undefined} dangerouslySetInnerHTML={{ __html: html }} />

        <footer className="leaf-end">
          <svg viewBox="0 0 23 5" width="69" height="15" shapeRendering="crispEdges" aria-hidden>
            <path d="M2 0h1v1h1v1h1v1H4v1H3v1H2V4H1V3H0V2h1V1h1zM11 0h1v1h1v1h1v1h-1v1h-1v1h-1V4h-1V3H9V2h1V1h1zM20 0h1v1h1v1h1v1h-1v1h-1v1h-1V4h-1V3h-1V2h1V1h1z" fill="currentColor" />
          </svg>
          <div className="leaf-answer">
            <p>{w.writeBackBody}</p>
            <Link href={reply} className="k-key" data-tone="red">
              {w.writeBackCta}
            </Link>
            <button type="button" className="k-key" onClick={share}>
              {w.share}
            </button>
          </div>
          {(older || newer) && (
            <nav className="leaf-next" aria-label={w.more}>
              {[
                { p: older, k: w.nextBook },
                { p: newer, k: w.newer },
              ].map(
                ({ p, k }) =>
                  p && (
                    <Link
                      key={k}
                      href={path(`/blog/${p.slug}`)}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
                        if (!takeDown(p.slug, e.currentTarget)) return e.preventDefault();
                        blip("page");
                      }}
                    >
                      <Book post={p} small />
                      <span>
                        <small>{k}</small>
                        <strong>{p.title}</strong>
                      </span>
                    </Link>
                  )
              )}
            </nav>
          )}
          <Slip />
          {sample ? (
            <p className="leaf-source">{w.sampleBody}</p>
          ) : (
            post.url && (
              <p className="leaf-source">
                <a href={post.url} target="_blank" rel="noopener" className="k-link" aria-label={fmt(w.onBlogLabel, { title: post.title })}>
                  {w.onBlog} <Out />
                </a>
              </p>
            )
          )}
        </footer>
      </article>

      <div className="leaf-board">
        <span className="leaf-line" data-ribbon aria-hidden>
          <i />
        </span>
        <Link href={back} className="k-key">
          <Chevron back /> {w.shelf}
        </Link>
        {list ? (
          <button type="button" className="leaf-where" popoverTarget="leaf-contents" aria-label={`${w.contents}: ${chapters[at]?.title ?? post.title}, ${time}`}>
            <span>
              <strong>{chapters[at]?.title ?? w.contents}</strong>
              <small>{time}</small>
            </span>
            <svg viewBox="0 0 9 9" width="18" height="18" shapeRendering="crispEdges" aria-hidden>
              <path d="M0 1h1v1H0zM2 1h7v1H2zM0 4h1v1H0zM2 4h7v1H2zM0 7h1v1H0zM2 7h7v1H2z" fill="currentColor" />
            </svg>
          </button>
        ) : (
          <span className="leaf-where">
            <span>
              <small>{time}</small>
            </span>
          </span>
        )}
        <button type="button" className="k-key leaf-mark" data-round aria-pressed={kept} aria-label={w.keep} onClick={ribbon}>
          <Bookmark saved={kept} />
        </button>
      </div>
      {list && (
        <div ref={contents} id="leaf-contents" popover="auto" className="leaf-contents" data-lenis-prevent>
          <h2>{w.contents}</h2>
          <nav aria-label={w.contents}>{list}</nav>
        </div>
      )}
    </section>
  );
}
