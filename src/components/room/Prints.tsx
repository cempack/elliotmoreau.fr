"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { useSiteData } from "../os/SiteData";
import { clothOf, printOf } from "../apps/writing/cloth";
import { draft, useRoomEffect } from "./stage";

const EMPTY = { subject: "", body: "" };

/** Keeps the room's own printed matter true: the latest posts, the record that's on, the letter being typed. */
export function Prints() {
  const { lang } = useI18n();
  const data = useSiteData();
  const { track, playing } = useSpotifyStatus(data.spotify);
  const typed = useSyncExternalStore(draft.subscribe, draft.get, () => EMPTY);
  const { posts } = data;
  const soon = lang === "fr" ? "Bientôt" : "Coming soon";
  const art = track?.cover;
  const greeting = lang === "fr" ? "Cher Elliot," : "Dear Elliot,";

  useRoomEffect(
    (r) => {
      let dead = false;
      import("./prints").then(async ({ cover }) => {
        const blank = [
          { title: soon, topic: "Elliot Moreau", cloth: "#24334b", art: "/studio/scene-0-1.png" },
          { title: "", topic: "", cloth: "#1f5058", art: "/studio/scene-7-0.png" },
          { title: "", topic: "", cloth: "#6b2f45", art: "/studio/scene-3-0.png" },
        ];
        // the newest in the middle, where the eye goes first
        [1, 0, 2].forEach(async (slot, i) => {
          const p = posts[i];
          const tex = await cover(p ? { title: p.title, topic: p.tags[0]?.name ?? "", cloth: clothOf(p), art: printOf(p) } : blank[i]);
          if (!dead) r.show(`cover${slot}`, tex);
        });
      });
      return () => {
        dead = true;
      };
    },
    [posts, soon]
  );
  useRoomEffect((r) => {
    r.spinning = playing;
    r.stale = true;
  }, [playing]);
  useRoomEffect(
    (r) => {
      if (!art) return;
      let dead = false;
      import("./prints")
        .then(({ sleeve }) => sleeve(art))
        .then((tex) => {
          if (tex && !dead) r.show("cover", tex);
        });
      return () => {
        dead = true;
      };
    },
    [art]
  );
  useRoomEffect(
    (r) => {
      let dead = false;
      // a fast typist gets a new sheet a few times a second, not at every key
      const id = window.setTimeout(async () => {
        const { letter } = await import("./prints");
        const tex = dead ? null : await letter(typed.subject, typed.body, greeting);
        if (tex && !dead) r.show("letter", tex);
      }, 60);
      return () => {
        dead = true;
        window.clearTimeout(id);
      };
    },
    [typed, greeting]
  );
  return null;
}
