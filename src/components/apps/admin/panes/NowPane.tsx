"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import type { Book, Draft, L10n, Learning, NowContent } from "@/lib/content";
import type { Overview } from "../api";
import { useDraft, useSave } from "../useSave";
import { Group, Items, Page, Pair, SaveBar, Select, Text, Toggle } from "../ui";

const today = () => new Date().toISOString().slice(0, 10);
const optL = (v: L10n) => (v.en || v.fr ? v : undefined);

export function NowPane({ data, onSaved }: { data: Overview; onSaved: () => Promise<unknown> }) {
  const { t, lang } = useI18n();
  const n = t.admin.now;
  const { draft, setDraft, dirty, revert, commit } = useDraft<NowContent>(data.now);
  const [touch, setTouch] = useState(true);
  const save = useSave(onSaved);
  const set = (patch: Partial<NowContent>) => setDraft((d) => ({ ...d, ...patch }));
  const setFocus = (patch: Partial<NowContent["focus"]>) => setDraft((d) => ({ ...d, focus: { ...d.focus, ...patch } }));
  const f = save.fieldError;

  return (
    <Page title={n.title}>
      <Group title={n.intro}>
        <Pair label={n.intro} hideLabel value={draft.intro} onChange={(intro) => set({ intro })} rows={3} error={f("intro")} />
      </Group>

      <Group title={n.focus}>
        <div className="adm-grid">
          <Text label={n.focusName} value={draft.focus.name} onChange={(name) => setFocus({ name })} error={f("focus.name")} />
          <Text label={n.focusUrl} type="url" value={draft.focus.url} onChange={(url) => setFocus({ url })} error={f("focus.url")} />
        </div>
        <Pair label={n.focusDoing} hint={n.focusDoingHint} value={draft.focus.doing} onChange={(doing) => setFocus({ doing })} error={f("focus.doing")} />
        <Pair label={n.focusTitle} value={draft.focus.title} onChange={(title) => setFocus({ title })} error={f("focus.title")} />
        <Pair label={n.focusBody} value={draft.focus.body} onChange={(body) => setFocus({ body })} rows={4} error={f("focus.body")} />
      </Group>

      <Group title={n.reading}>
        <Items<Book>
          items={draft.reading}
          onChange={(reading) => set({ reading })}
          make={() => ({ title: "", author: "", status: "next" })}
          addLabel={n.addBook}
          title={(b) => b.title}
          sub={(b) => [b.author, n.bookStatuses[b.status]].filter(Boolean).join(", ")}
          render={(b, s, i) => (
            <>
              <div className="adm-grid">
                <Text label={n.bookTitle} value={b.title} onChange={(title) => s({ title })} error={f(`reading[${i}].title`)} />
                <Text label={n.bookAuthor} value={b.author} onChange={(author) => s({ author })} error={f(`reading[${i}].author`)} />
                <Select<Book["status"]>
                  label={n.bookStatus}
                  value={b.status}
                  onChange={(status) => s({ status })}
                  options={(["reading", "rereading", "next", "finished"] as const).map((v) => ({ value: v, label: n.bookStatuses[v] }))}
                />
                <Text label={n.bookUrl} type="url" value={b.url ?? ""} onChange={(url) => s({ url: url || undefined })} error={f(`reading[${i}].url`)} />
              </div>
              <Pair label={n.bookNote} value={b.note} onChange={(note) => s({ note: optL(note) })} error={f(`reading[${i}].note`)} />
            </>
          )}
        />
      </Group>

      <Group title={n.learning}>
        <Items<Learning>
          items={draft.learning}
          onChange={(learning) => set({ learning })}
          make={() => ({ label: { en: "", fr: "" } })}
          addLabel={n.addLearning}
          title={(x) => x.label[lang]}
          sub={(x) => x.note?.[lang]}
          render={(x, s, i) => (
            <>
              <Pair label={n.label} value={x.label} onChange={(label) => s({ label })} error={f(`learning[${i}].label`)} />
              <Pair label={n.note} value={x.note} onChange={(note) => s({ note: optL(note) })} error={f(`learning[${i}].note`)} />
            </>
          )}
        />
      </Group>

      <Group title={n.drafting}>
        <Items<Draft>
          items={draft.drafting}
          onChange={(drafting) => set({ drafting })}
          make={() => ({ title: { en: "", fr: "" } })}
          addLabel={n.addDraft}
          title={(x) => x.title[lang]}
          sub={(x) => x.note?.[lang]}
          render={(x, s, i) => (
            <>
              <Pair label={n.draftTitle} value={x.title} onChange={(title) => s({ title })} error={f(`drafting[${i}].title`)} />
              <Pair label={n.note} value={x.note} onChange={(note) => s({ note: optL(note) })} error={f(`drafting[${i}].note`)} />
            </>
          )}
        />
      </Group>

      <Group title={n.updated}>
        <Toggle label={n.touch} checked={touch} onChange={setTouch} />
        {!touch && (
          <div className="adm-grid">
            <Text label={n.updated} hideLabel type="date" value={draft.updated} onChange={(updated) => set({ updated })} error={f("updated")} />
          </div>
        )}
      </Group>

      <SaveBar
        dirty={dirty}
        saving={save.saving}
        error={save.error}
        onRevert={() => (revert(), save.clear())}
        onSave={() => commit(() => save.run("now.set", { now: touch ? { ...draft, updated: today() } : draft }))}
      />
    </Page>
  );
}
