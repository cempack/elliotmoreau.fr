"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { L10n } from "@/lib/content";
import { useI18n } from "@/i18n/client";
import { Picker } from "@/components/Picker";
import { Chevron } from "@/components/Out";
import { Icon } from "./icons";
import { River } from "./sky/River";
import { steady } from "./sky/toulouse";
import { useNow } from "./sky/useNow";

/**
 * The admin's parts. Three rules make a screen readable at a glance:
 * indigo is pressed (filled, outlined or underlined), white is typed in or
 * picked, and everything else is read. Plain controlled inputs; errors
 * arrive from the server by field name.
 */

export const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));

/** "3 min ago" / "in 2 h" from an ISO date or epoch ms */
export function useAgo() {
  const { t } = useI18n();
  const a = t.admin.time;
  return (at: string | number, now = Date.now()) => {
    const ms = now - (typeof at === "number" ? at : Date.parse(at));
    const abs = Math.abs(ms);
    if (abs < 60_000) return a.now;
    const [n, past, unit] =
      abs < 3_600_000
        ? [Math.round(abs / 60_000), a.min, a.units.min]
        : abs < 86_400_000
          ? [Math.round(abs / 3_600_000), a.hour, a.units.hour]
          : [Math.round(abs / 86_400_000), a.day, a.units.day];
    return ms >= 0 ? fill(past, { n }) : fill(a.in, { t: `${n} ${unit}` });
  };
}

/* ───────────── a section's page ───────────── */

/** the river as it is right now, across the top of every page that has no hour of its own */
function NowRiver() {
  return <River from={steady(useNow())} tall="strip" />;
}

export function Page({
  title,
  lede,
  back,
  actions,
  sky,
  children,
}: {
  /** left out where the picture above carries it */
  title?: string;
  lede?: string;
  /** the way back to the list, on screens where the list and the item take turns */
  back?: { label: string; onClick: () => void };
  actions?: React.ReactNode;
  /** what's across the top instead of the river as it is now */
  sky?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="adm-page" data-back={back ? "" : undefined}>
      {sky ?? <NowRiver />}
      {back && (
        <button type="button" className="adm-back" onClick={back.onClick}>
          <Icon of="back" />
          {back.label}
        </button>
      )}
      <div className="adm-main">
        {title && (
          <header className="adm-head">
            <h1 className="adm-title">{title}</h1>
            {actions && <div className="adm-head-actions">{actions}</div>}
          </header>
        )}
        <div className="adm-body">
          {lede && <p className="adm-lede">{lede}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}

/** a part of a page: what it is on the left, its fields on the right (one above the other when it's narrow) */
export function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section className="adm-group" aria-labelledby={id}>
      <div className="adm-group-head">
        <h2 id={id} className="adm-h2">
          {title}
        </h2>
        {hint && <p className="adm-hint">{hint}</p>}
      </div>
      <div className="adm-group-body">{children}</div>
    </section>
  );
}

/** the sign for "this needs you" */
export const Warning = () => (
  <svg className="adm-warning" viewBox="0 0 20 20" aria-hidden>
    <path d="M10 2.6 18.2 17H1.8Z" />
    <path d="M10 8v4M10 14.4v.1" />
  </svg>
);

/** something to know before going on: what's wrong (warn: something isn't set up; bad: something failed), and what to do about it */
export function Notice({
  tone = "info",
  title,
  children,
  action,
}: {
  tone?: "info" | "warn" | "bad";
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="adm-notice" data-tone={tone} role={tone === "bad" ? "alert" : "status"}>
      {tone !== "info" && <Warning />}
      <div className="adm-notice-text">
        {title && <p className="adm-notice-title">{title}</p>}
        <p>{children}</p>
      </div>
      {action}
    </div>
  );
}

export const Empty = ({ children, art }: { children: React.ReactNode; art?: string }) => (
  <div className="adm-empty">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {art && <img src={`/desk/${art}.png`} alt="" width={88} height={88} />}
    <p>{children}</p>
  </div>
);

/** still loading, or it failed and can be tried again */
export function Waiting({ error, onRetry, children }: { error?: string; onRetry: () => void; children?: React.ReactNode }) {
  const { t } = useI18n();
  if (error)
    return (
      <Notice tone="bad" action={<Btn onClick={onRetry}>{t.admin.lock.retry}</Btn>}>
        {error}
      </Notice>
    );
  return (
    <p className="adm-loading" role="status">
      <i className="adm-boat" />
      <span className="sr-only">{children ?? t.admin.common.loading}</span>
    </p>
  );
}

/* ───────────── keys ───────────── */

export function Btn({
  children,
  kind = "plain",
  className = "",
  ...rest
}: { children: React.ReactNode; kind?: "plain" | "primary" | "danger" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`adm-key ${className}`} data-kind={kind} {...rest}>
      {children}
    </button>
  );
}

/** a small arrow for moving something up or down its list */
export function MoveBtn({ dir, ...rest }: { dir: "up" | "down" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="adm-key adm-key-icon" data-dir={dir} {...rest}>
      <Chevron />
    </button>
  );
}

/* ───────────── fields ───────────── */

type FieldProps = {
  label: string;
  hint?: string;
  error?: string;
  wide?: boolean;
  /** what's above already says it: the label is for screen readers only */
  hideLabel?: boolean;
  children: (id: string, describedBy?: string) => React.ReactNode;
};

export function Field({ label, hint, error, wide, hideLabel, children }: FieldProps) {
  const id = useId();
  const hintId = hint || error ? `${id}-d` : undefined;
  return (
    <div className="adm-field" data-wide={wide || undefined}>
      <label className={hideLabel ? "sr-only" : "adm-label"} htmlFor={id}>
        {label}
      </label>
      {children(id, hintId)}
      {(error || hint) && (
        <p id={hintId} className={error ? "adm-error" : "adm-hint"}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function Text({
  label,
  value,
  onChange,
  hint,
  error,
  wide,
  type = "text",
  mono,
  hideLabel,
  ...rest
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  error?: string;
  wide?: boolean;
  hideLabel?: boolean;
  mono?: boolean;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  return (
    <Field label={label} hint={hint} error={error} wide={wide} hideLabel={hideLabel}>
      {(id, d) => (
        <input
          id={id}
          aria-describedby={d}
          aria-invalid={error ? true : undefined}
          className="adm-input"
          data-mono={mono || undefined}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...rest}
        />
      )}
    </Field>
  );
}

/** a text field that grows with what's in it, so nothing typed is ever cut off */
export function Area({
  value,
  onChange,
  rows = 1,
  single,
  className = "",
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  /** a line of its own: Enter doesn't add another */
  single?: boolean;
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value">) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // browsers without field-sizing: measured by hand
  useEffect(() => {
    const el = ref.current;
    if (!el || CSS.supports("field-sizing", "content")) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      className={`adm-input adm-area ${className}`}
      rows={rows}
      style={{ "--rows": rows } as React.CSSProperties}
      value={value}
      onChange={(e) => onChange(single ? e.target.value.replace(/\n+/g, " ") : e.target.value)}
      {...rest}
      onKeyDown={(e) => {
        if (single && e.key === "Enter") e.preventDefault();
        rest.onKeyDown?.(e);
      }}
    />
  );
}

/** an English / French pair, side by side (one above the other on phones) */
export function Pair({
  label,
  value,
  onChange,
  hint,
  error,
  rows = 1,
  hideLabel,
}: {
  label: string;
  value: L10n | undefined;
  onChange: (v: L10n) => void;
  hint?: string;
  error?: string;
  /** more than one: paragraphs, with line breaks */
  rows?: number;
  hideLabel?: boolean;
}) {
  const { t } = useI18n();
  const v = value ?? { en: "", fr: "" };
  const id = useId();
  return (
    <div className="adm-field" data-wide="" role="group" aria-labelledby={`${id}-l`}>
      <span id={`${id}-l`} className={hideLabel ? "sr-only" : "adm-label"}>
        {label}
      </span>
      <div className="adm-pair">
        {(["en", "fr"] as const).map((l) => (
          <label key={l} className="adm-pair-cell">
            <span className="adm-lang" title={l === "en" ? t.admin.common.en : t.admin.common.fr}>
              {l.toUpperCase()}
            </span>
            <Area
              rows={rows}
              single={rows === 1}
              value={v[l]}
              lang={l}
              aria-invalid={error ? true : undefined}
              onChange={(x) => onChange({ ...v, [l]: x })}
            />
          </label>
        ))}
      </div>
      {(error || hint) && <p className={error ? "adm-error" : "adm-hint"}>{error || hint}</p>}
    </div>
  );
}

export function Select<T extends string>({
  label,
  value,
  onChange,
  options,
  hint,
  error,
  wide,
  hideLabel,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: readonly { value: T; label: string }[];
  hint?: string;
  error?: string;
  wide?: boolean;
  hideLabel?: boolean;
}) {
  return (
    <Field label={label} hint={hint} error={error} wide={wide} hideLabel={hideLabel}>
      {(id, d) => (
        <span className="adm-pick">
          <Picker id={id} describedBy={d} invalid={!!error} value={value} options={options} onChange={onChange} />
        </span>
      )}
    </Field>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="adm-toggle">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="adm-switch" aria-hidden />
      <span className="adm-toggle-text">
        {label}
        {hint && <span className="adm-hint">{hint}</span>}
      </span>
    </label>
  );
}

/** one of a few, all in view */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  /** `art`: a picture over the name */
  options: readonly { value: T; label: string; short?: string; art?: string }[];
}) {
  const name = useId();
  return (
    <div className="adm-seg" role="radiogroup" aria-label={label} data-art={options.some((o) => o.art) || undefined}>
      {options.map((o) => (
        <label key={o.value} data-on={o.value === value || undefined}>
          <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {o.art && <img src={o.art} alt="" width={66} height={66} />}
          {o.short ? (
            <>
              <span className="adm-seg-long">{o.label}</span>
              <span className="adm-seg-short" aria-hidden>
                {o.short}
              </span>
            </>
          ) : (
            <span>{o.label}</span>
          )}
        </label>
      ))}
    </div>
  );
}

/* ───────────── lists ───────────── */

/**
 * A short list edited in place: each thing is one line that opens into its
 * fields, with its moves and its removal inside.
 */
export function Items<T>({
  items,
  onChange,
  make,
  addLabel,
  title,
  sub,
  render,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  make: () => T;
  addLabel: string;
  title: (item: T) => string;
  sub?: (item: T) => string | undefined;
  render: (item: T, set: (patch: Partial<T>) => void, i: number) => React.ReactNode;
}) {
  const { t } = useI18n();
  const c = t.admin.common;
  const [open, setOpen] = useState<number | null>(null);
  const move = (i: number, j: number) => {
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
    setOpen(j);
  };
  return (
    <div className="adm-items">
      {items.length > 0 && (
        <ol className="adm-list">
          {items.map((item, i) => (
            <li key={i} className="adm-item" data-open={open === i || undefined}>
              <button type="button" className="adm-row" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                <span className="adm-row-main">
                  <span className="adm-row-title">{title(item) || t.admin.desk.untitled}</span>
                  {sub?.(item) && <span className="adm-row-sub">{sub(item)}</span>}
                </span>
                <Chevron />
              </button>
              {open === i && (
                <div className="adm-item-edit">
                  {render(item, (patch) => onChange(items.map((x, k) => (k === i ? { ...x, ...patch } : x))), i)}
                  <div className="adm-item-foot">
                    <MoveBtn dir="up" aria-label={c.up} title={c.up} disabled={i === 0} onClick={() => move(i, i - 1)} />
                    <MoveBtn dir="down" aria-label={c.down} title={c.down} disabled={i === items.length - 1} onClick={() => move(i, i + 1)} />
                    <Btn
                      kind="danger"
                      onClick={() => {
                        setOpen(null);
                        onChange(items.filter((_, k) => k !== i));
                      }}
                    >
                      {c.remove}
                    </Btn>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      <Btn
        onClick={() => {
          onChange([...items, make()]);
          setOpen(items.length);
        }}
      >
        {addLabel}
      </Btn>
    </div>
  );
}

/* ───────────── asking, saving ───────────── */

/** a question that has to be answered before something can't be taken back */
export function Ask({
  title,
  text,
  yes,
  no,
  danger = true,
  onYes,
  onNo,
}: {
  title: string;
  text: string;
  yes: string;
  no: string;
  danger?: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="adm-ask"
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-d`}
      onCancel={(e) => {
        e.preventDefault();
        onNo();
      }}
      onClick={(e) => e.target === e.currentTarget && onNo()}
    >
      <div>
        <h2 id={`${id}-t`} className="adm-h2">
          {title}
        </h2>
        <p id={`${id}-d`}>{text}</p>
        <div className="adm-ask-keys">
          <Btn onClick={onNo} autoFocus>
            {no}
          </Btn>
          <Btn kind={danger ? "danger" : "primary"} onClick={onYes}>
            {yes}
          </Btn>
        </div>
      </div>
    </dialog>
  );
}

/** Undo / Save, at the foot of the page while there's something to save. ⌘S saves too. */
export function SaveBar({
  dirty,
  saving,
  onSave,
  onRevert,
  error,
  disabled,
}: {
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onRevert: () => void;
  error?: string;
  /** there are changes, but they can't be saved as they are */
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const c = t.admin.common;
  const can = dirty && !saving && !disabled;
  const save = useRef(onSave);
  useEffect(() => {
    save.current = onSave;
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "s" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (can) save.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [can]);
  const shown = dirty || !!error;
  return (
    <div className="adm-save" data-shown={shown || undefined} inert={!shown}>
      <div className="adm-save-bar">
        <p role="status" aria-live="polite" data-error={error ? "" : undefined}>
          {error || (dirty ? c.unsaved : "")}
        </p>
        <Btn onClick={onRevert} disabled={!dirty || saving}>
          {c.revert}
        </Btn>
        <Btn kind="primary" onClick={onSave} disabled={!can}>
          {saving ? c.saving : c.save}
        </Btn>
      </div>
    </div>
  );
}
