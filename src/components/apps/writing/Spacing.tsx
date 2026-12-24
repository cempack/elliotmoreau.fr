"use client";

import "./spacing.css";
import { useState } from "react";
import { useI18n } from "@/i18n/client";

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
