"use client";

import { useEffect, useState } from "react";
import type { BlogDoc, BlogEntry } from "@/lib/blog";
import { rpc, type Fail } from "../api";
import { useUnsaved } from "../route";

const PAUSE = 900;
const RETRY = 5000;

type State = "saved" | "saving" | "waiting";
type Tell = { state?: State; refused?: Fail | null };

/** saves one at a time, always the latest text; what's typed during a save goes in the next one */
class Keeper {
  latest: BlogDoc;
  rev: number;
  private tell: (t: Tell) => void = () => {};
  private kept: BlogDoc;
  private timer = 0;
  private running: Promise<boolean> | null = null;
  /** the post changed or went away elsewhere: nothing more can be saved over it */
  private stopped = false;

  constructor(private first: BlogEntry) {
    this.latest = this.kept = first.doc;
    this.rev = first.rev;
  }

  listen(tell: (t: Tell) => void) {
    this.tell = tell;
  }

  /** publishing counts as a save too */
  caughtUp(rev: number) {
    this.rev = rev;
  }

  edit(patch: Partial<BlogDoc>) {
    this.latest = { ...this.latest, ...patch };
    this.tell({ state: this.running ? "saving" : "waiting", ...(this.stopped ? {} : { refused: null }) });
    this.later(PAUSE);
    return this.latest;
  }

  private later(ms: number) {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(), ms);
  }

  /** true once everything typed is on the server */
  async flush(): Promise<boolean> {
    window.clearTimeout(this.timer);
    while (this.running) await this.running;
    if (this.stopped) return false;
    if (this.kept === this.latest) return true;
    this.running = this.save(this.latest);
    if (!(await this.running)) return false;
    return this.kept === this.latest || this.flush();
  }

  private async save(doc: BlogDoc) {
    this.tell({ state: "saving" });
    const r = await rpc<{ rev: number }>("blog.save", { id: this.first.id, rev: this.rev, doc });
    this.running = null;
    if (r.ok) {
      this.rev = r.rev;
      this.kept = doc;
      this.tell({ state: this.latest === doc ? "saved" : "waiting" });
      return true;
    }
    this.tell({ state: "waiting", refused: r.error === "invalid" ? r : undefined });
    if (r.error !== "invalid") this.later(RETRY);
    else this.stopped = r.field === "rev" || r.field === "gone";
    return false;
  }

  /** nothing after this is kept (the post is being deleted) */
  stop() {
    this.stopped = true;
    window.clearTimeout(this.timer);
  }
}

/**
 * What's being written, kept on the server as it's typed. A save that can't
 * get through is tried again until it does; one the server refuses says so.
 */
export function useKept(first: BlogEntry) {
  const [keeper] = useState(() => new Keeper(first));
  const [doc, setDoc] = useState(first.doc);
  const [state, setState] = useState<State>("saved");
  const [refused, setRefused] = useState<Fail | null>(null);

  useEffect(() => {
    keeper.listen((t) => {
      if (t.state) setState(t.state);
      if (t.refused !== undefined) setRefused(t.refused);
    });
    // on the way out, and when the phone puts the page away
    const away = () => document.visibilityState === "hidden" && void keeper.flush();
    document.addEventListener("visibilitychange", away);
    return () => {
      document.removeEventListener("visibilitychange", away);
      void keeper.flush();
    };
  }, [keeper]);
  useUnsaved(state !== "saved", !refused);

  return { doc, edit: (patch: Partial<BlogDoc>) => setDoc(keeper.edit(patch)), state, refused, keeper };
}
