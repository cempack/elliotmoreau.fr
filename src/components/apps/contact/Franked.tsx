"use client";

import { useId, useState } from "react";
import { markAt } from "./postmark";

/** the postmark on a letter that has left: Toulouse, today, now */
export function Franked() {
  const id = useId();
  const [m] = useState(() => markAt(new Date()));
  return (
    <svg className="tw-mark" viewBox="0 0 210 104" aria-hidden>
      <defs>
        <path id={id} d="M52 52m-37 0a37 37 0 1 1 74 0a37 37 0 1 1 -74 0" />
      </defs>
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="52" cy="52" r="49" />
        <circle cx="52" cy="52" r="30" strokeWidth="1.4" />
        {[24, 38, 52, 66, 80].map((y) => (
          <path key={y} d={`M${y === 24 || y === 80 ? 95 : 104} ${y}q13 -7 26 0t26 0t26 0t26 0`} />
        ))}
      </g>
      <g fill="currentColor">
        <text fontSize="13" letterSpacing="1.2">
          <textPath href={`#${id}`}>TOULOUSE · PAR AVION · 31 ·</textPath>
        </text>
        {/* on three lines, as the post does it: the ring is only so wide */}
        <g textAnchor="middle">
          <text x="52" y="42" fontSize="11">
            {m.hh}:{m.mi}
          </text>
          <text x="52" y="57" fontSize="15.5">
            {m.dd}.{m.mo}
          </text>
          <text x="52" y="70" fontSize="11">
            20{m.yy}
          </text>
        </g>
      </g>
    </svg>
  );
}
