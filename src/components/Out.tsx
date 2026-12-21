/** Shared window controls. They inherit the foreground and never depend on glyph coverage. */
export function Out() {
  return (
    <svg
      aria-hidden
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6.5 3.5H3v9.5h9.5V9.5M9 3h4v4M13 3 7 9" />
    </svg>
  );
}

export function Chevron({ back = false }: { back?: boolean }) {
  return (
    <svg
      className="os-chevron"
      aria-hidden
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={back ? "M10 3.5 5.5 8l4.5 4.5" : "M6 3.5 10.5 8 6 12.5"} />
    </svg>
  );
}

export function Expand({ restore = false }: { restore?: boolean }) {
  return (
    <svg
      aria-hidden
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={
          restore
            ? "M2 5.5h3.5V2m5 0v3.5H14m0 5h-3.5V14m-5 0v-3.5H2"
            : "M2 5.5V2h3.5m5 0H14v3.5m0 5V14h-3.5m-5 0H2v-3.5"
        }
      />
    </svg>
  );
}

export function Bookmark({ saved }: { saved: boolean }) {
  return (
    <svg
      aria-hidden
      width="16"
      height="16"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinejoin="round"
      fill={saved ? "currentColor" : "none"}
    >
      <path d="M4 2h8v12L8 11l-4 3Z" />
    </svg>
  );
}
