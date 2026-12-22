"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { useListening } from "../os/listen/useListening";
import { usePlaces, useSiteData } from "../os/SiteData";
import { appDef } from "../os/apps";
import { clothOf, printOf } from "../apps/writing/cloth";
import { SLOTS } from "../apps/writing/shelf";
import { chosen, draft, useRoomEffect } from "./stage";

const EMPTY = { subject: "", body: "" };

/** Keeps the room's own printed matter true: the latest posts, the record that's on, the letter being typed. */
export function Prints() {
  const { lang, t } = useI18n();
  const data = useSiteData();
  const { track, playing } = useSpotifyStatus(data.spotify);
  const typed = useSyncExternalStore(draft.subscribe, draft.get, () => EMPTY);
  const { posts } = data;
  // with nothing out yet, the three covers say so together
  const soon = lang === "fr" ? "Premier article bientôt" : "First post soon";
  // a visitor who listens has their own record on
  const { song, state } = useListening();
  const heard = state === "playing";
  const art = song ? song.cover : track?.cover;
  const name = song ? `${song.title} ${song.artist}` : track ? `${track.title} ${track.artist}` : "Elliot";
  const greeting = lang === "fr" ? "Cher Elliot," : "Dear Elliot,";

  useRoomEffect(
    (r) => {
      let dead = false;
      import("./prints").then(async ({ cover }) => {
        const blank = [
          { cloth: "#1f5058", art: "/studio/scene-7-0.png" },
          { cloth: "#24334b", art: "/studio/scene-0-1.png" },
          { cloth: "#6b2f45", art: "/studio/scene-3-0.png" },
        ];
        const words = soon.split(" ");
        // the newest in the middle, where the eye goes first
        SLOTS.forEach(async (slot, i) => {
          const p = posts[i];
          const tex = await cover(p ? { title: p.title, topic: p.tags[0]?.name ?? "", cloth: clothOf(p), art: printOf(p) } : { ...blank[slot], title: posts.length ? words[2] : words[slot], topic: "", big: true });
          if (!dead) r.show(`cover${slot}`, tex);
        });
      });
      return () => {
        dead = true;
      };
    },
    [posts, soon]
  );
  const on = song?.url;
  useRoomEffect((r) => {
    if (on) r.swap();
  }, [on]);
  useRoomEffect((r) => {
    r.play(playing || heard, heard);
  }, [playing, heard]);
  useRoomEffect(
    (r) => {
      let dead = false;
      import("./prints")
        .then(({ sleeve }) => sleeve(art, name, 256))
        .then((tex) => {
          if (tex && !dead) r.show("label", tex);
        });
      return () => {
        dead = true;
      };
    },
    [art, name]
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
  const places = usePlaces();
  const open = useSyncExternalStore(chosen.subscribe, chosen.get, () => null);
  useRoomEffect(
    (r) => {
      let dead = false;
      const pins = places.map((p) => ({ id: p.id, name: p.name[lang], lat: p.lat, lon: p.lon, been: p.status === "been", home: p.home }));
      import("./prints")
        .then(({ world }) => world(pins, open))
        .then((both) => {
          if (both && !dead) r.world(...both);
          else both?.forEach((x) => x.dispose());
        });
      return () => {
        dead = true;
      };
    },
    [places, open, lang]
  );
  const names = t.shell.apps;
  useRoomEffect(
    (r) => {
      let dead = false;
      import("./prints").then(({ tag }) => {
        for (const app of ["work", "writing", "contact", "now", "atlas"] as const) {
          const spot = app === "writing" ? "blog" : app;
          tag(spot, names[appDef(app).label]).then((tex) => tex && !dead && r.show(`sign${spot}`, tex));
        }
      });
      return () => {
        dead = true;
      };
    },
    [names]
  );
  return null;
}
