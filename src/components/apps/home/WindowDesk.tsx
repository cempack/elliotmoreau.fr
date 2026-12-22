"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { useFinePointer } from "@/hooks/env";
import { CityLink } from "@/components/world/CityLayer";
import { useCity, useCityEffect } from "@/components/world/stage";
import type { Cargo } from "@/components/world/city";
import { SunHandle } from "./desktop/SunHandle";
import { Barge, useCargo } from "./Barge";
import "./window-desk.css";

/**
 * `/`: the city is the desktop. Elliot's name stands on the Pont Neuf, a
 * barge brings the news, a balloon goes up to Atlas and the sun can be
 * held. Without the 3D city, the painted one carries the same name and
 * barge.
 */
export function WindowDesk() {
  const { t, path } = useI18n();
  const fine = useFinePointer();
  const c = useCity();
  const cargo = useCargo();
  const [aboard, setAboard] = useState<Cargo | null>(null);
  useCityEffect((city) => city.onCargo(setAboard), []);
  useCityEffect((city) => city.load(cargo), [cargo]);

  return (
    <section className="app-home-scene window-desk" aria-label={t.home.desktop}>
      <div className="wd-heading">
        <h1>{t.home.name}</h1>
        <p>{t.home.role}</p>
      </div>
      {c ? (
        <>
          <CityLink what="balloon" href={path("/atlas")} label={t.shell.apps.atlas} />
          {aboard && <CityLink what="barge" href={aboard.href} label={aboard.label} onHold={(on) => c.hold(on)} />}
        </>
      ) : (
        <Barge />
      )}
      {fine && <SunHandle />}
    </section>
  );
}
