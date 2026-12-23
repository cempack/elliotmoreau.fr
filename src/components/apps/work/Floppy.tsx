import type { RepoInfo } from "@/lib/github";
import { titleOf } from "./kind";
import { colour } from "./skyline";

/** a disk's face, as the screen draws it */
export function Floppy({ repo, note, about }: { repo: RepoInfo; note?: string; about?: string }) {
  return (
    <span className="floppy" style={{ "--disk": colour(repo.language) } as React.CSSProperties}>
      <span className="floppy-label">
        <strong>{titleOf(repo)}</strong>
        {about && <span>{about}</span>}
        {note && <small>{note}</small>}
      </span>
      <i className="floppy-shutter" />
    </span>
  );
}
