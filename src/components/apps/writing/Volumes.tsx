"use client";
import { useEffect, useState, type RefObject } from "react";
import { useI18n } from "@/i18n/client";
import type { GhostPost } from "@/lib/ghost";
import { Cover, design } from "./Cover";
import "./volumes.css";

export function useBookmarks() {
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem("emos.books") ?? "[]");
      if (Array.isArray(list)) queueMicrotask(() => setSaved(list));
    } catch {}
  }, []);
  return {
    saved,
    toggle: (slug: string) => {
      const next = saved.includes(slug) ? saved.filter((s) => s !== slug) : [...saved, slug];
      setSaved(next);
      try {
        localStorage.setItem("emos.books", JSON.stringify(next));
      } catch {}
    },
  };
}
function Glyphs({ gap }: { gap: number }) {
  const letters = [
    ["000", "111", "101", "110", "111"],
    ["00000", "11111", "10101", "10101", "10101"],
    ["111", "101", "101", "101", "111"],
    ["111", "100", "111", "001", "111"],
  ];
  return (
    <svg viewBox={`-1 -1 ${16 + 3 * gap} 7`} aria-label="emOS" role="img">
      {letters.map((letter, l) => (
        <g key={l} transform={`translate(${[0, 3, 8, 11][l] + l * gap} 0)`}>
          {letter.map((row, y) =>
            row
              .split("")
              .map(
                (v, x) =>
                  v === "1" && (
                    <rect key={x + y * 5} x={x} y={y} width=".98" height=".98" fill="currentColor" />
                  ),
              ),
          )}
        </g>
      ))}
    </svg>
  );
}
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
/** the word the post on pixel fonts takes apart: its letters, as far from each other as you like */
export function Spacing() {
  const fr = useI18n().lang === "fr";
  const [gap, setGap] = useState(1);
  return (
    <label className="spacing-sample">
      <Glyphs gap={gap} />
      <span>
        {fr ? "Espacement" : "Letter spacing"} <output>{gap} px</output>
      </span>
      <input type="range" min="0" max="4" value={gap} onChange={(e) => setGap(+e.target.value)} />
    </label>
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
