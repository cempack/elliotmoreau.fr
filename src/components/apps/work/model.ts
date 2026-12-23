import { LANG_COLORS, LANG_FALLBACK } from "@/lib/langColors";

export const langColor = (lang: string) => LANG_COLORS[lang] ?? LANG_FALLBACK;

/** "{n} items" → "6 items" */
export function fmt(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** English: singular for 1. French: singular for 0 and 1. */
export function plural(lang: string, n: number, one: string, other: string) {
  const single = lang === "fr" ? n < 2 : n === 1;
  return fmt(single ? one : other, { n });
}
