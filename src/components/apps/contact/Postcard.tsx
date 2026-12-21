"use client";
import { useI18n } from "@/i18n/client";
import "./postcard.css";

export const views = ["day", "sunset", "night"];
export function Postcard({ view }: { view: number }) {
  return (
    <div className="postal-print" style={{ backgroundImage: "url(/studio/" + views[view] + ".png)" }}>
      <i>Bonjour de</i>
      <strong>TOULOUSE</strong>
    </div>
  );
}

export function Postcards({
  view,
  choose,
  write,
  hasDraft,
}: {
  view: number;
  choose: (index: number) => void;
  write: (plain: boolean) => void;
  hasDraft: boolean;
}) {
  const { lang } = useI18n(),
    fr = lang === "fr";
  return (
    <div className="postal-counter">
      <button
        className="postal-stack"
        type="button"
        onClick={() => choose((view + 1) % 3)}
        aria-label={fr ? "Carte suivante" : "Next postcard"}
      >
        {[2, 1, 0].map((offset) => (
          <Postcard key={(view + offset) % 3} view={(view + offset) % 3} />
        ))}
      </button>
      <div className="postal-copy">
        <h2>{fr ? "Envoyez-moi une carte" : "Send me a postcard"}</h2>
        <div>
          {(fr ? ["Jour", "Soir", "Nuit"] : ["Day", "Dusk", "Night"]).map((label, i) => (
            <button type="button" key={label} aria-pressed={i === view} onClick={() => choose(i)}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="postal-action" onClick={() => write(false)}>
          {hasDraft
            ? fr
              ? "Reprendre le brouillon"
              : "Resume draft"
            : fr
              ? "Écrire au dos"
              : "Write on the back"}
        </button>
        <button type="button" onClick={() => write(true)}>
          {fr ? "Écrire un e-mail" : "Write a plain email"}
        </button>
      </div>
    </div>
  );
}
