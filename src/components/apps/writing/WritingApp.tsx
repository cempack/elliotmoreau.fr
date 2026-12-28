"use client";

import "./writing.css";
import type { Post } from "@/lib/posts";
import { Library } from "./Library";

/** Blog: the bookcase itself. */
export function WritingApp({ catalog }: { catalog: Post[] | null }) {
  return <Library catalog={catalog} />;
}
