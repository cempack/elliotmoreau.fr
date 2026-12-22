"use client";

import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import type { Status } from "@/lib/content";
import { rpc, type Overview } from "../api";
import { useDraft, useSave } from "../useSave";
import { Field, Group, Page, SaveBar, Select, Text, Toggle, fill } from "../ui";
import { visitorLine, zones } from "./status";

type Posts = { slug: string; title: string; published: string }[];
type Draft = { workHours: Status["workHours"]; replyDays: number; pinnedPost: string; showSpotify: boolean };

/**
 * Settings: when you're online and how soon you reply (what Mail's read
 * estimate says), the post Blog opens on, and whether the music shows.
 */
export function SettingsPane({ data, onSaved }: { data: Overview; onSaved: () => Promise<unknown> }) {
  const { t, lang } = useI18n();
  const st = t.admin.settings;
  const s = t.admin.status;
  const l = t.admin.live;
  const initial = useMemo<Draft>(
    () => ({
      workHours: data.status.workHours,
      replyDays: data.status.replyDays,
      pinnedPost: data.live.pinnedPost ?? "",
      showSpotify: data.live.showSpotify,
    }),
    [data],
  );
  const { draft, setDraft, dirty, revert, commit } = useDraft<Draft>(initial);
  const [posts, setPosts] = useState<Posts | null>(null);
  const save = useSave(onSaved);
  const tzOptions = useMemo(() => zones().map((z) => ({ value: z, label: z.replace(/_/g, " ") })), []);

  useEffect(() => {
    rpc<{ posts: Posts }>("live.options").then((r) => r.ok && setPosts(r.posts));
  }, []);

  const wh = draft.workHours;
  const setWh = (patch: Partial<Status["workHours"]>) =>
    setDraft((d) => ({ ...d, workHours: { ...d.workHours, ...patch } }));
  const { line } = visitorLine({ ...data.status, workHours: wh, replyDays: draft.replyDays }, s, lang);

  const statusDirty =
    JSON.stringify([draft.workHours, draft.replyDays]) !==
    JSON.stringify([initial.workHours, initial.replyDays]);
  const liveDirty = draft.pinnedPost !== initial.pinnedPost || draft.showSpotify !== initial.showSpotify;

  const onSave = () =>
    commit(() =>
      save.run("settings.save", {
        status: statusDirty ? { workHours: draft.workHours, replyDays: draft.replyDays } : {},
        live: liveDirty ? { pinnedPost: draft.pinnedPost, showSpotify: draft.showSpotify } : {},
      }),
    );
  const setDays = (n: number) => setDraft((d) => ({ ...d, replyDays: Math.max(1, Math.min(30, n)) }));

  const list = posts ?? [];

  return (
    <Page title={st.title}>
      <Group title={s.hours} hint={st.hoursHint}>
        <div className="adm-grid">
          <Text label={s.start} type="time" value={wh.start} onChange={(v) => setWh({ start: v })} error={save.fieldError("workHours.start")} />
          <Text label={s.end} type="time" value={wh.end} onChange={(v) => setWh({ end: v })} error={save.fieldError("workHours.end")} />
        </div>
        <Field label={s.days} error={save.fieldError("workHours.days")} wide>
          {(id) => (
            <div className="adm-days" id={id} role="group" aria-label={s.days}>
              {s.dayNames.map((name, i) => {
                const day = i + 1;
                const on = wh.days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    className="adm-key"
                    aria-pressed={on}
                    onClick={() => setWh({ days: on ? wh.days.filter((x) => x !== day) : [...wh.days, day].sort() })}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          )}
        </Field>
        <Select label={s.tz} value={wh.tz} onChange={(v) => setWh({ tz: v })} options={tzOptions} error={save.fieldError("workHours.tz")} />
      </Group>

      <Group title={s.replyDays}>
        <div className="adm-step" role="group" aria-label={s.replyDays}>
          <button type="button" className="adm-key adm-key-icon" aria-label={st.less} disabled={draft.replyDays <= 1} onClick={() => setDays(draft.replyDays - 1)}>
            −
          </button>
          <output aria-live="polite">{draft.replyDays === 1 ? st.dayOne : fill(st.dayN, { n: draft.replyDays })}</output>
          <button type="button" className="adm-key adm-key-icon" aria-label={st.more} disabled={draft.replyDays >= 30} onClick={() => setDays(draft.replyDays + 1)}>
            +
          </button>
        </div>
        {save.fieldError("replyDays") && <p className="adm-error">{save.fieldError("replyDays")}</p>}
        <div className="adm-told">
          <p className="adm-label">{t.admin.overview.visitorsSee}</p>
          <p aria-live="polite">{line}</p>
        </div>
      </Group>

      <Group title={st.writing}>
        <Select
          label={st.writing}
          hideLabel
          value={draft.pinnedPost}
          onChange={(v) => setDraft((d) => ({ ...d, pinnedPost: v }))}
          options={[
            { value: "", label: l.latest },
            ...list.map((p) => ({ value: p.slug, label: p.title })),
            ...(draft.pinnedPost && !list.some((p) => p.slug === draft.pinnedPost) ? [{ value: draft.pinnedPost, label: draft.pinnedPost }] : []),
          ]}
          error={save.fieldError("pinnedPost")}
        />
      </Group>

      <Group title={st.music}>
        <Toggle label={l.spotify} hint={l.spotifyHint} checked={draft.showSpotify} onChange={(showSpotify) => setDraft((d) => ({ ...d, showSpotify }))} />
      </Group>

      <SaveBar dirty={dirty} saving={save.saving} error={save.error} onRevert={() => (revert(), save.clear())} onSave={onSave} />
    </Page>
  );
}
