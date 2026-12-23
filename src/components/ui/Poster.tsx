import { fill } from "@/lib/letters";

/** ground and lettering: deep, a little faded, like a wall of old posters */
const INKS = [
  ["#12343b", "#8fd6d0"],
  ["#6f2a24", "#f0c6a2"],
  ["#d8a03a", "#35170f"],
  ["#2b2560", "#c6bbfa"],
  ["#e9dfc9", "#17324d"],
  ["#1f4a35", "#e6d98c"],
] as const;
export const inksOf = (seed: string) => INKS[Array.from(seed).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % INKS.length];

/** What stands in for a picture that doesn't exist: the name itself, drawn as large as the sheet takes. The same name always gets the same sheet. */
export function Poster({ text, w = 150, h = 100, inks = inksOf(text), className }: { text: string; w?: number; h?: number; inks?: readonly [string, string]; className?: string }) {
  const m = Math.min(w, h) * 0.09;
  const lines = fill(text, w - 2 * m, h - 2 * m);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} aria-hidden focusable="false" preserveAspectRatio="xMidYMid slice">
      <rect width={w} height={h} fill={inks[0]} />
      {lines.map((l, i) => (
        <text key={i} x={m} y={m + l.y} fontSize={l.size} textLength={w - 2 * m} lengthAdjust="spacingAndGlyphs" fill={inks[1]} style={{ fontFamily: "var(--font-show)", fontWeight: 800, fontStretch: `${l.stretch}%`, letterSpacing: 0 }}>
          {l.text}
        </text>
      ))}
    </svg>
  );
}
