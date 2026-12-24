"use client";

import "@/components/apps/writing/prose.css";
import { EditorContent, useEditor, useEditorState, type Editor as Tiptap } from "@tiptap/react";
import Image from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useToast } from "@/components/Toasts";
import { announceContentChange } from "@/lib/contentSync";
import type { BlogDoc, BlogEntry, BlogImage } from "@/lib/blog";
import { langOf } from "@/lib/posts";
import { useSound } from "@/lib/sound";
import { Book } from "@/components/apps/writing/Book";
import { rpc, uploadImage, type Fail } from "../api";
import { Icon, type IconName } from "../icons";
import { go } from "../route";
import { Area, Ask, Btn, Field, Notice, Text, fill } from "../ui";
import { useReason } from "../useSave";
import { asBook } from "./BlogPane";
import { useKept } from "./useKept";

const PICTURES = "image/jpeg,image/png,image/webp,image/gif,image/avif";
type Question = { title: string; text: string; yes: string; danger?: boolean; run: () => void };

/**
 * A post being written, in the type it's read in. It keeps itself; only
 * Publish (or Update) changes what's on the site. Beside it (under it on a
 * phone) stands its book, as the shelf will show it, with the rest.
 */
export function Editor({ first, readers, canSend, onReload }: { first: BlogEntry; readers: number; canSend: boolean; onReload: () => void }) {
  const { t, path } = useI18n();
  const b = t.admin.blog;
  const reason = useReason();
  const { notify } = useToast();
  const { blip } = useSound();
  const { doc, edit, state, refused, keeper } = useKept(first);
  /** the post as the site has it */
  const [post, setPost] = useState(first);
  const [slug, setSlug] = useState(first.slug);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<Fail | null>(null);
  const [ask, setAsk] = useState<Question | null>(null);

  const say = (r: Fail) => b.errors[(r.field ?? r.error) as keyof typeof b.errors] ?? reason(r);
  const trouble = refused ?? error;

  const upload = async (file: File): Promise<BlogImage | null> => {
    setAdding(true);
    setError(null);
    const r = await uploadImage(file);
    setAdding(false);
    if (r.ok) return r;
    blip("error");
    setError(r);
    return null;
  };
  const insert = async (to: Tiptap, files: File[], at?: number) => {
    for (const file of files) {
      const image = await upload(file);
      if (!image || to.isDestroyed) return;
      const chain = to.chain().focus(at);
      chain.insertContent([{ type: "image", attrs: image }, { type: "paragraph" }]).run();
    }
  };
  const pictures = (files?: FileList | null) => [...(files ?? [])].filter((f) => f.type.startsWith("image/"));

  const me = useRef<Tiptap | null>(null);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, defaultProtocol: "https" } }),
      Image,
      Placeholder.configure({ placeholder: b.start }),
    ],
    content: first.doc.html,
    editorProps: {
      attributes: { class: "prose", role: "textbox", "aria-multiline": "true", "aria-label": b.body },
      handlePaste: (_, e) => {
        const files = pictures(e.clipboardData?.files);
        // (a word processor sends a picture of the text along with it)
        if (!files.length || e.clipboardData?.types.includes("text/html")) return false;
        void insert(me.current!, files);
        return true;
      },
      handleDrop: (view, e, _slice, moved) => {
        const files = pictures(e.dataTransfer?.files);
        if (moved || !files.length) return false;
        e.preventDefault();
        void insert(me.current!, files, view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos);
        return true;
      },
    },
    onUpdate: ({ editor: x }) => edit({ html: x.isEmpty ? "" : x.getHTML() }),
  });
  useEffect(() => {
    me.current = editor;
  }, [editor]);

  // ⌘S: it keeps itself, but the habit shouldn't open the browser's dialog
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "s" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      e.preventDefault();
      void keeper.flush();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [keeper]);

  /** an op that changes what's on the site */
  const act = async (op: string, args: Record<string, unknown> = {}) => {
    setBusy(true);
    setError(null);
    const r = await rpc<{ post: BlogEntry }>(op, { id: first.id, ...args });
    setBusy(false);
    if (!r.ok) {
      blip("error");
      setError(r);
      return null;
    }
    if (r.post) {
      setPost(r.post);
      setSlug(r.post.slug);
      keeper.caughtUp(r.post.rev);
    }
    announceContentChange();
    return r;
  };
  const publish = async () => {
    setBusy(true);
    if (!(await keeper.flush())) return setBusy(false);
    if (await act("blog.publish", { rev: keeper.rev, slug })) {
      blip("success");
      notify(b.published, t.shell.apps.admin);
    }
  };
  const remove = async () => {
    if (!(await act("blog.delete"))) return;
    keeper.stop();
    go({ pane: "blog" }, { replace: true, force: true });
  };
  const send = async () => {
    if (await act("blog.send")) notify(b.sendingOn, t.shell.apps.admin);
  };

  const live = !!post.publishedAt;
  // (the server trims what it keeps)
  const plain = (d: BlogDoc) => JSON.stringify([d.html, ...[d.title, d.excerpt, d.cover, d.tag].map((x) => x.replace(/\s+/g, " ").trim())]);
  const pending = !live || post.changed || slug !== post.slug || plain(doc) !== plain(post.doc);
  const said = trouble ? b.notSaved : state === "saved" ? `${live ? b.online : b.draft}, ${b.saved}` : state === "saving" ? b.saving : b.notSaved;
  const lang = langOf(`${doc.title} ${doc.html.replace(/<[^>]*>/g, " ").slice(0, 2000)}`);
  const left = post.mailLeft ?? readers;

  return (
    <div className="blog-edit">
      <div className="blog-sheet">
        <div className="blog-acts">
          <p role="status" data-state={trouble ? "bad" : state}>
            {adding ? b.uploading : said}
          </p>
          {live && (
            <a className="adm-key" href={path(`/blog/${post.slug}`)} target="_blank" rel="noopener">
              {b.see}
            </a>
          )}
          <Btn kind="primary" onClick={publish} disabled={busy || !pending}>
            {live ? b.update : b.publish}
          </Btn>
        </div>
        {trouble && (
          <Notice tone="bad" action={trouble.field === "rev" ? <Btn onClick={onReload}>{b.reload}</Btn> : undefined}>
            {say(trouble)}
          </Notice>
        )}
        <div className="blog-page" lang={lang}>
          <Area
            single
            className="blog-title"
            aria-label={b.postTitle}
            placeholder={b.postTitle}
            maxLength={200}
            autoFocus={!first.doc.title && !first.doc.html}
            value={doc.title}
            onChange={(title) => edit({ title })}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing || !editor) return;
              editor.commands.setTextSelection(0);
              // at once: Tiptap's own focus waits a frame, and fast typing would land in the title
              editor.view.focus();
            }}
          />
          <EditorContent editor={editor} className="blog-body" />
        </div>
        {editor && <Tools editor={editor} busy={adding} onPictures={(files) => insert(editor, files)} />}
      </div>

      <aside className="blog-side">
        <div className="blog-book">
          <Book post={asBook({ ...doc, slug, title: doc.title || b.untitled })} />
        </div>
        <div className="blog-cover">
          <span className="adm-label">{b.cover}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {doc.cover && <img src={doc.cover} alt="" />}
          <div className="adm-keys">
            <PictureBtn
              disabled={adding}
              onPick={async ([file]) => {
                const image = await upload(file);
                if (image) edit({ cover: image.src });
              }}
            >
              <Icon of="image" />
              {doc.cover ? b.changeCover : b.addCover}
            </PictureBtn>
            {doc.cover && <Btn onClick={() => edit({ cover: "" })}>{t.admin.common.remove}</Btn>}
          </div>
        </div>
        <Text label={b.tag} hint={b.tagHint} maxLength={40} value={doc.tag} onChange={(tag) => edit({ tag })} />
        <Field label={b.excerpt} hint={b.excerptHint}>
          {(id, d) => <Area id={id} aria-describedby={d} single rows={2} maxLength={400} value={doc.excerpt} onChange={(excerpt) => edit({ excerpt })} />}
        </Field>
        {live && <Text label={b.address} hint={slug !== post.slug ? b.addressHint : undefined} autoCapitalize="off" spellCheck={false} maxLength={80} value={slug} onChange={(v) => setSlug(v.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))} />}
        <div className="blog-more">
          {live && canSend && left > 0 && (
            <Btn
              disabled={busy}
              onClick={() => setAsk({ title: b.askSend, text: fill(b.askSendText, { n: left }), yes: b.send, run: send })}
            >
              {post.mailedAt ? fill(b.sendRest, { n: left }) : b.send}
            </Btn>
          )}
          {post.mailedAt && left === 0 && <p className="adm-quiet">{b.sent}</p>}
          {live && (
            <Btn disabled={busy} onClick={() => setAsk({ title: b.askUnpublish, text: b.askUnpublishText, yes: b.unpublish, run: () => void act("blog.unpublish") })}>
              {b.unpublish}
            </Btn>
          )}
          <Btn kind="danger" disabled={busy} onClick={() => setAsk({ title: b.askDelete, text: b.askDeleteText, yes: b.delete, danger: true, run: remove })}>
            <Icon of="trash" />
            {b.delete}
          </Btn>
        </div>
      </aside>

      {ask && (
        <Ask
          title={ask.title}
          text={ask.text}
          yes={ask.yes}
          no={t.admin.common.cancel}
          danger={!!ask.danger}
          onNo={() => setAsk(null)}
          onYes={() => {
            setAsk(null);
            ask.run();
          }}
        />
      )}
    </div>
  );
}

/** a key that opens the phone's photos (or the computer's files) */
function PictureBtn({ onPick, children, ...rest }: { onPick: (files: File[]) => void } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="adm-key" {...rest} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept={PICTURES}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) onPick(files);
        }}
      />
    </>
  );
}

/** how far the phone's keyboard comes up over the page */
function useKeyboard() {
  const [up, setUp] = useState(0);
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const measure = () => setUp(v.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)));
    v.addEventListener("resize", measure);
    v.addEventListener("scroll", measure);
    return () => {
      v.removeEventListener("resize", measure);
      v.removeEventListener("scroll", measure);
    };
  }, []);
  return up;
}

/** what the words can be made into: at the foot of the sheet, over the keyboard on a phone */
function Tools({ editor, busy, onPictures }: { editor: Tiptap; busy: boolean; onPictures: (files: File[]) => void }) {
  const { t } = useI18n();
  const b = t.admin.blog;
  const up = useKeyboard();
  /** the address being typed for a link */
  const [link, setLink] = useState<string | null>(null);
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      link: e.isActive("link"),
      quote: e.isActive("blockquote"),
      list: e.isActive("bulletList"),
      code: e.isActive("codeBlock"),
      image: e.isActive("image"),
      alt: (e.getAttributes("image").alt as string | null) ?? "",
    }),
  });
  const c = () => editor.chain().focus();
  const tools: [IconName & keyof typeof b & keyof typeof on, () => void][] = [
    ["h2", () => c().toggleHeading({ level: 2 }).run()],
    ["h3", () => c().toggleHeading({ level: 3 }).run()],
    ["bold", () => c().toggleBold().run()],
    ["italic", () => c().toggleItalic().run()],
    ["link", () => setLink((editor.getAttributes("link").href as string | undefined) ?? "")],
    ["quote", () => c().toggleBlockquote().run()],
    ["list", () => c().toggleBulletList().run()],
    ["code", () => c().toggleCodeBlock().run()],
  ];
  const setHref = () => {
    const raw = link?.trim() ?? "";
    const href = !raw || /^(https?:|mailto:|\/|#)/i.test(raw) ? raw : raw.includes("@") ? `mailto:${raw}` : `https://${raw}`;
    if (!href) c().extendMarkRange("link").unsetLink().run();
    else if (editor.state.selection.empty && !on.link) c().insertContent({ type: "text", text: raw, marks: [{ type: "link", attrs: { href } }] }).run();
    else c().extendMarkRange("link").setLink({ href }).run();
    setLink(null);
  };
  const image = on.image && link === null;
  return (
    <div className="blog-tools" role="toolbar" aria-label={b.tools} style={{ "--up": `${up}px` } as React.CSSProperties}>
      {link !== null ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setHref();
          }}
        >
          <input
            className="adm-input"
            autoFocus
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="https://"
            aria-label={b.linkTo}
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setLink(null);
                c().run();
              }
            }}
          />
          <button type="submit" aria-label={link.trim() ? b.link : b.unlink} title={link.trim() ? b.link : b.unlink}>
            <Icon of="check" />
          </button>
          <button type="button" aria-label={t.admin.common.cancel} title={t.admin.common.cancel} onClick={() => setLink(null)}>
            <Icon of="close" />
          </button>
        </form>
      ) : image ? (
        <div>
          <input
            className="adm-input"
            placeholder={b.imageAlt}
            title={b.imageAltHint}
            aria-label={`${b.imageAlt}. ${b.imageAltHint}`}
            maxLength={300}
            value={on.alt}
            onChange={(e) => editor.commands.updateAttributes("image", { alt: e.target.value })}
          />
          <button type="button" aria-label={t.admin.common.remove} title={t.admin.common.remove} onClick={() => c().deleteSelection().run()}>
            <Icon of="trash" />
          </button>
        </div>
      ) : (
        <>
          {tools.map(([name, run]) => (
            // the text keeps its selection, and the phone its keyboard
            <button key={name} type="button" aria-label={b[name]} title={b[name]} aria-pressed={on[name]} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={run}>
              <Icon of={name} />
            </button>
          ))}
          <PictureBtn className="" aria-label={b.image} title={b.image} disabled={busy} onPick={onPictures}>
            <Icon of="image" />
          </PictureBtn>
        </>
      )}
    </div>
  );
}
