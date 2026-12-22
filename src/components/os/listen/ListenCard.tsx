"use client";

import "./listen.css";
import { useI18n } from "@/i18n/client";
import { Chevron, Out } from "@/components/Out";
import { SCREEN, next, seat, stop } from "./player";
import { Television } from "./Television";
import { useListening } from "./useListening";

/**
 * Spotify's player, beside the Dock while a visitor listens. The frame's place
 * is always in the page (moving a frame would start the song again), the card
 * around it only shows once there's something to hear.
 */
function Card() {
  const { t } = useI18n();
  const { song, following, state } = useListening();
  const l = t.shell.listen;
  return (
    <section className="listen" data-state={state} aria-label={l.card} hidden={!song}>
      <div className="listen-frame">
        <div ref={seat} hidden={state === "blocked"} />
        {state === "blocked" && song && (
          <p>
            {l.blocked}{" "}
            <a href={song.url} target="_blank" rel="noopener noreferrer">
              {t.shell.player.openSpotify} <Out />
            </a>
          </p>
        )}
      </div>
      <div className="listen-keys">
        <button type="button" onClick={stop} aria-label={l.close}>
          <svg viewBox="0 0 9 9" width="9" height="9" shapeRendering="crispEdges" fill="currentColor" aria-hidden>
            <path d="M0 0h2v1h1v1h1v1h1V2h1V1h1V0h2v2H8v1H7v1H6v1h1v1h1v1h1v2H7V8H6V7H5V6H4v1H3v1H2v1H0V7h1V6h1V5h1V4H2V3H1V2H0z" />
          </svg>
        </button>
        <button type="button" onClick={next} disabled={!following} aria-label={following ? `${l.next}: ${following.title}` : l.next}>
          <Chevron />
        </button>
      </div>
    </section>
  );
}

/** Whatever plays the songs, for as long as the site is open. */
export const ListenCard = SCREEN === "tv" ? Television : Card;
