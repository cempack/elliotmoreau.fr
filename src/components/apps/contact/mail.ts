/**
 * Plain helpers for the Mail app: the mailto link, the draft kept in this
 * browser, the letter's pixel "text lines", copying, and launching the
 * viewer's mail app.
 */

export type Draft = { subject: string; body: string };

const DRAFT_KEY = "em-mail-draft";

export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Draft>;
    if (typeof v.subject !== "string" || typeof v.body !== "string") return null;
    return { subject: v.subject, body: v.body };
  } catch {
    return null;
  }
}

export function saveDraft(d: Draft) {
  try {
    if (!d.subject.trim() && !d.body.trim()) localStorage.removeItem(DRAFT_KEY);
    else localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
  } catch {}
  // the desktop shows a waiting draft as a file
  window.dispatchEvent(new Event(DRAFT_EVENT));
}

export const DRAFT_EVENT = "em-draft";


/** Who the letter is from (sending from the site): remembered in this browser for the next one. */
export type From = { email: string; name: string };

const FROM_KEY = "em-mail-from";

export function loadFrom(): From | null {
  try {
    const raw = localStorage.getItem(FROM_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<From>;
    if (typeof v.email !== "string" || typeof v.name !== "string") return null;
    return { email: v.email, name: v.name };
  } catch {
    return null;
  }
}

export function saveFrom(f: From) {
  try {
    if (!f.email.trim() && !f.name.trim()) localStorage.removeItem(FROM_KEY);
    else localStorage.setItem(FROM_KEY, JSON.stringify(f));
  } catch {}
}

/** the same check the server makes (one @, a dotted domain, no spaces or separators) */
export const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"'_]+\.[^\s@<>()[\]\\,;:"'_]{2,}$/;

/** the longest letter the site sends (characters) */
export const LETTER_MAX = 10_000;

export function wordCount(text: string) {
  const m = text.trim().match(/\S+/g);
  return m ? m.length : 0;
}

/** "{n} word" / "{n} words" by the language's own plural rule (French: 0 and 1 are singular). */
export function plural(lang: string, n: number, one: string, other: string) {
  const rule = new Intl.PluralRules(lang === "fr" ? "fr" : "en").select(n);
  return fill(rule === "one" ? one : other, { n });
}


/** Fill a {placeholder} template. */
export function fill(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}
