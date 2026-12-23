"use client";

import { useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import { useToast } from "@/components/Toasts";
import { CONTINENTS, loc, type Continent, type PlaceRow } from "@/lib/content";
import { announceContentChange } from "@/lib/contentSync";
import { rpc, type Overview } from "../api";
import { go } from "../route";
import { useDraft, useReason, useSave } from "../useSave";
import { WorldPicker } from "../WorldPicker";
import { CountrySearch } from "../CountrySearch";
import type { Country } from "../countries";
import { fromCountry, placeFor } from "../findCountry";
import { Chevron } from "@/components/Out";
import { Ask, Btn, Empty, Field, Group, MoveBtn, Notice, Page, Pair, SaveBar, Segmented, Select, Text, Toggle, fill } from "../ui";

/** the address of a place that doesn't exist yet */
const NEW = "+";

const blank = (sort: number): PlaceRow => ({
  id: "",
  name: { en: "", fr: "" },
  region: { en: "", fr: "" },
  lat: 0,
  lon: 0,
  status: "want",
  home: false,
  iso: "",
  continent: "europe",
  sort,
});

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);

/**
 * Places: every stop on the Atlas, in its order, and the one being edited
 * beside the list (in its place when it's narrow).
 */
export function TravelsPane({ data, id, onSaved }: { data: Overview; id?: string; onSaved: () => Promise<unknown> }) {
  const { t, lang } = useI18n();
  const tr = t.admin.travels;
  const reason = useReason();
  const places = data.places;
  const [sorting, setSorting] = useState(false);
  const [trouble, setTrouble] = useState("");
  /** an order just asked for, until the server's comes back */
  const [order, setOrder] = useState<string[] | null>(null);
  const listed = order ? order.map((x) => places.find((p) => p.id === x)).filter((p): p is PlaceRow => !!p) : places;
  const place = places.find((p) => p.id === id);
  const fresh = id === NEW;
  const editing = fresh || !!place;

  const move = async (i: number, dir: -1 | 1) => {
    const ids = listed.map((p) => p.id);
    const j = i + dir;
    if (order || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setOrder(ids);
    const res = await rpc("place.reorder", { ids });
    if (res.ok) {
      setTrouble("");
      announceContentChange();
      await onSaved();
    } else setTrouble(reason(res));
    setOrder(null);
  };

  const tag = (p: PlaceRow) => (p.home ? tr.homeTag : p.status === "been" ? tr.been : tr.want);

  return (
    <Page
      title={tr.title}
      wide
      back={editing ? { label: tr.title, onClick: () => go({ pane: "places" }) } : undefined}
      actions={
        <span className={editing ? "adm-only-wide" : undefined}>
          <Btn
            kind={sorting && !editing ? "primary" : "plain"}
            onClick={() => {
              setSorting(editing || !sorting);
              if (editing) go({ pane: "places" });
            }}
          >
            {sorting && !editing ? t.admin.desk.reorderDone : t.admin.desk.reorder}
          </Btn>
          {(editing || !sorting) && !fresh && (
            <Btn kind="primary" onClick={() => go({ pane: "places", id: NEW })}>
              {tr.add}
            </Btn>
          )}
        </span>
      }
    >
      {trouble && <Notice tone="bad">{trouble}</Notice>}
      <div className="adm-split" data-item={editing ? "" : undefined}>
        <div className="adm-split-list">
          <ol className="adm-list" aria-label={tr.title}>
            {listed.map((p, i) => {
              const main = (
                <>
                  <span className="adm-dot" data-kind={p.home ? "home" : p.status} aria-hidden />
                  <span className="adm-row-main">
                    <span className="adm-row-title">{loc(p.name, lang)}</span>
                    <span className="adm-row-sub">
                      {tag(p)}
                      {p.visited ? `, ${p.visited}` : ""}
                    </span>
                  </span>
                </>
              );
              return (
                <li key={p.id} className="adm-item" data-on={p.id === id || undefined}>
                  {sorting && !editing ? (
                    <div className="adm-row">
                      {main}
                      <MoveBtn dir="up" aria-label={`${t.admin.common.up}: ${loc(p.name, lang)}`} disabled={i === 0} onClick={() => move(i, -1)} />
                      <MoveBtn dir="down" aria-label={`${t.admin.common.down}: ${loc(p.name, lang)}`} disabled={i === listed.length - 1} onClick={() => move(i, 1)} />
                    </div>
                  ) : (
                    <button type="button" className="adm-row" onClick={() => go({ pane: "places", id: p.id })} aria-current={p.id === id ? "true" : undefined}>
                      {main}
                      <Chevron />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <div className="adm-split-item">
          {editing ? (
            <Editor key={id} places={places} saved={place ?? null} onSaved={onSaved} />
          ) : (
            <Empty art="globe">{tr.empty}</Empty>
          )}
        </div>
      </div>
    </Page>
  );
}

function Editor({ places, saved, onSaved }: { places: PlaceRow[]; saved: PlaceRow | null; onSaved: () => Promise<unknown> }) {
  const { t, lang } = useI18n();
  const tr = t.admin.travels;
  const c = t.admin.common;
  const { notify } = useToast();
  const reason = useReason();
  const isNew = !saved;
  const empty = useMemo(() => blank(places.length), [places.length]);
  const { draft, setDraft, dirty, revert, commit } = useDraft<PlaceRow>(saved ?? empty);
  const [asking, setAsking] = useState(false);
  const [trouble, setTrouble] = useState("");
  const save = useSave(async () => {
    await onSaved();
    // a new place has an address of its own now
    if (isNew) go({ pane: "places", id: draft.id }, { replace: true, force: true });
  });
  const name = loc(draft.name, lang) || draft.id;
  const set = (patch: Partial<PlaceRow>) => setDraft((d) => ({ ...d, ...patch }));
  // a new place on a slug already in use would save over that place
  const taken = isNew && places.some((p) => p.id === draft.id);

  /** a country picked in the lookup: the one already on the Atlas opens, any other fills the new place in */
  const fillFrom = (country: Country) => {
    const there = placeFor(country, places, slugify);
    if (there) return go({ pane: "places", id: there.id }, { replace: true });
    set({ ...fromCountry(country), id: slugify(country[1]) });
  };

  const remove = async () => {
    setAsking(false);
    const res = await rpc("place.delete", { id: draft.id });
    if (!res.ok) return setTrouble(reason(res));
    notify(fill(tr.deleted, { name }), t.shell.apps.admin);
    announceContentChange();
    go({ pane: "places" }, { replace: true, force: true });
    onSaved();
  };

  const number = (v: string, key: "lat" | "lon") => v !== "" && Number.isFinite(Number(v)) && set({ [key]: Number(v) });

  return (
    <div className="adm-editor">
      <h2 className="adm-editor-title">{isNew ? name || tr.newTitle : name}</h2>
      {trouble && <Notice tone="bad">{trouble}</Notice>}
      {isNew && (
        <Field label={tr.lookup} hint={tr.lookupHint}>
          {(id, d) => (
            <CountrySearch
              id={id}
              describedBy={d}
              lang={lang}
              placeholder={tr.lookupPlaceholder}
              none={tr.lookupNone}
              filled={(n) => fill(tr.lookupFilled, { name: n })}
              tag={(x) => (placeFor(x, places, slugify) ? tr.onAtlas : undefined)}
              onPick={fillFrom}
            />
          )}
        </Field>
      )}
      <Pair
        label={tr.name}
        value={draft.name}
        onChange={(n) => set(isNew && (!draft.id || draft.id === slugify(draft.name.en)) ? { name: n, id: slugify(n.en) } : { name: n })}
        error={save.fieldError("name")}
      />
      <div className="adm-field">
        <span className="adm-label">{tr.status}</span>
        <Segmented
          label={tr.status}
          value={draft.status}
          onChange={(status) => set({ status, home: status === "want" ? false : draft.home })}
          options={[
            { value: "been", label: tr.been },
            { value: "want", label: tr.want },
          ]}
        />
        {save.fieldError("home") && <p className="adm-error">{save.fieldError("home")}</p>}
      </div>
      {draft.status === "been" && <Toggle label={tr.isHome} checked={draft.home} onChange={(home) => set({ home })} />}
      <Pair
        label={tr.note}
        rows={2}
        value={draft.note}
        onChange={(note) => set({ note: note.en || note.fr ? note : undefined })}
        error={save.fieldError("note")}
      />

      <Group title={tr.when} hint={tr.tripHint}>
        <Text
          label={tr.visited}
          hint={tr.visitedHint}
          value={draft.visited ?? ""}
          onChange={(v) => set({ visited: v || undefined })}
          error={save.fieldError("visited")}
        />
        <div className="adm-grid">
          <Text label={t.admin.status.from} type="date" value={draft.tripFrom ?? ""} onChange={(v) => set({ tripFrom: v || undefined })} error={save.fieldError("tripFrom")} />
          <Text label={t.admin.status.to} type="date" value={draft.tripTo ?? ""} onChange={(v) => set({ tripTo: v || undefined })} error={save.fieldError("tripTo")} />
        </div>
      </Group>

      <Group title={tr.position} hint={tr.mapHint}>
        <WorldPicker places={places} value={{ lat: draft.lat, lon: draft.lon }} selected={draft.id} onChange={set} label={tr.position} />
        <div className="adm-grid">
          <Text label={tr.lat} type="number" step="0.01" min={-90} max={90} value={String(draft.lat)} onChange={(v) => number(v, "lat")} error={save.fieldError("lat")} />
          <Text label={tr.lon} type="number" step="0.01" min={-180} max={180} value={String(draft.lon)} onChange={(v) => number(v, "lon")} error={save.fieldError("lon")} />
        </div>
      </Group>

      <Group title={tr.address}>
        <Pair label={tr.region} value={draft.region} onChange={(region) => set({ region })} error={save.fieldError("region")} />
        <div className="adm-grid">
          <Select<Continent>
            label={tr.continent}
            value={draft.continent}
            onChange={(continent) => set({ continent })}
            options={CONTINENTS.map((k) => ({ value: k, label: tr.continents[k] }))}
          />
          <Text
            label={tr.iso}
            value={draft.iso}
            maxLength={2}
            onChange={(v) => set({ iso: v.toUpperCase().replace(/[^A-Z]/g, "") })}
            error={save.fieldError("iso")}
          />
          {isNew && (
            <Text label={tr.id} value={draft.id} mono hint={tr.idHint} onChange={(v) => set({ id: slugify(v) })} error={taken ? tr.idTaken : save.fieldError("id")} />
          )}
        </div>
      </Group>

      {!isNew && !draft.home && (
        <div className="adm-editor-foot">
          <Btn kind="danger" onClick={() => setAsking(true)}>
            {tr.remove}
          </Btn>
        </div>
      )}

      {asking && (
        <Ask title={fill(tr.askDelete, { name })} text={tr.askDeleteText} yes={c.delete} no={c.cancel} onYes={remove} onNo={() => setAsking(false)} />
      )}
      <SaveBar
        dirty={dirty}
        saving={save.saving}
        error={save.error}
        disabled={taken}
        onRevert={() => (revert(), save.clear())}
        onSave={() => commit(() => save.run("place.upsert", { place: draft }))}
      />
    </div>
  );
}
