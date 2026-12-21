const glyphs = {
  close: "M1 1h2v2H1zM3 3h2v2H3zM5 5h2v2H5zM7 7h2v2H7zM9 9h2v2H9zM9 1h2v2H9zM7 3h2v2H7zM3 7h2v2H3zM1 9h2v2H1z",
  min: "M1 9h10v2H1z",
  max: "M1 1h10v10H1zM2 4v6h8V4z",
  unmax: "M3 0H12V9H10V8H11V2H4V3H3zM0 4H9V12H0zM1 6V11H8V6z",
};
export function WinIcon({ kind }: { kind: keyof typeof glyphs }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="currentColor"
      fillRule="evenodd"
      shapeRendering="crispEdges"
      aria-hidden
    >
      <path d={glyphs[kind]} />
    </svg>
  );
}
