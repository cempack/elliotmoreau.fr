"use client";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { loc } from "@/lib/content";
import { useSiteData } from "@/components/os/SiteData";
import { SOCIALS } from "@/lib/socials";
import { parisHM, useClock } from "./lib";
import type { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { Out } from "@/components/Out";
import "./window-view.css";

export function WindowView({ listen }: { listen: ReturnType<typeof useSpotifyStatus> }) {
  const { t, lang, path } = useI18n();
  const time = useClock(parisHM, 10000);
  const data = useSiteData();
  const focus = data.now.focus,
    track = listen.track,
    post = data.posts[0];
  const fr = lang === "fr";
  return (
    <div className="now-window">
      <div className="now-sill">
        <div>
          <time>{time ?? "–:–"}</time>Toulouse, France
        </div>
      </div>
      <div className="now-summary">
        <section>
          <h2>{t.now.widgets.building}</h2>
          <a href={focus.url || SOCIALS.github} target="_blank" rel="noopener noreferrer">
            <i className="now-machine" />
            <div>
              <strong>{focus.name}</strong>
              {loc(focus.title, lang)}
            </div>
            <Out />
          </a>
        </section>
        {track && (
          <section>
            <h2>{listen.playing ? t.now.widgets.listening : fr ? "Dernière écoute" : "Last played"}</h2>
            <a href={track.url || SOCIALS.spotifyUser} target="_blank" rel="noopener noreferrer">
              <i className="now-vinyl" />
              <div>
                <strong>{track.title}</strong>
                {track.artist}
              </div>
              <Out />
            </a>
          </section>
        )}
        {post && (
          <section>
            <h2>{fr ? "Dernier article" : "Latest post"}</h2>
            <Link href={path("/blog/" + post.slug)}>
              <i className="now-scene" />
              <div>
                <strong>{post.title}</strong>
                {post.tags[0]?.name} · {post.reading_time} min
              </div>
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}
