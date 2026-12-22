"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { useSpotifyStatus } from "@/hooks/useSpotifyStatus";
import { useListening } from "../os/listen/useListening";
import { usePlaces, useSiteData } from "../os/SiteData";
import { appDef } from "../os/apps";
import { clothOf, printOf } from "../apps/writing/cloth";
import { HOLDS, SAID, standing } from "../apps/writing/shelf";
import { primaryTag } from "../apps/writing/util";
import { chosen, draft, useRoomEffect, writing } from "./stage";

const EMPTY = { subject: "", body: "" };

/** Keeps the room's own printed matter true: the latest posts, the record that's on, the letter being typed. */
export function Prints() {
  const { lang, t } = useI18n();
  const data = useSiteData();
  const { track, playing } = useSpotifyStatus(data.spotify);
  const typed = useSyncExternalStore(draft.subscribe, draft.get, () => EMPTY);
  const { posts } = data;
  // a visitor who listens has their own record on
  const { song, state } = useListening();
  const heard = state === "playing";
  const art = song ? song.cover : track?.cover;
  const name = song ? `${song.title} ${song.artist}` : track ? `${track.title} ${track.artist}` : "Elliot";
  const greeting = lang === "fr" ? "Cher Elliot," : "Dear Elliot,";

  // the newest posts, covers out; where one is still to come, a book in brown paper (nothing, when the blog didn't answer)
  const { newest, first, next } = SAID[lang];
  const offline = data.sources.posts === "none";
  useRoomEffect(
    (r) => {
      let dead = false;
      const sweep = (books: Parameters<typeof r.shelve>[0]) =>
        void import("../apps/writing/shelf3d").then(({ makeShelf }) => !dead && r.fix("shelf", makeShelf).stand(books));
      // the photos of the Blog are taken without books: the page lays today's over them (scripts/room/stills.mjs)
      if (r.at === "blog" && sessionStorage.getItem("em-still")) {
        r.shelve([]);
        return sweep([]);
      }
      const out = posts.slice(0, HOLDS);
      const row = standing(offline ? 0 : Math.min(HOLDS, out.length + 1));
      const books = row.map((b, i) => ({ ...b, cloth: out[i] ? clothOf(out[i]) : "#9c7446" }));
      r.shelve(books);
      sweep(books);
      Promise.all([import("./prints"), import("../apps/writing/cover")]).then(([{ printed }, draw]) =>
        row.forEach(async (_, i) => {
          const p = out[i];
          const c = await (p
            ? draw.cover({ title: p.title, topic: primaryTag(p)?.name ?? "", cloth: clothOf(p), art: printOf(p), band: i ? undefined : newest })
            : draw.parcel(out.length ? next : first));
          if (!dead) r.show(`cover${i}`, printed(c));
        })
      );
      return () => {
        dead = true;
      };
    },
    [posts, offline, newest, first, next]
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
  const busy = useSyncExternalStore(writing.subscribe, writing.get, () => false);
  useRoomEffect(
    (r) => {
      if (busy) return;
      let dead = false;
      import("./prints")
        .then(({ letter }) => letter(typed.subject, typed.body, greeting))
        .then((tex) => {
          if (dead) return tex.dispose();
          r.show("letter", tex);
        });
      return () => {
        dead = true;
      };
    },
    [typed, greeting, busy]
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
