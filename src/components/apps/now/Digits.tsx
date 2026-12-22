/** Time and counts on the receiver, in seven segments: the pixel letters' 2, 5 and 8 are too alike for a clock. */
const ON: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg" };
const BAR: Record<string, string> = {
  a: "M2 .6h5l-1.2 1.6H3.2z",
  g: "M2 8l1-.8h3l1 .8-1 .8H3z",
  d: "M3.2 13.8h2.6L7 15.4H2z",
  f: "M1.2 1.4l1.4 1.4v3.6l-1.4 1z",
  b: "M7.8 1.4v6l-1.4-1V2.8z",
  e: "M1.2 8.6l1.4 1v3.6l-1.4 1.4z",
  c: "M7.8 8.6v6l-1.4-1.4V9.6z",
};
const ALL = Object.values(BAR).join("");

export function Digits({ text, className = "" }: { text: string; className?: string }) {
  let x = 0;
  const cells = [...text].map((ch, i) => {
    const at = x;
    x += ch === ":" || ch === " " ? 4 : ch === "/" ? 9 : 10;
    if (ch === " ") return null;
    if (ch === ":") return <path key={i} d={`M${at + 0.6} 4.4h2v2h-2zM${at + 0.6} 10h2v2h-2z`} />;
    if (ch === "/") return <path key={i} d={`M${at + 6} 1h1.6L${at + 2.6} 15H${at + 1}z`} />;
    return (
      <g key={i} transform={`translate(${at} 0)`}>
        <path d={ALL} opacity="0.11" />
        <path d={[...(ON[ch] ?? "")].map((s) => BAR[s]).join("")} />
      </g>
    );
  });
  return (
    <svg className={`hifi-digits ${className}`} viewBox={`0 0 ${Math.max(1, x - 1)} 16`} fill="currentColor" aria-hidden>
      {cells}
    </svg>
  );
}
