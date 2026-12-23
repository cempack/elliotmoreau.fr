"use client";

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import { PROJECT_KINDS, type L10n, type ProjectKind, type ProjectNote } from "@/lib/content";
import { Chevron, Out } from "@/components/Out";
import { guessKind } from "@/components/apps/work/kind";
import { rpc, type Overview } from "../api";
import { useDraft, useReason, useSave } from "../useSave";
import { Btn, MoveBtn, Page, Pair, SaveBar, Select, Text, Toggle, Waiting, fill } from "../ui";

type Repo = {
  name: string;
  description: string;
  homepage: string;
  topics: string[];
  language: string;
  pushedAt: string;
  url: string;
};
type Draft = { notes: Record<string, ProjectNote>; order: string[]; hidden: string[]; featured: string };

const keyOf = (name: string) => name.toLowerCase();

/** the same draft whatever order its keys came in, for "is anything unsaved?" */
const norm = (d: Draft) =>
  JSON.stringify({
    notes: Object.keys(d.notes)
      .sort()
      .map((k) => [
        k,
        d.notes[k].kind,
        d.notes[k].title ?? "",
        d.notes[k].plain?.en ?? "",
        d.notes[k].plain?.fr ?? "",
      ]),
    order: d.order,
    hidden: d.hidden.map(keyOf).sort(),
    featured: keyOf(d.featured),
  });

const sameDraft = (a: Draft, b: Draft) => norm(a) === norm(b);

/**
 * Projects: every repo GitHub lists, on the shelves the site shows them on.
 * Each one gets a readable title, a sentence for anyone (EN and FR), a
 * shelf, a place in its shelf's order and whether it shows at all; the
 * project the page opens on is picked at the top. One save writes it all.
 */
export function ProjectsPane({ data, onSaved }: { data: Overview; onSaved: () => Promise<unknown> }) {
  const { t, lang } = useI18n();
  const p = t.admin.projects;
  const save = useSave(onSaved);
  const initial = useMemo<Draft>(
    () => ({
      notes: data.projects.notes,
      order: data.projects.order,
      hidden: data.live.hiddenRepos,
      featured: data.live.featuredRepo ?? "",
    }),
    [data],
  );
  const { draft, setDraft, dirty, revert, commit } = useDraft<Draft>(initial, sameDraft);
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [search, setSearch] = useState("");
  const [failed, setFailed] = useState("");
  const [sorting, setSorting] = useState(false);
  const reason = useReason();
  const [open, setOpen] = useState<string | null>(null);

  const load = () =>
    rpc<{ repos: Repo[] }>("projects.options").then((r) => {
      setFailed(r.ok ? "" : reason(r));
      if (r.ok) setRepos(r.repos);
    });
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, and again on Try again
  }, []);

  const kindOf = (r: Repo): ProjectKind => draft.notes[keyOf(r.name)]?.kind ?? guessKind(r);

  // each shelf in the order the site will show it: the hand-set order, then the rest most recent first
  const shelves = useMemo(() => {
    if (!repos) return [];
    const rank = new Map(draft.order.map((n, i) => [n, i]));
    const time = (r: Repo) => Date.parse(r.pushedAt) || 0;
    const by = new Map<ProjectKind, Repo[]>();
    for (const r of repos) {
      const k = draft.notes[keyOf(r.name)]?.kind ?? guessKind(r);
      by.set(k, [...(by.get(k) ?? []), r]);
    }
    return PROJECT_KINDS.filter((k) => by.has(k)).map((kind) => ({
      kind,
      repos: by
        .get(kind)!
        .sort(
          (a, b) =>
            (rank.get(keyOf(a.name)) ?? Infinity) - (rank.get(keyOf(b.name)) ?? Infinity) ||
            time(b) - time(a),
        ),
    }));
  }, [repos, draft.notes, draft.order]);

  // Filter the view only. Reordering always uses the complete shelf.
  const query = search.trim().toLowerCase();
  const results = !query
    ? shelves
    : shelves
        .map((s) => ({
          ...s,
          repos: s.repos.filter((r) => {
            const note = draft.notes[keyOf(r.name)];
            return [r.name, note?.title, r.language, r.description, note?.plain?.en, note?.plain?.fr].some(
              (value) => value?.toLowerCase().includes(query),
            );
          }),
        }))
        .filter((s) => s.repos.length);

  const setNote = (r: Repo, patch: Partial<ProjectNote>) =>
    setDraft((d) => {
      const k = keyOf(r.name);
      const next: ProjectNote = { ...(d.notes[k] ?? { kind: guessKind(r) }), ...patch };
      if (!next.title) delete next.title;
      if (!next.plain || (!next.plain.en && !next.plain.fr)) delete next.plain;
      return { ...d, notes: { ...d.notes, [k]: next } };
    });

  /** move within its shelf: the whole order becomes explicit from here on */
  const move = (kind: ProjectKind, name: string, by: -1 | 1) =>
    setDraft((d) => {
      const lists = shelves.map((s) => s.repos.map((r) => keyOf(r.name)));
      const i = shelves.findIndex((s) => s.kind === kind);
      const list = lists[i];
      const at = list.indexOf(keyOf(name));
      const to = at + by;
      if (at < 0 || to < 0 || to >= list.length) return d;
      [list[at], list[to]] = [list[to], list[at]];
      return { ...d, order: lists.flat() };
    });

  const isHidden = (name: string) => draft.hidden.some((h) => keyOf(h) === keyOf(name));
  const setShown = (name: string, shown: boolean) =>
    setDraft((d) => ({
      ...d,
      hidden: shown ? d.hidden.filter((h) => keyOf(h) !== keyOf(name)) : [...d.hidden, name],
      featured: !shown && keyOf(d.featured) === keyOf(name) ? "" : d.featured,
    }));

  const shelfName = (k: ProjectKind) => p.shelves[k];

  return (
    <Page
      title={p.title}
      lede={p.lede}
      actions={
        repos && repos.length > 1 ? (
          <Btn
            kind={sorting ? "primary" : "plain"}
            onClick={() => {
              setSorting(!sorting);
              setOpen(null);
              setSearch("");
            }}
          >
            {sorting ? t.admin.desk.reorderDone : t.admin.desk.reorder}
          </Btn>
        ) : undefined
      }
    >
      {!repos ? (
        <Waiting error={failed} onRetry={load}>
          {p.loading}
        </Waiting>
      ) : !repos.length ? (
        <p className="adm-quiet">{p.none}</p>
      ) : (
        <>
          {!sorting && (
            <div className="adm-tools" data-two="">
              <Select
                label={p.featured}
                value={draft.featured}
                onChange={(v) => setDraft((d) => ({ ...d, featured: v }))}
                options={[
                  { value: "", label: p.featuredAuto },
                  ...repos
                    .filter((r) => !isHidden(r.name))
                    .map((r) => ({ value: r.name, label: draft.notes[keyOf(r.name)]?.title || r.name })),
                ]}
                error={save.fieldError("featuredRepo")}
              />
              <Text label={p.find} type="search" value={search} placeholder={p.search} onChange={setSearch} />
            </div>
          )}
          {!results.length && <p className="adm-quiet">{p.noMatch}</p>}
          {results.map((s) => (
            <section key={s.kind} className="adm-shelf" aria-label={shelfName(s.kind)}>
              <h2 className="adm-h2">{shelfName(s.kind)}</h2>
              <ol className="adm-list">
                {s.repos.map((r, i) => {
                  const k = keyOf(r.name);
                  const note = draft.notes[k];
                  const hidden = isHidden(r.name);
                  const editing = open === k;
                  const title = note?.title || r.name;
                  const main = (
                    <span className="adm-row-main">
                      <span className="adm-row-title">
                        {title} {hidden && <span className="adm-tag">{p.hiddenTag}</span>}
                      </span>
                      <span className="adm-row-sub">{note?.plain?.[lang] || r.description || p.noDescription}</span>
                    </span>
                  );
                  return (
                    <li key={k} className="adm-item" data-open={editing || undefined} data-dim={hidden || undefined}>
                      {sorting ? (
                        <div className="adm-row">
                          {main}
                          <MoveBtn dir="up" aria-label={fill(p.up, { name: title })} disabled={i === 0} onClick={() => move(s.kind, r.name, -1)} />
                          <MoveBtn dir="down" aria-label={fill(p.down, { name: title })} disabled={i === s.repos.length - 1} onClick={() => move(s.kind, r.name, 1)} />
                        </div>
                      ) : (
                        <button type="button" className="adm-row" aria-expanded={editing} onClick={() => setOpen(editing ? null : k)}>
                          {main}
                          <Chevron />
                        </button>
                      )}
                      {editing && (
                        <div className="adm-item-edit">
                          <Toggle label={p.shown} checked={!hidden} onChange={(v) => setShown(r.name, v)} />
                          <div className="adm-grid">
                            <Text
                              label={p.titleLabel}
                              hint={p.titleHint}
                              value={note?.title ?? ""}
                              placeholder={r.name}
                              onChange={(v) => setNote(r, { title: v })}
                            />
                            <Select
                              label={p.shelf}
                              value={kindOf(r)}
                              onChange={(v) => setNote(r, { kind: v })}
                              options={PROJECT_KINDS.map((kk) => ({
                                value: kk,
                                label: !note && kk === guessKind(r) ? fill(p.guessed, { shelf: shelfName(kk) }) : shelfName(kk),
                              }))}
                            />
                          </div>
                          <Pair
                            label={p.sentence}
                            hint={p.sentenceHint}
                            rows={2}
                            value={note?.plain}
                            onChange={(v: L10n) => setNote(r, { plain: v })}
                            error={save.fieldError(`notes.${k}.plain`)}
                          />
                          <p className="adm-hint">
                            {p.github} {r.description || p.noDescription}{" "}
                            <a href={r.url} target="_blank" rel="noopener noreferrer" className="adm-link">
                              {r.url.replace(/^https:\/\/github\.com\//, "")} <Out />
                            </a>
                          </p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </>
      )}

      <SaveBar
        dirty={dirty}
        saving={save.saving}
        error={save.error}
        onRevert={() => (revert(), save.clear())}
        onSave={() =>
          commit(() =>
            save.run("projects.save", {
              projects: { notes: draft.notes, order: draft.order },
              hiddenRepos: draft.hidden,
              featuredRepo: draft.featured,
            }),
          )
        }
      />
    </Page>
  );
}
