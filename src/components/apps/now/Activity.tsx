import { Fragment, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { useNowContent } from "@/components/os/SiteData";
import { loc } from "@/lib/content";
import { TodaySky } from "./Day";
import { icons, localStamp, useChannels, type Sources } from "./signals";
import "./activity.css";

export function Activity(sources: Sources) {
  const { lang } = useI18n(),
    fr = lang === "fr";
  const { channels, names } = useChannels(sources);
  const { focus, updated } = useNowContent();
  const [filter, setFilter] = useState(0);
  const events = channels
    .slice(0, 3)
    .flatMap((signals, kind) =>
      filter && filter !== kind + 1
        ? []
        : signals
            .filter((item) => item.at)
            .map((item) => ({ ...item, kind, day: localStamp(item.at, fr, "day") })),
    )
    .sort((a, b) => Date.parse(b.at!) - Date.parse(a.at!));
  return (
    <div className="activity-view">
      <div className="activity-page">
        <aside className="activity-today">
          <TodaySky day={sources.day} />
          <section className="activity-note">
            <div>
              <span>{fr ? "En chantier" : "Working on"}</span>
              <time dateTime={updated}>{localStamp(updated, fr, "day")}</time>
            </div>
            <h3>
              {focus.url ? (
                <a href={focus.url} target="_blank" rel="noopener noreferrer">
                  {focus.name}
                </a>
              ) : (
                focus.name
              )}
            </h3>
            <p>{loc(focus.title, lang)}</p>
            <p>{loc(focus.body, lang)}</p>
          </section>
        </aside>
        <section className="activity-log">
          <div className="activity-filters">
            {[fr ? "Tout" : "All", ...names.slice(0, 3)].map((name, i) => (
              <button key={name} onClick={() => setFilter(i)} aria-pressed={filter === i}>
                {name}
              </button>
            ))}
          </div>
          <div className="activity-stream" key={filter}>
            {!events.length && <p>{fr ? "Aucune activité récente." : "No recent activity."}</p>}
            {events.map(({ kind, at, day, image, title, body, url }, i) => {
              const row = (
                <>
                  <span
                    className="activity-icon"
                    style={{ backgroundImage: "url(/desk/" + icons[kind] + ".png)" }}
                  >
                    {kind === 0 && image && (
                      // Spotify provides a 64-pixel thumbnail.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        loading="lazy"
                        src={image}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.hidden = true;
                        }}
                      />
                    )}
                  </span>
                  <span className="activity-item">
                    <span className="sr-only">{names[kind]}</span>
                    <strong>{title}</strong>
                    <span>{body}</span>
                  </span>
                  {at?.includes("T") && <time dateTime={at}>{localStamp(at, fr, "time")}</time>}
                </>
              );
              return (
                <Fragment key={i}>
                  {events[i - 1]?.day !== day && <h3>{day}</h3>}
                  {url?.startsWith("/") ? (
                    <Link className="activity-event" prefetch={false} href={url}>
                      {row}
                    </Link>
                  ) : url ? (
                    <a className="activity-event" target="_blank" rel="noopener noreferrer" href={url}>
                      {row}
                    </a>
                  ) : (
                    <div className="activity-event">{row}</div>
                  )}
                </Fragment>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
