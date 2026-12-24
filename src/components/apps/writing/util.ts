import type { Post } from "@/lib/posts";
import type { Dict } from "@/i18n";

export type WritingDict = Dict["writing"];

export const RSS_URL = "/rss.xml";

/** "{n} posts" style templates. */
export function fmt(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

/* Dates are formatted by hand from numeric Toulouse-time parts: numeric
   Intl output is stable across ICU builds, month names are not, and the
   server and the browser must print the same thing. */
const PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function parisDate(iso: string) {
  const parts = PARTS.formatToParts(new Date(iso));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { y: get("year"), m: get("month") - 1, d: get("day") };
}

export function dateLong(t: WritingDict, iso: string) {
  const { y, m, d } = parisDate(iso);
  return fmt(t.dateLong, { d, m: t.months[m], y });
}

export function realImage(p: Pick<Post, "feature_image">) {
  return p.feature_image || null;
}

export function primaryTag(p: Pick<Post, "tags">) {
  return (p.tags ?? []).find((tag) => tag?.slug && !tag.slug.startsWith("hash-")) ?? null;
}
