"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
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

function Gallery({ images }: { images: NonNullable<Doc>["images"] }) {
  const { lang } = useI18n();
  const [at, setAt] = useState(0);
  const [portrait, setPortrait] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const shots = images.filter((i) => !failed.includes(i.url));
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const index = shots.length ? at % shots.length : 0;
  const shot = shots[index];
  if (!shot) return null;
  const step = (d: number) => setAt((index + d + shots.length) % shots.length);
  return (
    <div
      className="repo-gallery"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.stopPropagation();
          step(e.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <div className="repo-photos" data-pair={portrait && shots.length > 1}>
        <button
          className="repo-picture"
          onClick={() => {
            setExpanded(true);
            dialog.current?.showModal();
          }}
          aria-label={lang === "fr" ? "Agrandir la capture" : "Enlarge screenshot"}
        >
          <Image
            key={shot.url}
            fill
            src={shot.url}
            alt={shot.alt}
            sizes="(max-width: 760px) 100vw, 820px"
            loading="eager"
            onLoad={(e) => {
              const img = e.currentTarget;
              setPortrait(img.naturalWidth / img.naturalHeight < 1.17);
              img.parentElement?.style.setProperty("--shot", "url(" + JSON.stringify(img.currentSrc) + ")");
            }}
            onError={() => setFailed((old) => [...old, shot.url])}
          />
          <span>
            <Expand />
          </span>
        </button>
        {portrait && shots.length > 1 && (
          <button
            className="repo-picture secondary"
            onClick={() => {
              step(1);
              setExpanded(true);
              dialog.current?.showModal();
            }}
            aria-label={lang === "fr" ? "Agrandir la capture suivante" : "Enlarge next screenshot"}
          >
            <Image
              fill
              src={shots[(index + 1) % shots.length].url}
              alt={shots[(index + 1) % shots.length].alt}
              sizes="420px"
              onLoad={(e) =>
                e.currentTarget.parentElement?.style.setProperty(
                  "--shot",
                  "url(" + JSON.stringify(e.currentTarget.currentSrc) + ")",
                )
              }
              onError={() => setFailed((old) => [...old, shots[(index + 1) % shots.length].url])}
            />
            <span>
              <Expand />
            </span>
          </button>
        )}
      </div>
      {shots.length > 1 && (
        <div className="repo-film">
          <button aria-label={lang === "fr" ? "Précédente" : "Previous screenshot"} onClick={() => step(-1)}>
            <Chevron back />
          </button>
          <small>
            {index + 1} / {shots.length}
          </small>
          <button aria-label={lang === "fr" ? "Suivante" : "Next screenshot"} onClick={() => step(1)}>
            <Chevron />
          </button>
        </div>
      )}
      <dialog
        ref={dialog}
        onClose={() => setExpanded(false)}
        onClick={() => dialog.current?.close()}
        aria-label={shot.alt || "GitHub"}
      >
        <button aria-label={lang === "fr" ? "Fermer" : "Close"}>×</button>
        {expanded && <Image src={shot.url} alt={shot.alt} fill sizes="100vw" />}
      </dialog>
    </div>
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
  const tabs = fr ? ["Aperçu", "Historique", "Fichiers", "3D"] : ["Overview", "History", "Files", "3D"];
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
          {f.dir ? <FileMark repo={repo} /> : <i aria-hidden>≡</i>}
          {f.name}
        </a>
      ))}
    </div>
  );
  return (
    <div className="tower-layout" ref={root}>
      <aside className="repo-tower">
        <button onClick={() => setTab(0)} aria-pressed={tab === 0}>
          <i style={shots[0] ? { backgroundImage: 'url("' + shots[0].url + '")' } : undefined} />
          <span>{tabs[0]}</span>
        </button>
        {data?.files
          .filter((f) => f.dir)
          .slice(0, 3)
          .map((f, i) => (
            <a href={f.url} title={f.name} key={f.name} target="_blank" rel="noopener noreferrer">
              <i>
                <b style={{ color: colour(data.languages[i]?.name || repo.language) }} />
              </i>
              <span>{f.name}</span>
            </a>
          ))}
        {[2, 1].map((n) => (
          <button key={n} onClick={() => setTab(n)} aria-pressed={tab === n}>
            <i />
            <span>{tabs[n]}</span>
          </button>
        ))}
      </aside>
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
              {shots.length > 0 ? (
                <Gallery images={shots} />
              ) : doc === undefined ? (
                <div className="repo-loading" role="status">
                  GitHub…
                </div>
              ) : null}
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
                  <code>⑂ {data.branch}</code>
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
          {tab === 3 && (
            <>
              <div className="project-turntable">
                <Machine repo={{ ...repo, preview: shots[0]?.url ?? null }} kind={kindOf(repo)} />
              </div>
              <p className="repo-help">
                {fr
                  ? "Faites glisser pour tourner. Touchez l’écran pour zoomer."
                  : "Drag to rotate. Select the screen to zoom in."}
              </p>
            </>
          )}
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
