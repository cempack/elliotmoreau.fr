"use client";

import "./writing.css";
import "./tome.css";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GhostPost } from "@/lib/ghost";
import { SITE_URL } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { useToast } from "@/components/Toasts";
import { AppWindow } from "@/components/os/AppWindow";
import { useSiteData } from "@/components/os/SiteData";
import { useContextMenu } from "@/components/os/context/ContextMenu";
import { useRoomEffect } from "@/components/room/stage";
import { PixelGlyph } from "@/components/glyphs";
import { Chevron, Out } from "@/components/Out";
import { clothOf, design, printOf } from "./cloth";
import { G_COPY } from "./glyphs";
import { Letters } from "./Letters";
import { slotOf } from "./shelf";
import { Spacing, useBookmarks } from "./Volumes";
import { dateLong, fmt, primaryTag, realImage } from "./util";

type Neighbour = { slug: string; title: string } | null;
const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth");

/**
 * A post as an open book. The left page is its title page and contents, the
 * right one is the text, which scrolls under your finger; the pages you've
 * read pile up on the left. The ribbon keeps your place. On a narrow screen
 * the two pages follow each other.
 */
export function Tome({ post, html, newer, older, sample }: { post: GhostPost; html: string; newer: Neighbour; older: Neighbour; sample: boolean }) {
  const { t, path } = useI18n();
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
  const book = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLElement>(null);
  const prose = useRef<HTMLDivElement>(null);
  const [sections, setSections] = useState<HTMLElement[]>([]);
  const [active, setActive] = useState(-1);
  const [read, setRead] = useState(0);

  // its copy on the shelf is the one in your hands
  const slot = slotOf(data.posts.slice(0, 3), post.slug);
  useRoomEffect((r) => {
    r.take(slot);
    r.dim(0.42);
    return () => {
      r.take(null);
      r.dim(0);
    };
  }, [slot]);

  // whichever of the two scrolls: the right page, or on a narrow screen the whole book
  const scroller = () => (page.current && getComputedStyle(page.current).overflowY === "auto" ? page.current : book.current);
  useEffect(() => {
    const body = prose.current;
    const root = book.current;
    const right = page.current;
    if (!body || !root || !right) return;
    const headings = Array.from(body.querySelectorAll<HTMLElement>("h2,h3")).filter((el) => el.textContent?.trim());
    queueMicrotask(() => setSections(headings));
    let pending = 0;
    const measure = () => {
      pending = 0;
      const host = scroller();
      if (!host) return;
      const top = host.getBoundingClientRect().top;
      const box = body.getBoundingClientRect();
      const y = top + host.clientHeight * 0.6;
      const part = Math.max(0, Math.min(1, (y - box.top) / Math.max(1, box.height)));
      setRead(host.scrollTop < 4 ? 0 : Math.round(part * 100));
      setActive(headings.findLastIndex((el) => el.getBoundingClientRect().top <= top + 120));
    };
    const soon = () => {
      pending ||= requestAnimationFrame(measure);
    };
    const ro = new ResizeObserver(soon);
    ro.observe(body);
    root.addEventListener("scroll", soon, { passive: true });
    right.addEventListener("scroll", soon, { passive: true });
    return () => {
      cancelAnimationFrame(pending);
      ro.disconnect();
      root.removeEventListener("scroll", soon);
      right.removeEventListener("scroll", soon);
    };
  }, [post.slug]);

  // the ribbon keeps the place
  const key = "emos.reader." + post.slug;
  useEffect(() => {
    if (!kept) return;
    const host = scroller();
    try {
      const y = Number(localStorage.getItem(key));
      if (host && y > 0 && host.scrollTop === 0) host.scrollTop = y;
    } catch {}
    const keep = () => {
      try {
        localStorage.setItem(key, String(scroller()?.scrollTop ?? 0));
      } catch {}
    };
    host?.addEventListener("scrollend", keep);
    return () => host?.removeEventListener("scrollend", keep);
  }, [kept, key]);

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
  useContextMenu(page, () => ({
    items: [
      ...(post.url ? [{ label: t.shell.context.blogPost, onSelect: () => window.open(post.url, "_blank", "noopener") }] : []),
      { label: w.allPosts, onSelect: () => router.push(back) },
    ],
  }));
  const reply = `${path("/contact")}?${new URLSearchParams({
    subject: fmt(w.writeBackSubject, { title: post.title }),
    body: `${fmt(w.writeBackFirstLine, { title: post.title, url: here })}\n\n`,
  })}`;
  const art = realImage(post) ?? printOf(post);

  return (
    <AppWindow
      app="writing"
      bare
      toolbar={
        <>
          <Link href={back} className="os-bare-word" title={w.shelf}>
            <Chevron back /> <span>{w.shelf}</span>
          </Link>
          <button type="button" onClick={copy} aria-label={w.copyLink} title={w.copyLink}>
            <PixelGlyph cells={G_COPY} size={14} />
          </button>
        </>
      }
    >
      <div className="reading">
        <div className="tome" style={{ "--cloth": clothOf(post), "--read": read / 100 } as React.CSSProperties} key={post.slug}>
          <span className="tome-boards" aria-hidden />
          <span className="tome-edge tome-edge--l" aria-hidden />
          <span className="tome-edge tome-edge--r" aria-hidden />
          <div ref={book} className="tome-pages" data-lenis-prevent>
            <header className="tome-left">
              <div className="tome-art" data-print={!realImage(post) || undefined}>
                {/* a print of ours, or the post's own picture from the blog */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={art} alt="" decoding="async" />
              </div>
              <p className="tome-meta">
                {tag && <span>{tag.name}</span>}
                <time dateTime={post.published_at}>{dateLong(w, post.published_at)}</time>
                <span>{fmt(w.minRead, { n: Math.max(1, post.reading_time || 1) })}</span>
              </p>
              <h2 id="post-title">{post.title}</h2>
              {post.excerpt && <p className="tome-dek">{post.excerpt}</p>}
              {sections.length > 1 && (
                <nav aria-label={w.contents}>
                  {sections.map((s, i) => (
                    <button key={i} type="button" aria-current={active === i ? "location" : undefined} onClick={() => s.scrollIntoView({ block: "start", behavior: smooth() })}>
                      {s.textContent}
                    </button>
                  ))}
                </nav>
              )}
              {design(post) === "type" && <Spacing />}
              <p className="tome-by">
                {w.author}
                {post.url && !sample && (
                  <a href={post.url} target="_blank" rel="noopener" aria-label={fmt(w.onBlogLabel, { title: post.title })}>
                    {w.onBlog} <Out />
                  </a>
                )}
                {sample && <span>{w.sampleBody}</span>}
              </p>
            </header>
            {/* the text scrolls inside the page: the keyboard has to be able to reach it */}
            <article ref={page} className="tome-right" aria-labelledby="post-title" data-slug={post.slug} tabIndex={0}>
              {/* cleaned on the server (src/lib/postHtml.ts): an allowlist, no scripts or handlers */}
              <div ref={prose} className="app-writing-prose tome-prose" dangerouslySetInnerHTML={{ __html: html }} />
              <div className="tome-end">
                <Link href={reply} className="tome-reply">
                  {w.writeBackCta}
                </Link>
                <span>{w.writeBackBody}</span>
              </div>
              {(newer || older) && (
                <nav className="tome-turns" aria-label={`${w.newer} / ${w.older}`}>
                  {[
                    { p: newer, k: w.newer },
                    { p: older, k: w.older },
                  ].map(({ p, k }) =>
                    p ? (
                      <Link key={k} href={path(`/blog/${p.slug}`)} onClick={() => blip("page")}>
                        <span>{k}</span>
                        {p.title}
                      </Link>
                    ) : (
                      <span key={k} />
                    )
                  )}
                </nav>
              )}
              <Letters />
            </article>
          </div>
          <button type="button" className="tome-ribbon" aria-pressed={kept} aria-label={w.keep} title={w.keep} onClick={() => (toggle(post.slug), blip(kept ? "off" : "on"))} />
          <span className="tome-cover" aria-hidden>
            <span>{tag?.name}</span>
            <strong>{post.title}</strong>
            <i style={{ backgroundImage: `url(${printOf(post)})` }} />
          </span>
        </div>
      </div>
    </AppWindow>
  );
}
