"use client";
import { useI18n } from "@/i18n/client";
import "./postcard.css";

export const views = ["day", "sunset", "night"];
export function Postcard({ view }: { view: number }) {
  return (
    <div
      aria-hidden
      className="postal-print"
      style={{ backgroundImage: "url(/studio/" + views[view] + ".png)" }}
    />
  );
}

export function PhotoChoice({
  view,
  choose,
  included,
  toggle,
}: {
  view: number;
  choose: (index: number) => void;
  included: boolean;
  toggle: () => void;
}) {
  const fr = useI18n().lang === "fr";
  return (
    <div className="mail-photo" data-included={included}>
      <Postcard view={view} />
      <div className="mail-photo-info">
        <h3>Toulouse</h3>
        <div className="mail-views" role="group" aria-label={fr ? "Vue de Toulouse" : "Toulouse view"}>
          {(fr ? ["Jour", "Soir", "Nuit"] : ["Day", "Dusk", "Night"]).map((label, i) => (
            <button type="button" key={label} aria-pressed={i === view} onClick={() => choose(i)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <label>
        <input type="checkbox" checked={included} onChange={toggle} />
        {fr ? "Joindre le lien de l’image" : "Include image link"}
      </label>
    </div>
  );
}
