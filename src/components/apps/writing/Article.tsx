"use client";
import { Bookmark, Chevron, Out } from "@/components/Out";

import "./writing.css";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GhostPost } from "@/lib/ghost";
import { SITE_URL } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { useSound } from "@/lib/sound";
import { useToast } from "@/components/Toasts";
import { PixelGlyph } from "@/components/glyphs";
import { AppWindow } from "@/components/os/AppWindow";
import { useContextMenu } from "@/components/os/context/ContextMenu";
import { useBookmarks } from "./bookmarks";
import { Plate } from "./Volumes";

import { Letters } from "./Letters";
import { Reader, type Neighbour } from "./Reader";
import { useClassic } from "../home/deskMode";
import { G_COPY } from "./glyphs";
import { dateLong, fmt, primaryTag } from "./util";

type Props = { post: GhostPost; html: string; newer: Neighbour; older: Neighbour; sample: boolean };

/** In the room a post is a book you hold; the classic desktop keeps its window. */
export function Article(props: Props) {
  return useClassic() ? <ArticleWindow {...props} /> : <Reader key={props.post.slug} {...props} />;
}

/**
 * A post read in full, in the Writing window: its facing page, the post as
 * Elliot wrote it (from the blog, cleaned on the server), then a way to
 * answer (Write back opens Mail with the subject filled), the next and
 * previous posts, and the newsletter. The blog stays one link away.
 */
function ArticleWindow({ post, html, newer, older, sample }: Props) {
  const { saved, toggle } = useBookmarks();
  const { t, path, lang } = useI18n();
  const w = t.writing;
  const { blip } = useSound();
  const { notify } = useToast();
  const tag = primaryTag(post);
  const here = `${SITE_URL}${path(`/blog/${post.slug}`)}`;
  const back = path("/blog");

  const [plain, setPlain] = useState(false);
  const proseRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = proseRef.current?.closest<HTMLElement>(".os-win-main");
    if (!host) return;
    const key = "emos.reader." + post.slug;
    try {
      const y = Number(localStorage.getItem(key));
      if (y > 0 && saved.includes(post.slug)) host.scrollTop = y;
    } catch {}
    const store = () => {
      try {
        if (saved.includes(post.slug)) localStorage.setItem(key, String(host.scrollTop));
        else localStorage.removeItem(key);
      } catch {}
    };
    host.addEventListener("scrollend", store);
    return () => host.removeEventListener("scrollend", store);
  }, [post.slug, saved]);
  const subject = fmt(w.writeBackSubject, { title: post.title });
  const reply = `${path("/contact")}?${new URLSearchParams({
    subject,
    body: `${fmt(w.writeBackFirstLine, { title: post.title, url: here })}\n\n`,
  })}`;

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

  // right-click in a post: the blog's page, back to the list (its link is the window's)
  const articleRef = useRef<HTMLElement>(null);
  const router = useRouter();
  useContextMenu(articleRef, () => ({
    items: [
      ...(post.url
        ? [{ label: t.shell.context.blogPost, onSelect: () => window.open(post.url, "_blank", "noopener") }]
        : []),
      { label: w.allPosts, onSelect: () => router.push(back) },
    ],
  }));

  return (
    <AppWindow
      app="writing"
      toolbar={
        <>
          <Link className="studio-btn" href={back}>
            <Chevron back /> {lang === "fr" ? "Livres" : "Shelf"}
          </Link>
          <button
            className="studio-btn"
            onClick={() => toggle(post.slug)}
            aria-pressed={saved.includes(post.slug)}
          >
            <Bookmark saved={saved.includes(post.slug)} />{" "}
            <span>
              {saved.includes(post.slug)
                ? lang === "fr"
                  ? "Enregistré"
                  : "Saved"
                : lang === "fr"
                  ? "Favori"
                  : "Save"}
            </span>
          </button>
          <button
            type="button"
            className="studio-btn"
            onClick={() => setPlain(!plain)}
            aria-pressed={plain}
            aria-label={lang === "fr" ? "Texte seul" : "Text only"}
            title={lang === "fr" ? "Texte seul" : "Text only"}
          >
            Aa
          </button>
          <button
            type="button"
            className="studio-btn"
            onClick={copy}
            aria-label={w.copyLink}
            title={w.copyLink}
          >
            <PixelGlyph cells={G_COPY} size={14} />
          </button>
        </>
      }
      path={[{ label: "writing", href: back }, { label: post.slug }]}
    >
      <div className="open-volume" data-plain={plain}>
        {!plain && <Plate key={post.slug} post={post} prose={proseRef} />}
        <article
          ref={articleRef}
          className="app-writing-article"
          aria-labelledby="post-title"
          data-slug={post.slug}
        >
          <header className="app-writing-article-head journal-story">
            <div>
              <p className="app-writing-meta tabular">
                {tag && <span className="app-writing-tag">{tag.name}</span>}
                <time dateTime={post.published_at}>{dateLong(w, post.published_at)}</time>
                <span aria-hidden>·</span>
                <span>{fmt(w.minRead, { n: Math.max(1, post.reading_time || 1) })}</span>
              </p>
              <h2 id="post-title" className="app-writing-title">
                {post.title}
              </h2>
              {post.excerpt && <p className="app-writing-dek">{post.excerpt}</p>}
              <p className="app-writing-article-by">
                <span className="app-writing-author-name">{w.author}</span>
                {post.url && !sample && (
                  <a
                    href={post.url}
                    target="_blank"
                    rel="noopener"
                    className="app-writing-article-blog"
                    aria-label={fmt(w.onBlogLabel, { title: post.title })}
                  >
                    {w.onBlog}{" "}
                    <span aria-hidden>
                      <Out />
                    </span>
                  </a>
                )}
              </p>
              {sample && <p className="app-writing-article-sample">{w.sampleBody}</p>}
            </div>
          </header>

          <div className="app-writing-body">
            {/* cleaned on the server (src/lib/postHtml.ts): an allowlist, no scripts or handlers */}
            <div ref={proseRef} className="app-writing-prose" dangerouslySetInnerHTML={{ __html: html }} />

            <div className="reader-reply">
              <Link href={reply} className="app-writing-writeback-cta">
                {w.writeBackCta}
              </Link>
              <span>{w.writeBackBody}</span>
            </div>

            {(newer || older) && (
              <nav className="app-writing-article-turns" aria-label={`${w.newer} / ${w.older}`}>
                {newer ? (
                  <Link
                    href={path(`/blog/${newer.slug}`)}
                    onClick={() => blip("page")}
                    className="app-writing-article-turn"
                    data-side="newer"
                  >
                    <span className="app-writing-article-turn-k">{w.newer}</span>
                    <span className="app-writing-article-turn-t">{newer.title}</span>
                  </Link>
                ) : (
                  <span />
                )}
                {older && (
                  <Link
                    href={path(`/blog/${older.slug}`)}
                    onClick={() => blip("page")}
                    className="app-writing-article-turn"
                    data-side="older"
                  >
                    <span className="app-writing-article-turn-k">{w.older}</span>
                    <span className="app-writing-article-turn-t">{older.title}</span>
                  </Link>
                )}
              </nav>
            )}

            <Letters />
          </div>
        </article>
      </div>
    </AppWindow>
  );
}
