import type { IconId } from "../icons";

// The launcher, title bar and workspace switcher share a two-pixel grid.
// Inherit the foreground so the user's theme and forced colors both work.
const marks: Record<IconId, string> = {
  home: "M3 4H21V16H3ZM8 20H16M12 16V20M7 8H9V10H7Z",
  work: "M3 6V4H10L12 7H21V19H3ZM3 10H21",
  writing: "M5 3H19V21H5ZM9 8H15M9 12H15M9 16H12",
  atlas: "M7 3H17V5H19V7H21V17H19V19H17V21H7V19H5V17H3V7H5V5H7ZM3 12H21M11 3L9 8V16L11 21M13 3L15 8V16L13 21",
  now: "M3 10V14M7.5 6V18M12 3V21M16.5 8V16M21 10V14",
  contact: "M3 5H21V19H3ZM3 6L12 13L21 6",
  terminal: "M4 5L11 12L4 19M13 19H21",
  overview: "M3 4H10V20H3ZM14 4H21V10H14ZM14 14H21V20H14Z",
  admin: "M3 10H21V21H3ZM7 10V5H9V3H15V5H17V10M12 14V17",
  more: "M4 12H5M11.5 12H12.5M19 12H20",
  spotlight: "M7 3H13V5H15V7H17V13H15V15H13V17H7V15H5V13H3V7H5V5H7ZM15 15L21 21",
};

export function DockArt({ app, size }: { app: IconId; size: number }) {
  return (
    <svg aria-hidden className="os-system-glyph" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={app === "more" ? 3 : 1.8} strokeLinecap="square" strokeLinejoin="round">
      <path d={marks[app]} />
    </svg>
  );
}
