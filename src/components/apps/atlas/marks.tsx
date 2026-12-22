/** The marks on Atlas's keys, drawn on the same small grid as the site's other pixels. */
const mark = (d: string, n = 12) => (
  <svg width={n * 1.5} height={n * 1.5} viewBox={`0 0 ${n} ${n}`} fill="currentColor" shapeRendering="crispEdges" aria-hidden>
    <path d={d} />
  </svg>
);
export const Plus = () => mark("M5 2h2v3h3v2H7v3H5V7H2V5h3z");
export const Minus = () => mark("M2 5h8v2H2z");
/** four corners: all of it; with a dot: back to the place */
export const Whole = ({ back = false }: { back?: boolean }) => mark(back ? "M1 1h3v1H2v2H1zM8 1h3v3h-1V2H8zM1 8h1v2h2v1H1zM10 8h1v3H8v-1h2zM5 4h2v1h1v2H7v1H5V7H4V5h1z" : "M1 1h4v2H3v2H1zM7 1h4v4H9V3H7zM1 7h2v2h2v2H1zM9 7h2v4H7V9h2z");
export const Back = () => mark("M7 1h2v2H7v2H5v2h2v2h2v2H7V9H5V7H3V5h2V3h2z");
export const On = () => mark("M3 1h2v2h2v2h2v2H7v2H5v2H3V9h2V7h2V5H5V3H3z");
export const List = () => mark("M1 2h2v2H1zM4 2h7v2H4zM1 5h2v2H1zM4 5h7v2H4zM1 8h2v2H1zM4 8h7v2H4z");
export const Thread = () => mark("M1 8h3v3H1zM8 1h3v3H8zM4 8h1V7h1V6h1V5h1V4h1v1H8v1H7v1H6v1H5v1H4z");
