import "./book.css";
import type { GhostPost } from "@/lib/ghost";
import { clothOf, lettering, printOf } from "./cloth";
import { primaryTag } from "./util";

/**
 * A post's cover on the page: over the photo of the shelf, small beside its
 * title in the list, and in your hands on the way open. The room prints the
 * same one on the real book (cover.ts).
 */
export function Book({ post, band, small }: { post: Pick<GhostPost, "slug" | "title" | "tags">; band?: string; /** too small for words: the cloth and its picture */ small?: boolean }) {
  const { size, lines } = lettering(post.title);
  return (
    <span className="bk" data-small={small || undefined} style={{ "--cloth": clothOf(post), "--size": size } as React.CSSProperties} aria-hidden>
      <span className="bk-topic">{primaryTag(post)?.name}</span>
      <span className="bk-title">
        {lines.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </span>
      {/* a small print of ours, scaled up in whole pixels */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={printOf(post)} alt="" decoding="async" />
      {band && <span className="bk-band">{band}</span>}
    </span>
  );
}

/** a book still to come, in brown paper and string */
export function Parcel({ label }: { label: string }) {
  return (
    <span className="bk bk-parcel" aria-hidden>
      <span className="bk-label">{label}</span>
    </span>
  );
}
