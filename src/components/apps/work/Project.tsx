"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSkyLight } from "@/components/os/SkyStage";
import { QUARTER, useQuarterHour } from "@/hooks/useQuarterHour";
import { useI18n } from "@/i18n/client";
import type { RepoInfo } from "@/lib/github";
import { useSound } from "@/lib/sound";
import { Icon } from "./icons";
import { actionOf, kindOf, plainOf, siteOf, titleOf } from "./kind";
import { fmt, plural } from "./model";
import { useRepository, useYear, type Doc } from "./repository";
import { colour, layout, paint } from "./skyline";

/** "3 days ago", in words anyone reads (empty on the server: it depends on now) */
function useAgo(iso: string) {
  const { t, lang } = useI18n();
  const a = t.work.ago;
  const quarter = useQuarterHour();
  if (!quarter || !iso) return "";
  const days = Math.floor((quarter * QUARTER - (Date.parse(iso) || 0)) / 86_400_000);
  const p = (n: number, one: string, other: string) => plural(lang, n, one, other);
  if (days < 1) return a.today;
  if (days < 2) return a.yesterday;
  if (days < 7) return p(days, a.daysOne, a.daysOther);
  if (days < 35) return p(Math.floor(days / 7), a.weeksOne, a.weeksOther);
  if (days < 365) return p(Math.max(1, Math.floor(days / 30.4)), a.monthsOne, a.monthsOther);
  return p(Math.floor(days / 365), a.yearsOne, a.yearsOther);
}

/** What's on a disk: pictures, what it is, where to open it, and how it's going. */
export function Project({ repo, all, pick, inCity }: { repo: RepoInfo; all: RepoInfo[]; pick: (name: string) => void; inCity: () => void }) {
  const { t, lang } = useI18n();
  const w = t.work;
  const f = w.facts;
  const { doc, data } = useRepository(repo.name);
  const kind = kindOf(repo);
  const action = actionOf(repo, kind);
  const ago = useAgo(repo.pushedAt);
  const next = all[(all.indexOf(repo) + 1) % all.length];
  const bytes = data?.languages.reduce((n, l) => n + l.bytes, 0) ?? 0;
  const date = (v: string) => (v ? new Date(v).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
  const plain = plainOf(repo, lang);
  const year = useYear(repo.name);
  const [failed, setFailed] = useState<string[]>([]);
  const shots = (doc?.images ?? []).filter((s) => !failed.includes(s.url));
  const shares = data?.languages.map((l) => ({ name: l.name, part: l.bytes / bytes })).filter((l) => l.part >= 0.005) ?? [];
  const tabbed = <span className="sr-only">{w.actions.newTab}</span>;

  return (
    <article className="disk-page" tabIndex={-1} aria-label={titleOf(repo)} data-lenis-prevent>
      <div className="disk-top" data-pictures={shots.length > 0 || undefined}>
        <div className="disk-what">
          <p className="disk-kind">
            <i style={{ background: colour(repo.language) }} aria-hidden />
            {w.kinds[kind].one}
            {repo.language && <span>{repo.language}</span>}
          </p>
          <h2>{titleOf(repo)}</h2>
          {plain && <p className="disk-plain">{plain}</p>}
          <div className="disk-keys">
            <a className="pc-key" data-main href={action === "code" ? repo.url : siteOf(repo)} target="_blank" rel="noopener noreferrer">
              {w.actions[action]} <Icon name="out" />
              {tabbed}
            </a>
            {action !== "code" && (
              <a className="pc-key" href={repo.url} target="_blank" rel="noopener noreferrer">
                {w.actions.source} <Icon name="out" />
                {tabbed}
              </a>
            )}
          </div>
        </div>
        <button type="button" className="disk-building" onClick={inCity} aria-label={w.building} title={w.building}>
          <Building repo={repo} all={all} />
        </button>
        {shots.length > 0 && <Pictures repo={repo} shots={shots} failed={(url) => setFailed((old) => [...old, url])} />}
      </div>

      <section className="disk-going">
        <h3>{f.going}</h3>
        {year && (
          <figure className="disk-year">
            <div aria-hidden>
              {year.weeks.map((n, i) => (
                <i key={i} style={{ "--n": n ? Math.max(1, Math.round((n / Math.max(...year.weeks)) * 6)) : 0 } as React.CSSProperties} />
              ))}
            </div>
            <figcaption>{plural(lang, year.total, f.yearOne, f.yearOther)}</figcaption>
          </figure>
        )}
        <dl className="disk-facts">
          <div>
            <dt>{f.updated}</dt>
            <dd>{ago || "\u00a0"}</dd>
          </div>
          {data?.release && (
            <div>
              <dt>{f.release}</dt>
              <dd>
                <a className="pc-link" href={data.release.url} target="_blank" rel="noopener noreferrer">
                  {data.release.tag}
                </a>{" "}
                · {date(data.release.at)}
              </dd>
            </div>
          )}
          {repo.stars > 0 && (
            <div>
              <dt>{f.stars}</dt>
              <dd>{repo.stars}</dd>
            </div>
          )}
          {!!data?.issues && (
            <div>
              <dt>{f.issues}</dt>
              <dd>{data.issues}</dd>
            </div>
          )}
          {data?.license && (
            <div>
              <dt>{f.license}</dt>
              <dd>{data.license}</dd>
            </div>
          )}
        </dl>
        {data === undefined && (
          <p className="disk-wait" role="status">
            {w.loading}
          </p>
        )}
        {data === null && <p className="disk-wait">{w.unreachable}</p>}
      </section>

      {shares.length > 0 && (
        <section>
          <h3>{f.madeWith}</h3>
          <div className="disk-bar" aria-hidden>
            {shares.map((l) => (
              <i key={l.name} style={{ flexGrow: l.part, background: colour(l.name) }} />
            ))}
          </div>
          <ul className="disk-shares">
            {shares.map((l) => (
              <li key={l.name}>
                <i style={{ background: colour(l.name) }} aria-hidden />
                {l.name} <span>{(l.part * 100).toLocaleString(lang, { maximumFractionDigits: l.part < 0.1 ? 1 : 0 })} %</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {((doc?.intro && doc.intro !== plain) || doc?.example) && (
        <section>
          <h3>{w.readme}</h3>
          {doc.intro && doc.intro !== plain && <p className="disk-read">{doc.intro}</p>}
          {doc.example && (
            <pre data-lenis-prevent tabIndex={0}>
              {doc.example}
            </pre>
          )}
        </section>
      )}

      {data && (data.commits.length > 0 || data.files.length > 0) && (
        <div className="disk-lists">
          {data.commits.length > 0 && (
            <section>
              <h3>{w.history}</h3>
              <ol className="disk-list">
                {data.commits.map((c) => (
                  <li key={c.sha}>
                    <a href={`${repo.url}/commit/${c.sha}`} target="_blank" rel="noopener noreferrer">
                      <span>{c.title}</span>
                      <time dateTime={c.date}>{date(c.date)}</time>
                    </a>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {data.files.length > 0 && (
            <section>
              <h3>{w.files}</h3>
              <ul className="disk-list" data-files>
                {data.files.slice(0, 24).map((x) => (
                  <li key={x.name}>
                    <a href={x.url} target="_blank" rel="noopener noreferrer">
                      <Icon name={x.dir ? "folder" : "file"} />
                      <span>{x.name}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {all.length > 1 && (
        <button type="button" className="disk-next" onClick={() => pick(next.name)}>
          <Icon name="disk" px={3} />
          <span>
            <small>{w.next}</small>
            <strong>{titleOf(next)}</strong>
          </span>
          <Icon name="right" />
        </button>
      )}
    </article>
  );
}

/** the pictures its README shows, one screen each; a swipe, a key or a button goes on */
function Pictures({ repo, shots, failed }: { repo: RepoInfo; shots: NonNullable<Doc>["images"]; failed: (url: string) => void }) {
  const w = useI18n().t.work;
  const { blip } = useSound();
  const [at, setAt] = useState(0);
  const [big, setBig] = useState(false);
  const reel = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const n = shots.length;
  const i = Math.min(at, Math.max(0, n - 1));
  const name = titleOf(repo);

  const go = (to: number) => {
    const next = (to + n) % n;
    blip("card");
    setAt(next);
    const el = reel.current;
    el?.scrollTo({ left: next * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (n < 2 || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    go(i + (e.key === "ArrowRight" ? 1 : -1));
  };
  const steps = n > 1 && (
    <div className="disk-steps">
      <button type="button" className="pc-key" data-square aria-label={w.prevPicture} onClick={() => go(i - 1)}>
        <Icon name="left" />
      </button>
      <span aria-hidden>
        {i + 1}/{n}
      </span>
      <button type="button" className="pc-key" data-square aria-label={w.nextPicture} onClick={() => go(i + 1)}>
        <Icon name="right" />
      </button>
    </div>
  );

  return (
    <section className="disk-pictures" aria-label={w.pictures} onKeyDown={onKey}>
      <div
        ref={reel}
        className="disk-reel"
        data-lenis-prevent
        onScroll={(e) => {
          const el = e.currentTarget;
          const now = Math.round(el.scrollLeft / el.clientWidth);
          if (now !== at && Math.abs(el.scrollLeft - now * el.clientWidth) < 2) setAt(now);
        }}
      >
        {shots.map((s, k) => (
          <button
            key={s.url}
            type="button"
            tabIndex={k === i ? 0 : -1}
            aria-label={fmt(w.enlarge, { n: k + 1 })}
            onClick={() => {
              blip("zoom");
              setAt(k);
              setBig(true);
              dialog.current?.showModal();
            }}
          >
            {Math.abs(k - i) < 2 && (
              <Image fill src={s.url} alt={s.alt || fmt(w.picture, { n: k + 1, title: name })} sizes="(max-width: 1023px) 96vw, 560px" loading={k ? "lazy" : "eager"} onError={() => failed(s.url)} />
            )}
          </button>
        ))}
      </div>
      {steps}
      <dialog
        ref={dialog}
        className="disk-big"
        aria-label={fmt(w.picture, { n: i + 1, title: name })}
        onClose={() => {
          blip("close");
          setBig(false);
        }}
        onClick={(e) => !(e.target as Element).closest("button") && dialog.current?.close()}
      >
        {big && shots[i] && <Image fill src={shots[i].url} alt={shots[i].alt || fmt(w.picture, { n: i + 1, title: name })} sizes="100vw" />}
        <button type="button" className="pc-key" data-square aria-label={w.closePicture} onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
        {steps}
      </dialog>
    </section>
  );
}

/** its building from Code City, on its own, in the hour's light */
function Building({ repo, all }: { repo: RepoInfo; all: RepoInfo[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const light = useSkyLight();
  const lots = useMemo(() => layout(all), [all]);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) paint(ctx, lots, light, repo.name);
  }, [lots, light, repo]);
  return <canvas ref={ref} width="230" height="290" aria-hidden />;
}
