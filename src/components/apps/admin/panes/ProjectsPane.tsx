"use client";

import { ranking } from "@/lib/ranking";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import { PROJECT_KINDS, type L10n, type ProjectKind, type ProjectNote } from "@/lib/content";
import { Chevron, Out } from "@/components/Out";
import { guessKind } from "@/components/apps/work/kind";
import { publicAddress } from "@/lib/pageMedia";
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
        d.notes[k].site ?? "",
        d.notes[k].film ?? "",
      ]),
    order: d.order,
    hidden: d.hidden.map(keyOf).sort(),
    featured: keyOf(d.featured),
  });

const sameDraft = (a: Draft, b: Draft) => norm(a) === norm(b);

/**
 * Projects: every repo GitHub lists, and those added here by their own
 * address, on the shelves the site shows them on.
 * Each one gets a readable title, a sentence for anyone (EN and FR), a
 * shelf, a place in the order and whether it shows at all; the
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
  const [listed, setRepos] = useState<Repo[] | null>(null);
  /** the project being added, by its address */
  const [adding, setAdding] = useState<string | null>(null);
  const [refused, setRefused] = useState("");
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

  // GitHub's, and those that live elsewhere
  const repos = useMemo(() => {
    const there = new Set(listed?.map((r) => keyOf(r.name)));
    const sites = Object.entries(draft.notes).flatMap(([name, n]): Repo[] =>
      n.site && !there.has(name) ? [{ name, description: "", homepage: n.site, topics: [], language: "", pushedAt: "", url: n.site }] : [],
    );
    return listed && [...listed, ...sites];
  }, [listed, draft.notes]);

  /** "https://incendera.com/en" becomes the project "incendera", ready to be described */
  const add = () => {
    const typed = (adding ?? "").trim();
    const site = publicAddress(/^[a-z]+:\/\//i.test(typed) ? typed : `https://${typed}`);
    const k = site && new URL(site).hostname.replace(/^www\./, "").split(".")[0].toLowerCase();
    if (!site || !k) return setRefused(p.notAddress);
    if (repos?.some((r) => keyOf(r.name) === k)) return setRefused(fill(p.already, { name: k }));
    setDraft((d) => ({ ...d, notes: { ...d.notes, [k]: { kind: "app", title: k.charAt(0).toUpperCase() + k.slice(1), site } }, order: d.order.length ? [k, ...d.order] : d.order }));
    setAdding(null);
    setRefused("");
    setSearch("");
    setOpen(k);
  };
  const drop = (name: string) =>
    setDraft((d) => {
      const notes = { ...d.notes };
      delete notes[keyOf(name)];
      return { notes, order: d.order.filter((n) => n !== keyOf(name)), hidden: d.hidden.filter((n) => keyOf(n) !== keyOf(name)), featured: keyOf(d.featured) === keyOf(name) ? "" : d.featured };
    });

  const kindOf = (r: Repo): ProjectKind => draft.notes[keyOf(r.name)]?.kind ?? guessKind(r);

  // every project in the order the site shows them: the one it opens on, the hand-set order, then the rest most recent first
  const inOrder = useMemo(() => {
    const rank = ranking(draft.order);
    const time = (r: Repo) => Date.parse(r.pushedAt) || 0;
    const first = keyOf(draft.featured);
    return [...(repos ?? [])].sort(
      (a, b) =>
        Number(keyOf(b.name) === first) - Number(keyOf(a.name) === first) ||
        (rank.get(keyOf(a.name)) ?? Infinity) - (rank.get(keyOf(b.name)) ?? Infinity) ||
        time(b) - time(a),
    );
  }, [repos, draft.order, draft.featured]);

  // read by shelf, but moved as the one row the site shows
  const shelves = useMemo<{ kind: ProjectKind | null; repos: Repo[] }[]>(() => {
    if (sorting) return [{ kind: null, repos: inOrder }];
    const by = new Map<ProjectKind, Repo[]>();
    for (const r of inOrder) {
      const k = draft.notes[keyOf(r.name)]?.kind ?? guessKind(r);
      by.set(k, [...(by.get(k) ?? []), r]);
    }
    return PROJECT_KINDS.filter((k) => by.has(k)).map((kind) => ({ kind, repos: by.get(kind)! }));
  }, [inOrder, sorting, draft.notes]);

  // Filter the view only: reordering clears the search first.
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
      if (!next.film) delete next.film;
      if (!next.plain || (!next.plain.en && !next.plain.fr)) delete next.plain;
      return { ...d, notes: { ...d.notes, [k]: next } };
    });

  /** the whole order becomes explicit from here on */
  const move = (name: string, by: -1 | 1) =>
    setDraft((d) => {
      const list = inOrder.map((r) => keyOf(r.name));
      const at = list.indexOf(keyOf(name));
      const to = at + by;
      if (at < 0 || to < 0 || to >= list.length) return d;
      [list[at], list[to]] = [list[to], list[at]];
      return { ...d, order: list };
    });

  const isHidden = (name: string) => draft.hidden.some((h) => keyOf(h) === keyOf(name));
  const setShown = (name: string, shown: boolean) =>
    setDraft((d) => ({
      ...d,
      hidden: shown ? d.hidden.filter((h) => keyOf(h) !== keyOf(name)) : [...d.hidden, name],
      featured: !shown && keyOf(d.featured) === keyOf(name) ? "" : d.featured,
    }));

  /** the project the site opens on stays first, whatever the order says */
  const pinned = (i: number) => !!draft.featured && keyOf(inOrder[i]?.name ?? "") === keyOf(draft.featured);
  const shelfName = (k: ProjectKind) => p.shelves[k];

  return (
    <Page
      title={p.title}
      actions={
        repos && repos.length > 1 ? (
          <>
            {!sorting && adding === null && <Btn onClick={() => setAdding("")}>{p.add}</Btn>}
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
          </>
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
          {adding !== null && !sorting && (
            <form
              className="adm-tools"
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
            >
              <Text
                label={p.address}
                value={adding}
                onChange={(v) => {
                  setAdding(v);
                  setRefused("");
                }}
                placeholder="https://"
                inputMode="url"
                autoCapitalize="none"
                autoFocus
                error={refused}
              />
              <div className="adm-tools-go">
                <Btn type="submit" kind="primary" disabled={!adding.trim()}>
                  {t.admin.common.add}
                </Btn>
                <Btn
                  onClick={() => {
                    setAdding(null);
                    setRefused("");
                  }}
                >
                  {t.admin.common.cancel}
                </Btn>
              </div>
            </form>
          )}
          {!results.length && <p className="adm-quiet">{p.noMatch}</p>}
          {results.map((s) => (
            <section key={s.kind ?? "all"} className="adm-shelf" aria-label={s.kind ? shelfName(s.kind) : p.title}>
              {s.kind && <h2 className="adm-h2">{shelfName(s.kind)}</h2>}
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
                      <span className="adm-row-sub">{note?.plain?.[lang] || r.description || (note?.site ? p.noSentence : p.noDescription)}</span>
                    </span>
                  );
                  return (
                    <li key={k} className="adm-item" data-open={editing || undefined} data-dim={hidden || undefined}>
                      {sorting ? (
                        <div className="adm-row">
                          {main}
                          <MoveBtn dir="up" aria-label={fill(p.up, { name: title })} disabled={i === 0 || pinned(i - 1)} onClick={() => move(r.name, -1)} />
                          <MoveBtn dir="down" aria-label={fill(p.down, { name: title })} disabled={i === s.repos.length - 1 || pinned(i)} onClick={() => move(r.name, 1)} />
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
                            rows={2}
                            value={note?.plain}
                            onChange={(v: L10n) => setNote(r, { plain: v })}
                            error={save.fieldError(`notes.${k}.plain`)}
                          />
                          <Text
                            label={p.film}
                            hint={p.filmHint}
                            value={note?.film ?? ""}
                            placeholder="https://"
                            inputMode="url"
                            autoCapitalize="none"
                            onChange={(v) => setNote(r, { film: v.trim() })}
                            error={save.fieldError(`notes.${k}.film`)}
                          />
                          <p className="adm-hint">
                            {!note?.site && `${p.github} ${r.description || p.noDescription} `}
                            <a href={r.url} target="_blank" rel="noopener noreferrer" className="adm-link">
                              {r.url.replace(/^https:\/\/(?:github\.com\/)?/, "")} <Out />
                            </a>
                          </p>
                          {note?.site && (
                            <Btn kind="danger" onClick={() => drop(r.name)}>
                              {t.admin.common.remove}
                            </Btn>
                          )}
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
