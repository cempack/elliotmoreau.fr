/** Whole pixels at menu size. The small face is drawn on a 16px grid for browser tabs. */
export function DeskMark({ size = 24, small = size < 24 }: { size?: number; small?: boolean }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox={small ? "0 0 16 16" : "0 -1 24 24"}
      shapeRendering="crispEdges"
    >
      {small ? (
        <>
          <path fill="#ba7861" d="M1 2h14v1h1v9h-1v1H9v1h3v2H4v-2h3v-1H1z" />
          <path fill="#ffce91" d="M1 1h12v1h1v10H0V2h1zM6 12h2v2h3v1H3v-1h3z" />
          <path fill="#fff3cd" d="M1 1h12v1H1zM0 2h1v9H0z" />
          <path fill="#231c29" d="M2 2h10v1h1v6h-1v1H2V9H1V3h1z" />
          <path fill="#aeefd2" d="M4 4h1v2H4zM9 4h1v2H9zM4 7h1v1H4zM5 8h4v1H5zM9 7h1v1H9z" />
          <path fill="#985135" d="M10 10h3v1h-3z" />
        </>
      ) : (
        <>
          <path fill="#ba7861" d="M3 2h19v1h1v14h-1v1h-8v2h5v2H5v-2h5v-2H3z" />
          <path fill="#ffce91" d="M2 1h18v1h1v14H2v-1H1V2h1zM9 17h4v2h5v1H5v-1h4z" />
          <path fill="#fff3cd" d="M2 1h18v1H2zM1 2h1v12H1z" />
          <path fill="#231c29" d="M4 3h14v1h1v8h-1v1H4v-1H3V4h1z" />
          <path fill="#aeefd2" d="M7 5h2v3H7zM13 5h2v3h-2zM8 9h1v1h4V9h1v1h-1v1H9v-1H8z" />
          <path fill="#985135" d="M15 14h4v1h-4z" />
        </>
      )}
    </svg>
  );
}
