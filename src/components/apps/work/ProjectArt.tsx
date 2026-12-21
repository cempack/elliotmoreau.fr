"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSound } from "@/lib/sound";
import Image from "next/image";
import dynamic from "next/dynamic";
import type { RepoDetail, RepoInfo, getReadme } from "@/lib/github";
import { useI18n } from "@/i18n/client";
import { Out, Chevron, Expand } from "@/components/Out";
import { kindOf, titleOf, actionOf, plainOf, siteOf } from "./kind";
import { colour } from "./skyline";

const Machine = dynamic(() => import("./machine/Machine").then((m) => m.Machine), { ssr: false });
type Doc = Awaited<ReturnType<typeof getReadme>>;
type Payload = { readme?: Doc; detail?: RepoDetail };
const pending = new Map<string, Promise<Payload>>();
function load(name: string, readme: boolean): Promise<Payload> {
  const url = "/api/repo?name=" + encodeURIComponent(name) + (readme ? "&view=readme" : "");
  const existing = pending.get(url);
  if (existing) return existing;
  const task = fetch(url)
    .then(async (r): Promise<Payload> => (r.ok ? await r.json() : {}))
    .catch(() => ({}))
    .finally(() => pending.delete(url));
  pending.set(url, task);
  return task;
}

// Mount per project. Responses from an earlier selection cannot replace the current one.
function useRepository(name: string, full: boolean) {
  const root = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<Doc>();
  const [data, setData] = useState<RepoDetail | null>();
  useEffect(() => {
    let live = true;
    const start = () => {
      load(name, true).then((r) => {
        if (live) setDoc(r.readme ?? null);
      });
      if (full)
        load(name, false).then((r) => {
          if (live) setData(r.detail ?? null);
        });
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          start();
        }
      },
      { rootMargin: "140px" },
    );
    if (!full && root.current) observer.observe(root.current);
    const timer = full ? window.setTimeout(start, 95) : undefined;
    return () => {
      live = false;
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [name, full]);
  return { root, doc, data };
}
export function FileMark({ repo, open = false }: { repo: RepoInfo; open?: boolean }) {
  return (
    <svg
      className="file-mark"
      aria-hidden
      width="26"
      height="22"
      viewBox="0 0 26 22"
      style={{ color: colour(repo.language) }}
      shapeRendering="crispEdges"
    >
      <path fill="currentColor" opacity=".8" d="M1 2H10V4H23V19H1Z" />
      <path fill="#fff3" d="M1 2H10V3H1Z" />
      <path fill="#171526" d="M2 7H22V18H2Z" />
      <path fill="#faf2db" d="M4 5H20V16H4Z" />
      <path fill="currentColor" d={open ? "M5 9H26L22 20H1Z" : "M1 8H23V20H1Z"} />
      <path fill="#fff5" d={open ? "M5 9H26V10H5Z" : "M1 8H23V9H1Z"} />
      <path fill="#14111c55" d="M1 18H22V20H1Z" />
    </svg>
  );
}

export function Thumbnail({ repo }: { repo: RepoInfo }) {
  const { root, doc } = useRepository(repo.name, false);
  const [broken, setBroken] = useState(false);
  const shot = doc?.images[0];
  return (
    <div ref={root} className="repo-thumb">
      {shot && !broken ? (
        <Image fill alt={shot.alt} sizes="360px" src={shot.url} onError={() => setBroken(true)} />
      ) : (
        <div>
          <FileMark repo={repo} />
          <code>{repo.name}</code>
          <p>{doc?.intro || repo.description}</p>
        </div>
      )}
    </div>
  );
}

function ProjectPreview({ repo, doc }: { repo: RepoInfo; doc: Doc | undefined }) {
  const { lang } = useI18n();
  const fr = lang === "fr";
  const { blip } = useSound();
  const [at, setAt] = useState(0);
  const [turn, setTurn] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const [loaded, setLoaded] = useState("");
  const [expanded, setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const shots = (doc?.images ?? []).filter((s) => !failed.includes(s.url));
  const index = shots.length ? at % shots.length : 0;
  const shot = shots[index];
  function selectShot(next: number) {
    if (next !== index) blip("card");
    setAt(next);
  }
  const step = (delta: number) => selectShot((index + delta + shots.length) % shots.length);
  const caption = shot?.alt?.trim() || (fr ? "Capture" : "Screenshot");
  const showModel = turn || (!shot && doc !== undefined);
  useEffect(() => {
    const rail = thumbs.current;
    const active = rail?.children[index] as HTMLElement | undefined;
    if (rail && active) rail.scrollLeft = active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
  }, [index, showModel, shot?.url]);
  const arrows = shots.length > 1 && (
    <>
      <button aria-label={fr ? "Précédente" : "Previous screenshot"} onClick={() => step(-1)}>
        <Chevron back />
      </button>
      <small>
        {index + 1} / {shots.length}
      </small>
      <button aria-label={fr ? "Suivante" : "Next screenshot"} onClick={() => step(1)}>
        <Chevron />
      </button>
    </>
  );
  return (
    <section
      className="project-preview"
      aria-label={fr ? "Aperçu du projet" : "Project preview"}
      onKeyDown={(e) => {
        if (!showModel && shots.length > 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          e.preventDefault();
          e.stopPropagation();
          step(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      {shot && (
        <div className="project-modes">
          <button aria-pressed={!turn} onClick={() => setTurn(false)}>
            {fr ? "Captures" : "Screenshots"}
          </button>
          <button aria-pressed={turn} onClick={() => setTurn(true)}>
            3D
          </button>
        </div>
      )}
      {showModel ? (
        <div className="project-model">
          <div className="project-turntable">
            <Machine repo={{ ...repo, preview: shot?.url ?? null }} kind={kindOf(repo)} />
          </div>
          <p className="repo-help">
            {fr
              ? "Faites glisser pour tourner. Touchez l’écran pour zoomer."
              : "Drag to rotate. Select the screen to zoom in."}
          </p>
        </div>
      ) : shot ? (
        <div className="repo-gallery">
          <button
            className="repo-picture"
            aria-busy={loaded !== shot.url}
            onClick={() => {
              blip("zoom");
              setExpanded(true);
              dialog.current?.showModal();
            }}
            aria-label={fr ? "Agrandir la capture" : "Enlarge screenshot"}
          >
            <Image
              key={shot.url}
              fill
              src={shot.url}
              alt={shot.alt}
              sizes="(max-width:780px) 96vw, 650px"
              loading="eager"
              onLoad={() => setLoaded(shot.url)}
              onError={() => setFailed((old) => [...old, shot.url])}
            />
            <span>
              <Expand />
            </span>
          </button>
          {shots.length > 1 && (
            <div className="project-tray">
              <div className="project-thumbs" ref={thumbs}>
                {shots.map((s, i) => (
                  <button
                    key={s.url}
                    aria-pressed={i === index}
                    aria-label={(fr ? "Capture " : "Screenshot ") + (i + 1)}
                    onClick={() => selectShot(i)}
                  >
                    <Image fill src={s.url} alt="" sizes="88px" />
                  </button>
                ))}
              </div>
              <div className="repo-film">{arrows}</div>
            </div>
          )}
          <dialog
            ref={dialog}
            onClose={() => {
              blip("close");
              setExpanded(false);
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) dialog.current?.close();
            }}
            aria-label={caption}
          >
            <button
              className="project-exit"
              onClick={() => dialog.current?.close()}
              aria-label={fr ? "Fermer" : "Close"}
            >
              ×
            </button>
            {expanded && (
              <Image
                src={shot.url}
                alt={shot.alt}
                fill
                sizes="100vw"
                onClick={() => dialog.current?.close()}
              />
            )}
            {arrows && <div className="repo-film">{arrows}</div>}
          </dialog>
        </div>
      ) : (
        <div className="repo-loading" role="status">
          GitHub…
        </div>
      )}
    </section>
  );
}

export function Inspector({ repo, save }: { repo: RepoInfo; save: ReactNode }) {
  const { t, lang } = useI18n();
  const fr = lang === "fr";
  const { root, doc, data } = useRepository(repo.name, true);
  const [tab, setTab] = useState(0);
  const date = (v: string) =>
    v
      ? new Date(v).toLocaleDateString(lang, {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        })
      : "";
  const tabs = fr ? ["Aperçu", "Historique", "Fichiers"] : ["Overview", "History", "Files"];
  const bytes = data?.languages.reduce((n, l) => n + l.bytes, 0) ?? 0;
  const shots = doc?.images ?? [];
  const intro = doc?.intro;
  const github = (
    <a className="repo-git" href={repo.url} target="_blank" rel="noopener noreferrer">
      GitHub <Out />
    </a>
  );
  const files = (
    <div className="repo-files">
      {data?.files.map((f) => (
        <a key={f.name} href={f.url} target="_blank" rel="noopener noreferrer">
          {f.dir ? (
            <FileMark repo={repo} />
          ) : (
            <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor">
              <path d="M4 1.5h6L14 6v10.5H4zM10 2v4h4M6.5 9h5m-5 3h4" />
            </svg>
          )}
          {f.name}
        </a>
      ))}
    </div>
  );
  return (
    <div className="project-detail" ref={root}>
      <ProjectPreview repo={repo} doc={doc} />
      <div className="repo-inspector">
        <header>
          <div className="repo-byline">
            <i style={{ background: colour(repo.language) }} />
            {repo.language} <span>·</span> {date(repo.pushedAt)}
            {repo.stars > 0 && <small>★ {repo.stars}</small>}
          </div>
          <div className="repo-name">
            <h2>{titleOf(repo)}</h2>
            {save}
            {github}
          </div>
          <p>{plainOf(repo, lang)}</p>
          {siteOf(repo) && (
            <a className="repo-site" href={siteOf(repo)} target="_blank" rel="noopener noreferrer">
              {t.work.actions[actionOf(repo, kindOf(repo))]} <Out />
            </a>
          )}
        </header>
        <div className="repo-sections">
          {tabs.map((label, i) => (
            <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
              {label}
            </button>
          ))}
        </div>
        <section className="repo-content" aria-live="polite">
          {tab === 0 && (
            <>
              {data?.commits[0] && (
                <a
                  className="repo-last"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={repo.url + "/commit/" + data.commits[0].sha}
                >
                  <code>{data.commits[0].sha.slice(0, 7)}</code> {data.commits[0].title}
                </a>
              )}
              {bytes > 0 && (
                <details className="repo-langs">
                  <summary>
                    {fr ? "Langages" : "Languages"} ({data?.languages.length})
                  </summary>
                  {data?.languages.map((l) => (
                    <small key={l.name}>
                      {l.name} <span>{((l.bytes / bytes) * 100).toFixed(1)}%</span>
                    </small>
                  ))}
                </details>
              )}
              {(intro || doc?.example) && (
                <div className="repo-readme">
                  <a href={repo.url + "#readme"} target="_blank" rel="noopener noreferrer">
                    README <Out />
                  </a>
                  {intro && intro !== plainOf(repo, lang) && <p>{intro}</p>}
                  {doc?.example && <pre>{doc.example}</pre>}
                </div>
              )}
              {!shots.length && !intro && !doc?.example && doc !== undefined && files}
              {data?.release && (
                <a href={data.release.url} target="_blank" rel="noopener noreferrer" className="repo-site">
                  {data.release.tag} · {date(data.release.at)} <Out />
                </a>
              )}
            </>
          )}
          {tab === 1 && (
            <div className="repo-log">
              {data && (
                <div className="repo-branch">
                  <code>{data.branch}</code>
                  {data.license && <span>{data.license}</span>}
                  {data.issues > 0 && (
                    <span>
                      {data.issues} {fr ? "tickets ouverts" : "open issues"}
                    </span>
                  )}
                </div>
              )}
              {data?.commits.map((c) => (
                <a key={c.sha} href={repo.url + "/commit/" + c.sha} target="_blank" rel="noopener noreferrer">
                  <time>{date(c.date)}</time>
                  <strong>{c.title}</strong>
                  <code>{c.sha.slice(0, 7)}</code>
                </a>
              ))}
            </div>
          )}
          {tab === 2 && files}
          {(tab === 1 || tab === 2) && (!data || (tab === 1 ? !data.commits.length : !data.files.length)) && (
            <p role="status" className="repo-help">
              {data === undefined ? (
                "GitHub…"
              ) : (
                <a href={repo.url} target="_blank" rel="noopener noreferrer">
                  {fr ? "Voir sur GitHub" : "View on GitHub"} <Out />
                </a>
              )}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
