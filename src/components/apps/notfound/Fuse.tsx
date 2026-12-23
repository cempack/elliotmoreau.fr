import type { ReactNode } from "react";
import { STAMP } from "@/components/apps/contact/stamp";

/** Poupie, off her stamp */
const POUPIE = STAMP.slice(STAMP.findIndex((p) => p[4] === "#ffc531") + 1);

/**
 * Something broke: Poupie has the cable in her mouth, in two pieces, and
 * what to do about it. It is all here, drawing and styles, and asks for
 * nothing: no stylesheet, no picture, no font, no context. error.tsx puts it
 * inside the room; global-error.tsx has nothing else left to show.
 */
export function Fuse({ title, body, children, alert }: { title: ReactNode; body: ReactNode; children: ReactNode; /** it opened over a page someone was using */ alert?: boolean }) {
  return (
    <div className="fuse" role={alert ? "alertdialog" : undefined} aria-labelledby="fuse-title" aria-describedby="fuse-body">
      <style>{CSS}</style>
      <svg viewBox="-11 6 48 15" shapeRendering="crispEdges" aria-hidden>
        {/* the cable, and where it used to be one */}
        <path d="M-11 19h6v-1h5v-1h4v1h-3v1h-5v1h-7zM37 19h-6v-1h-5v-1h-4v1h3v1h5v1h7z" fill="#0a1f4d" />
        {POUPIE.map(([x, y, w, h, c], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} fill={c} />
        ))}
        <path d="M8 17h3v1h-3zM15 17h3v1h-3z" fill="#0a1f4d" />
        <path className="fuse-spark" d="M5 14h1v1h-1zM3 15h1v1h-1zM5 20h1v1h-1zM20 14h1v1h-1zM22 15h1v1h-1zM20 20h1v1h-1z" fill="#b3261e" />
      </svg>
      <h1 id="fuse-title">{title}</h1>
      <p id="fuse-body">{body}</p>
      <div className="fuse-keys">{children}</div>
    </div>
  );
}

const CSS = `
html:has(.fuse){scrollbar-gutter:auto}
.fuse{box-sizing:border-box;width:min(440px,calc(100% - 24px));margin:auto;padding:30px 30px 28px;overflow:hidden;border-radius:26px;color:#0a1f4d;background:#ffc531;
font:500 17px/1.4 var(--font-show,system-ui),system-ui,sans-serif;-webkit-text-size-adjust:100%}
.fuse svg{display:block;width:calc(100% + 60px);height:auto;margin:0 -30px 26px}
.fuse h1{margin:0;font-family:inherit;font-size:32px;font-weight:700;line-height:1;letter-spacing:-.025em;text-wrap:balance}
.fuse p{margin:12px 0 0;text-wrap:pretty}
.fuse-keys{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}
.fuse-keys>*{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 20px;border:0;border-radius:99px;
color:#0a1f4d;background:none;box-shadow:inset 0 0 0 2px currentColor;font:inherit;font-weight:650;font-size:16px;text-decoration:none;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.fuse-keys>:first-child{color:#fffdf8;background:#0a1f4d;box-shadow:none}
.fuse-keys>:active{transform:scale(.96)}
.fuse-keys>:focus-visible{outline:3px solid #0a1f4d;outline-offset:3px}
@media (prefers-reduced-motion:no-preference){.fuse-spark{animation:fuse-spark 1.7s steps(1) infinite}@keyframes fuse-spark{0%,8%,20%{opacity:1}4%,14%,30%{opacity:0}}}
@media (max-height:500px){.fuse{width:min(640px,calc(100% - 32px));padding:18px 24px}.fuse svg{width:200px;margin:0 0 12px -24px}}
`;
