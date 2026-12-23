import { STAMP, STAMP_H, STAMP_W } from "./stamp";

/** the stamp in the sheet's corner; its postmark stands beside it once the letter has left (Franked) */
export function Stamp({ children }: { children?: React.ReactNode }) {
  return (
    <span className="tw-stamp" aria-hidden>
      <svg viewBox={`0 0 ${STAMP_W} ${STAMP_H}`} shapeRendering="crispEdges">
        {STAMP.map(([x, y, w, h, c], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} fill={c} />
        ))}
      </svg>
      {children}
    </span>
  );
}
