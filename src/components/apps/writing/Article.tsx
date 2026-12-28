"use client";

import "./writing.css";
import type { Post } from "@/lib/posts";
import { Reader, type Neighbour } from "./Reader";

type Props = { post: Post; html: string; newer: Neighbour; older: Neighbour; sample: boolean };

/** A post is a book you hold. */
export function Article(props: Props) {
  return <Reader key={props.post.slug} {...props} />;
}
