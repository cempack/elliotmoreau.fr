"use client";

import { useState } from "react";
import { markAt } from "./postmark";

/** the postmark on a letter that has left: today, now, in Toulouse */
export function Franked() {
  const [m] = useState(() => markAt(new Date()));
  return (
    <svg className="tw-mark" viewBox="0 0 196 104" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="4">
        <circle cx="52" cy="52" r="48" />
        {[24, 38, 52, 66, 80].map((y) => (
          <path key={y} d={`M${y === 24 || y === 80 ? 95 : 104} ${y}q11 -8 22 0t22 0t22 0t22 0`} />
        ))}
      </g>
      <g fill="currentColor" textAnchor="middle">
        <text x="52" y="50" fontSize="26">
          {m.dd}.{m.mo}
        </text>
        <text x="52" y="73" fontSize="20">
          {m.hh}:{m.mi}
        </text>
      </g>
    </svg>
  );
}
