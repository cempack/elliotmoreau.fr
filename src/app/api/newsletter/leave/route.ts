import { removeReader } from "@/server/blog/readers";
import { TOKEN_RE } from "@/server/mail/crypto";

/**
 * /api/newsletter/leave?t=<token>: the way out, at the foot of every email.
 * Opening it only shows the button (mail scanners open every link); the
 * button, or a mail app's own Unsubscribe (RFC 8058), is a POST and does it.
 */
const page = (body: string) =>
  new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>elliotmoreau.fr</title>
<style>body{display:grid;place-content:center;justify-items:center;gap:20px;min-height:90vh;margin:0;padding:24px;font:600 20px/1.4 system-ui,sans-serif;text-align:center;color:#0a1f4d;background:#fffdf8}p{margin:0}button{padding:14px 26px;border:0;border-radius:99px;font:inherit;color:inherit;background:#ffc531;cursor:pointer}a{color:inherit}</style>${body}</html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } }
  );

export function GET() {
  return page(`<p>Stop getting new posts by email?<br><span lang="fr">Ne plus recevoir les articles par e-mail ?</span></p><form method="post"><button>Unsubscribe / Me désinscrire</button></form>`);
}

export function POST(req: Request) {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  if (TOKEN_RE.test(token)) removeReader(token);
  return page(`<p>Done, no more emails.<br><span lang="fr">C’est fait, plus d’e-mails.</span></p><a href="/blog">elliotmoreau.fr/blog</a>`);
}
