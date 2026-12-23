// One unit per pixel. Asleep on the shelf; a hand near him and he looks up.
export function Terrier() {
  const ink = "#271b24",
    cream = "#fff6dc",
    shadow = "#cea998",
    tan = "#d67c34",
    brown = "#864124";
  return (
    <span className="shelf-dog" aria-hidden>
      <svg viewBox="0 0 42 24" fill={ink} shapeRendering="crispEdges">
        <g className="terrier-sprite">
          <g className="terrier-rump">
            <g className="terrier-tail">
              <path d="M32 13h3v-1h1v-1h1V9h1V6h3v6h-1v2h-1v1h-1v1h-2v1h-4z" />
              <path fill={cream} d="M33 14h3v-1h1v-1h1v-2h1V7h1v5h-1v2h-1v1h-2v1h-3z" />
              <path fill={tan} d="M33 14h3v-1h1v2h-1v1h-3z" />
            </g>
          </g>
          <g className="terrier-rest">
            <path d="M5 22v-2h1v-1h6v-6h5v-2h4v-1h10v1h3v1h1v1h1v2h1v5h-1v1h-2v1h-9v-1h-7v1h-5v1H6v-1z" />
            <path fill={cream} d="M6 22v-2h8v-6h4v-2h4v-1h9v1h3v1h1v2h1v5h-3v1h-7v-1h-9v1h-5v1z" />
            <path fill={tan} d="M26 11h5v1h3v1h1v2h1v3h-2v-2h-3v-1h-3v-1h-2z" />
            <path fill={brown} d="M32 12h2v1h1v2h-2v-1h-1z" />
            <path
              fill={shadow}
              d="M15 16h6v2h2v1h5v-2h2v-1h3v1h-2v1h-2v2h-3v1h-1v-1h-8v1h-5v1H7v-1h7v-1h3v-1h-2zM34 18h2v2h-3v1h-6v-1h6v-1h1z"
            />
            <path d="M24 21v-2h1v-1h3v1h-2v2zM9 22v-1h1v1zM14 21v-1h1v1z" />
            <path fill="#ad3028" d="M16 11h4v6h-2v2h-3z" />
            <path fill="#fc5842" d="M18 11h2v4h-1v2h-2z" />
            <path fill="#ffcb52" d="M17 17h2v2h-2z" />
          </g>
          <g className="terrier-head">
            <path d="M1 14h1v-1h4v-1h1V9h1V6h1V5h2V4h6v1h3v1h2v2h1v4h-1v2h-2v1h-2v2h-2v1h-4v1H4v-1H2v-1H1z" />
            <path fill={cream} d="M3 14h4v-1h1V9h1V6h3V5h5v1h3v1h1v5h-2v2h-2v2h-2v1h-4v1H5v-1H3z" />
            <path fill={shadow} d="M4 17h6v-1h2v1h-1v1H5zM13 16h2v-1h2v-2h2v1h-1v2h-2v1h-3z" />
            <path fill={tan} d="M9 6h2v3H9v2H8V8h1zM13 5h4v1h2v3h-1v5h-2v1h-3v-1h-2v-2h-1V9h2V8h1z" />
            <path fill="#f3a448" d="M13 5h4v1h-2v1h-2zM11 9h3v1h-3z" />
            <path d="M16 7h1v2h1v2h1v2h2v1h-1v1h-2v-1h-1v-3h-1z" />
            <path fill={brown} d="M17 7h4v1h1v4h-1v1h-2v-2h-1V9h-1z" />
            <path fill={tan} d="M17 6h3v1h1v1h1v1h-2V8h-3z" />
            <path d="M1 14h4v2H4v1H2v-1H1zM8 16h2v1H8z" />
            <path fill="#907780" d="M2 14h2v1H2z" />
            <path className="terrier-nap" d="M10 11h1v1h3v1h-4z" />
            <g className="terrier-eye">
              <path d="M10 10h3v4h-3z" />
              <path fill="white" d="M10 10h1v1h-1z" />
            </g>
          </g>
        </g>
      </svg>
    </span>
  );
}
