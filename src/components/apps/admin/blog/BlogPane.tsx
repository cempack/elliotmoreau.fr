"use client";

import "./blog.css";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { announceContentChange } from "@/lib/contentSync";
import type { BlogEntry, BlogRow } from "@/lib/blog";
import { slugify } from "@/lib/posts";
import { Chevron } from "@/components/Out";
import { Book } from "@/components/apps/writing/Book";
import { rpc } from "../api";
import { Icon } from "../icons";
import { go } from "../route";
import { Btn, Notice, Page, Waiting, fill } from "../ui";
import { useReason } from "../useSave";

const loadEditor = () => import("./Editor").then((m) => m.Editor);
const Editor = dynamic(loadEditor, { ssr: false, loading: () => <p className="adm-loading"><i className="adm-boat" /></p> });

type List = { posts: BlogRow[]; readers: number; ghost: boolean };
type Moved = { posts: number; readers: number; paid: number; missing: string[] };

export const asBook = (p: { slug: string; title: string; tag: string }) => ({
  title: p.title,
  slug: p.slug || slugify(p.title),
  tags: p.tag ? [{ name: p.tag, slug: slugify(p.tag) }] : [],
});

/** The blog: every post as its book, drafts first, and the page one is written on. */
export function BlogPane({ id, canSend }: { id?: string; canSend: boolean }) {
  return id ? <Open key={id} id={id} canSend={canSend} /> : <Shelf />;
}

function Shelf() {
  const { t, lang } = useI18n();
  const b = t.admin.blog;
  const reason = useReason();
  const [list, setList] = useState<List | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () => rpc<List>("blog.list").then((r) => (r.ok ? (setError(""), setList(r)) : setError(reason(r)))),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the words only change with the page's language
    [lang],
  );
  useEffect(() => {
    load();
    // on its way before a post is opened
    void loadEditor();
  }, [load]);

  const write = async () => {
    setBusy(true);
    const r = await rpc<{ id: string }>("blog.new");
    setBusy(false);
    if (r.ok) go({ pane: "blog", id: r.id });
    else setError(reason(r));
  };

  const day = (iso: string) => new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }).format(new Date(iso));
  const shelf = (title: string, posts: BlogRow[]) =>
    posts.length > 0 && (
      <section>
        <h2 className="adm-h2">{title}</h2>
        <ol className="adm-list">
          {posts.map((p) => (
            <li key={p.id} className="adm-item">
              <button type="button" className="adm-row blog-row" onClick={() => go({ pane: "blog", id: p.id })}>
                <span className="blog-row-book">
                  <Book post={asBook(p)} small />
                </span>
                <span className="adm-row-main">
                  <span className="adm-row-title">{p.title || b.untitled}</span>
                  <span className="adm-row-sub">
                    {day(p.publishedAt ?? p.updatedAt)}
                    {p.changed && `, ${b.edits}`}
                  </span>
                </span>
                <Chevron />
              </button>
            </li>
          ))}
        </ol>
      </section>
    );

  return (
    <Page
      title={b.title}
      actions={
        <Btn kind="primary" onClick={write} disabled={busy}>
          <Icon of="pencil" />
          {b.write}
        </Btn>
      }
    >
      {!list ? (
        <Waiting error={error} onRetry={load} />
      ) : (
        <div className="blog-shelf">
          {error && <Notice tone="bad">{error}</Notice>}
          {shelf(b.drafts, list.posts.filter((p) => !p.publishedAt))}
          {shelf(b.online, list.posts.filter((p) => p.publishedAt))}
          {!list.posts.length && <p className="adm-quiet">{b.empty}</p>}
          <p className="blog-foot">
            <a className="adm-link" href="/rss.xml" target="_blank" rel="noopener">
              {b.feed}
            </a>
            {list.readers > 0 && <span>{list.readers === 1 ? b.readerOne : fill(b.readers, { n: list.readers })}</span>}
          </p>
          {list.ghost && <FromGhost onDone={load} />}
        </div>
      )}
    </Page>
  );
}

/** the way out of Ghost, there as long as the site holds its key */
function FromGhost({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const b = t.admin.blog;
  const reason = useReason();
  const [state, setState] = useState<{ busy?: boolean; error?: string; moved?: Moved }>({});
  const run = async () => {
    setState({ busy: true });
    const r = await rpc<{ moved: Moved }>("blog.ghost");
    if (!r.ok) return setState({ error: reason(r) });
    setState({ moved: r.moved });
    announceContentChange();
    onDone();
  };
  const { moved } = state;
  return (
    <Notice
      tone={state.error ? "bad" : "info"}
      action={
        <Btn onClick={run} disabled={state.busy}>
          {state.busy ? b.ghostBusy : b.ghost}
        </Btn>
      }
    >
      {state.error ?? (moved ? fill(b.ghostDone, { posts: moved.posts, readers: moved.readers, paid: moved.paid }) : b.ghostHint)}
      {!!moved?.missing.length && ` ${b.ghostMissing} ${moved.missing.join(", ")}`}
    </Notice>
  );
}

function Open({ id, canSend }: { id: string; canSend: boolean }) {
  const { t } = useI18n();
  const b = t.admin.blog;
  const reason = useReason();
  const [got, setGot] = useState<{ post: BlogEntry; readers: number } | null>(null);
  const [error, setError] = useState("");
  const [turn, setTurn] = useState(0);
  const load = useCallback(
    () =>
      rpc<{ post: BlogEntry; readers: number }>("blog.get", { id }).then((r) => {
        if (!r.ok) return setError(r.error === "notfound" ? b.errors.gone : reason(r));
        setError("");
        setGot(r);
        setTurn((n) => n + 1);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the words only change with the page's language
    [id],
  );
  useEffect(() => {
    load();
  }, [load]);

  return (
    <Page title={got ? undefined : b.title} back={{ label: b.title, onClick: () => go({ pane: "blog" }) }}>
      {got ? <Editor key={turn} first={got.post} readers={got.readers} canSend={canSend} onReload={load} /> : <Waiting error={error} onRetry={load} />}
    </Page>
  );
}
