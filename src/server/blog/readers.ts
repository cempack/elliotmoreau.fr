import "server-only";
import { db, nowIso } from "../db";
import { env } from "../env";
import { newToken } from "../mail/crypto";
import { canSend, deliver } from "../mail/transport";
import { readingMinutes } from "@/lib/posts";
import { postText } from "@/lib/postHtml";
import { getEntry } from "./index";

/**
 * Who asked for the next post by email, and sending it to them. A post is
 * sent when Elliot says so, never by publishing alone; one message each, in
 * the background, one at a time (it leaves through his own mailbox).
 */

type Lang = "en" | "fr";
type Reader = { email: string; token: string; lang: Lang };

/** false when the address is on the list already */
export const addReader = (email: string, lang: Lang, at = nowIso()): boolean =>
  db().prepare(`INSERT OR IGNORE INTO blog_readers (email, token, lang, created_at) VALUES (?, ?, ?, ?)`).run(email, newToken(), lang, at).changes > 0;

export const removeReader = (token: string) => db().prepare(`DELETE FROM blog_readers WHERE token = ?`).run(token).changes > 0;

export const countReaders = () => (db().prepare(`SELECT count(*) n FROM blog_readers`).get() as { n: number }).n;

const PAUSE = 1500;
const g = globalThis as unknown as { __emosBlogSending?: boolean };

/** start sending a published post to everyone it hasn't reached; false when it can't be sent */
export function sendToReaders(id: string): boolean {
  const post = getEntry(id);
  if (!post?.publishedAt || !canSend() || g.__emosBlogSending) return false;
  const since = post.mailedAt ?? nowIso();
  db().prepare(`UPDATE blog_posts SET mailed_at = ? WHERE id = ?`).run(since, id);
  g.__emosBlogSending = true;
  void run(id, since)
    .catch((err) => console.error("[blog] sending stopped:", err))
    .finally(() => (g.__emosBlogSending = false));
  return true;
}

async function run(id: string, since: string) {
  const left = db().prepare(`SELECT email, token, lang FROM blog_readers WHERE last_post IS NOT ? AND created_at < ?`).all(id, since) as Reader[];
  let failed = 0;
  for (const [i, r] of left.entries()) {
    if (i) await new Promise((done) => setTimeout(done, PAUSE));
    const post = getEntry(id);
    // taken down, or this reader left, since it started
    if (!post?.publishedAt) return;
    if (!db().prepare(`SELECT 1 FROM blog_readers WHERE email = ?`).get(r.email)) continue;
    const sent = await deliver(letter(post.doc.title, post.doc.html, post.doc.excerpt, post.slug, r));
    if (sent.ok) {
      failed = 0;
      db().prepare(`UPDATE blog_readers SET last_post = ? WHERE email = ?`).run(id, r.email);
    } else if (++failed === 3) return; // the mailbox is refusing: the admin offers to go on later
  }
}

function letter(title: string, html: string, excerpt: string, slug: string, r: Reader) {
  const fr = r.lang === "fr";
  const base = `${env.siteUrl}${fr ? "/fr" : ""}`;
  const leave = `${env.siteUrl}/api/newsletter/leave?t=${r.token}`;
  return {
    from: { name: "Elliot Moreau", address: env.mailFrom },
    to: r.email,
    subject: title,
    headers: { "List-Unsubscribe": `<${leave}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    text: [
      excerpt || postText(html, 300),
      "",
      `${fr ? "Lire" : "Read it"} (${readingMinutes(html)} min): ${base}/blog/${slug}`,
      "",
      "-- ",
      "Elliot Moreau · elliotmoreau.fr",
      `${fr ? "Ne plus recevoir les articles" : "Unsubscribe"}: ${leave}`,
    ].join("\n"),
  };
}
