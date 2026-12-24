import "./book.css";
import type { GhostPost } from "@/lib/ghost";
import { STAMP } from "../contact/stamp";
import { clothOf, lettering, printOf } from "./cloth";
import { FACES } from "./cover";

/**
 * A post's cover on the page: over the photo of the shelf, small beside its
 * title in the list, and in your hands on the way open. The room prints the
 * same one on the real book (cover.ts).
 */
export function Book({ post, band, small }: { post: Pick<GhostPost, "slug" | "title" | "tags">; band?: string; /** too small for words: the colour and its picture */ small?: boolean }) {
  const { size, lines } = lettering(post.title);
  return (
    <span className="bk" data-small={small || undefined} style={{ "--cloth": clothOf(post), "--size": size } as React.CSSProperties} aria-hidden>
      <span className="bk-title">
        {lines.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </span>
      {/* a small print of ours, scaled up in whole pixels */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={printOf(post)} alt="" decoding="async" />
      {band && (
        <span className="bk-band" data-long={band.length > 4 || undefined}>
          {band}
        </span>
      )}
    </span>
  );
}

/** a book still to come: a blank cover, and Poupie who waits for it */
export function Blank({ label }: { label: string }) {
  return (
    <span className="bk bk-blank" style={{ "--size": label.includes(" ") ? 76 : Math.min(108, 640 / label.length) } as React.CSSProperties} aria-hidden>
      <span className="bk-title">
        {label.split(" ").map((l) => (
          <span key={l}>{l}</span>
        ))}
      </span>
      <svg viewBox="4 7 18 14" shapeRendering="crispEdges">
        {STAMP.slice(-FACES).map(([x, y, w, h, c], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} fill={c} />
        ))}
      </svg>
    </span>
  );
}
