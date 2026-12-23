import type { ReactNode } from "react";

/**
 * Something broke: a board of fuses, the middle one blown, and what to do
 * about it. It is all here, drawing and styles, and asks for nothing: no
 * stylesheet, no picture, no font, no context. error.tsx puts it inside
 * the room; global-error.tsx has nothing else left to show.
 */
export function Fuse({ title, body, children, alert }: { title: ReactNode; body: ReactNode; children: ReactNode; /** it opened over a page someone was using */ alert?: boolean }) {
  return (
    <div className="fuse" role={alert ? "alertdialog" : undefined} aria-labelledby="fuse-title" aria-describedby="fuse-body">
      <style>{CSS}</style>
      <svg viewBox="0 0 360 116" aria-hidden>
        <defs>
          <linearGradient id="fu-china" x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stopColor="#fffaf0" />
            <stop offset="1" stopColor="#cdb894" />
          </linearGradient>
          <linearGradient id="fu-brass" x1="0" y1="0" x2="0.3" y2="1">
            <stop offset="0" stopColor="#ffe6a6" />
            <stop offset="0.4" stopColor="#d9a94e" />
            <stop offset="1" stopColor="#7d5519" />
          </linearGradient>
          <radialGradient id="fu-soot">
            <stop offset="0.35" stopColor="#170d0e" stopOpacity="0.85" />
            <stop offset="0.7" stopColor="#170d0e" stopOpacity="0.4" />
            <stop offset="1" stopColor="#170d0e" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* the wire in, and out again */}
        <path d="M0 58H360" stroke="#1a1012" strokeWidth="9" />
        <path d="M0 56H360" stroke="#5a4145" strokeWidth="2" />
        {[62, 180, 298].map((x, i) => (
          <g key={x} transform={`translate(${x} 58)`}>
            <circle r="46" cy="4" fill="#1a0f0d" opacity="0.45" />
            <circle r="45" fill="url(#fu-china)" />
            <circle r="35" fill="url(#fu-brass)" />
            <circle r="29" fill="url(#fu-china)" />
            <circle r="17" fill={i === 1 ? "#1b1213" : "#20342c"} stroke="#6d4d1c" strokeWidth="3" />
            {i === 1 ? (
              <>
                {/* burnt: soot round the glass, the wire in two */}
                <ellipse cx="1" cy="-11" rx="33" ry="38" fill="url(#fu-soot)" />
                <circle r="15" fill="#241819" />
                <path d="M-11 5C-8-1-6 1-4 -3M5-5C6 0 9 0 11 5" stroke="#d9a94e" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                <path d="M-3-12 1-4-3 0 3 9" stroke="#fff3d2" strokeWidth="1.2" fill="none" opacity="0.7" />
              </>
            ) : (
              <>
                <path d="M-12 4C-6-7 6-7 12 4" stroke="#ffd98a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                <path d="M-9-8C-6-12-1-13 4-12" stroke="#fff" strokeWidth="2" fill="none" opacity="0.45" strokeLinecap="round" />
              </>
            )}
          </g>
        ))}
      </svg>
      <div className="fuse-note">
        <h1 id="fuse-title">{title}</h1>
        <p id="fuse-body">{body}</p>
        <div className="fuse-keys">{children}</div>
      </div>
    </div>
  );
}

const CSS = `
html:has(.fuse){scrollbar-gutter:auto}
.fuse{box-sizing:border-box;width:min(440px,calc(100% - 24px));margin:auto;padding:22px 16px 16px;border-radius:3px;color:#2e2130;
background:linear-gradient(#b98260,#7a4d35);background:linear-gradient(#c99a72,#7e5138),url(/kit/oak.webp) 0 0/420px;background-blend-mode:multiply;
box-shadow:inset 0 1px 0 rgb(255 226 176/.55),0 1px 1px rgb(24 12 14/.4),0 6px 10px -2px rgb(24 12 14/.4),0 18px 34px -8px rgb(24 12 14/.6);
font:400 16px/1.4 var(--font-type,"Courier Prime"),"Courier New",monospace;-webkit-text-size-adjust:100%}
.fuse svg{display:block;width:100%;height:auto;margin-bottom:18px}
.fuse-note{padding:20px 20px 24px;background:#f8edd3;background:linear-gradient(#fff9eaee,#efdfbdee),url(/kit/paper.webp) 0 0/256px;box-shadow:0 1px 2px rgb(24 12 14/.5)}
.fuse h1{margin:0;font:700 22px/1.25 inherit;font-family:inherit;font-size:22px;font-weight:700;line-height:1.25;text-wrap:balance}
.fuse p{margin:8px 0 0}
.fuse-keys{display:flex;flex-wrap:wrap;gap:14px 12px;margin-top:20px}
.fuse-keys>*{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:2px 18px 0;border:0;border-radius:9px;
color:#2e2130;background:linear-gradient(#fffaf0,#f0e2c4);box-shadow:inset 0 1px 0 rgb(255 255 255/.7),0 0 0 1px rgb(46 33 48/.3),0 4px 0 #b79c72,0 5px 0 rgb(46 33 48/.35),0 9px 12px rgb(24 12 14/.28);
font:inherit;font-weight:700;font-size:16px;text-decoration:none;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.fuse-keys>:first-child{color:#fff6e6;background:linear-gradient(#d65039,#bb3922);box-shadow:inset 0 1px 0 rgb(255 255 255/.4),0 0 0 1px rgb(46 33 48/.35),0 4px 0 #8f2617,0 5px 0 rgb(46 33 48/.35),0 9px 12px rgb(24 12 14/.28)}
.fuse-keys>:active{transform:translateY(3px)}
.fuse-keys>:focus-visible{outline:3px solid #1c6fd1;outline-offset:3px}
@media (max-height:500px){.fuse{display:grid;grid-template-columns:200px 1fr;align-items:center;gap:16px;width:min(680px,calc(100% - 32px));padding:14px}.fuse svg{margin:0}}
`;
