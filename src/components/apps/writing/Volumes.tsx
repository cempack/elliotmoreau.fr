"use client";
import { useEffect, useState, type RefObject } from "react";
import { useI18n } from "@/i18n/client";
import type { GhostPost } from "@/lib/ghost";
import { Cover, design } from "./Cover";
import { Spacing } from "./Spacing";
import "./volumes.css";

export function Volume({ post }: { post: GhostPost }) {
  return (
    <>
      <span className="backbone" aria-hidden />
      <span className="cover">
        <small>
          {post.tags[0]?.name || "emOS"} <span>{Math.max(1, post.reading_time || 1)} min</span>
        </small>
        <strong
          title={post.title}
          style={{
            fontSize: post.title.length > 70 ? "7.4cqw" : post.title.length > 48 ? "8.6cqw" : undefined,
          }}
        >
          {post.title}
        </strong>
        <Cover post={post} />
      </span>
    </>
  );
}
export function Plate({ post, prose }: { post: GhostPost; prose: RefObject<HTMLDivElement | null> }) {
  const { lang } = useI18n(),
    fr = lang === "fr";
  const [sections, setSections] = useState<HTMLElement[]>([]);
  const [active, highlight] = useState(-1);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const body = prose.current,
      host = body?.closest<HTMLElement>(".os-win-main");
    if (!body || !host) return;
    const headings = Array.from(body.querySelectorAll<HTMLElement>("h2,h3")).filter((el) =>
      el.textContent?.trim(),
    );
    queueMicrotask(() => setSections(headings));
    const read = () => {
      const top = host.getBoundingClientRect().top;
      const y = top + host.clientHeight * 0.45;
      highlight(headings.findLastIndex((el) => el.getBoundingClientRect().top <= top + 80));
      setProgress(
        Math.max(
          0,
          Math.min(
            100,
            Math.round(((y - body.getBoundingClientRect().top) / Math.max(1, body.offsetHeight)) * 100),
          ),
        ),
      );
    };
    let pending = 0;
    const schedule = () => {
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        read();
      });
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(body);
    observer.observe(host);
    host.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("scroll", schedule, { passive: true });
    return () => {
      cancelAnimationFrame(pending);
      observer.disconnect();
      host.removeEventListener("scroll", schedule);
      window.removeEventListener("scroll", schedule);
    };
  }, [prose]);
  return (
    <aside className="story-plate">
      <Cover post={post} />
      <div className="reading-position">
        <progress max={100} value={progress} aria-label={fr ? "Progression" : "Reading progress"} />
        <span>{progress}%</span>
      </div>
      {sections.length > 0 && (
        <nav aria-label={fr ? "Sommaire" : "Contents"}>
          {sections.map((section, i) => (
            <button
              type="button"
              key={i}
              aria-current={active === i ? "location" : undefined}
              onClick={() =>
                section.scrollIntoView({
                  block: "start",
                  behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
                })
              }
            >
              {section.textContent}
            </button>
          ))}
        </nav>
      )}
      {design(post) === "type" && <Spacing />}
    </aside>
  );
}
