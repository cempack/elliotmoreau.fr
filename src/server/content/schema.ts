import { RUSSIA_NOTE } from "@/lib/places";
import type { LiveOverrides, ProjectsContent } from "@/lib/content";
import type { Migration, Seed } from "../db/types";
import { readKv, writeKv, writePlace } from "./rows";
import { seedLive, seedNow, seedPlaces, seedProjects, seedStatus } from "./seed";
import { validatePlace } from "./validate";

/**
 * Content tables, owned by the content module.
 *
 * places: the Atlas, one row per place. Exactly one home (a partial unique
 *   index allows a single home = 1; the API keeps one set). Trip dates are
 *   inclusive calendar days and drive "Away".
 * kv: small JSON documents edited as a whole: `status` (away, working
 *   hours, reply days), `now` (the /now page), `live` (overrides on the
 *   live data: featured and hidden repos, pinned post, Spotify) and
 *   `projects` (each repo's plain-words note, and their order).
 */
export const contentMigrations: Migration[] = [
  {
    id: "content-001",
    up: `
      CREATE TABLE places (
        id         TEXT PRIMARY KEY,
        name_en    TEXT NOT NULL,
        name_fr    TEXT NOT NULL,
        region_en  TEXT NOT NULL,
        region_fr  TEXT NOT NULL,
        lat        REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
        lon        REAL NOT NULL CHECK (lon BETWEEN -180 AND 180),
        status     TEXT NOT NULL CHECK (status IN ('been', 'want')),
        home       INTEGER NOT NULL DEFAULT 0 CHECK (home IN (0, 1)),
        iso        TEXT NOT NULL CHECK (length(iso) = 2),
        continent  TEXT NOT NULL CHECK (continent IN ('europe', 'north-america', 'south-america', 'asia', 'africa', 'oceania', 'antarctica')),
        note_en    TEXT,
        note_fr    TEXT,
        visited    TEXT,
        trip_from  TEXT,
        trip_to    TEXT,
        sort       INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      ) STRICT;
      CREATE UNIQUE INDEX places_one_home ON places (home) WHERE home = 1;
      CREATE INDEX places_trips ON places (trip_from, trip_to) WHERE trip_from IS NOT NULL;

      CREATE TABLE kv (
        key        TEXT PRIMARY KEY,
        value      TEXT NOT NULL CHECK (json_valid(value)),
        updated_at TEXT NOT NULL
      ) STRICT;
    `,
  },
  {
    // Russia on the wish list, entered the way the admin panel's "Add a place"
    // saves one: validated the same, the next sort position, no note yet (add
    // one in the panel). Once only, so deleting it there keeps it gone. Only
    // into a database that has its places already: a fresh one gets the seed.
    id: "content-002",
    up: (d) => {
      const { n } = d.prepare(`SELECT COUNT(*) AS n FROM places`).get() as { n: number };
      if (n === 0 || d.prepare(`SELECT 1 FROM places WHERE id = 'russia'`).get()) return;
      const russia = validatePlace({
        id: "russia",
        name: { en: "Russia", fr: "Russie" },
        region: { en: "eurasia", fr: "eurasie" },
        lat: 61.524,
        lon: 105.3188,
        status: "want",
        home: false,
        iso: "RU",
        continent: "europe",
        sort: n,
      });
      writePlace(d, russia, new Date().toISOString());
    },
  },
  {
    // Older databases got the wish-list entry without a note. Never
    // recreate a deleted place or overwrite a translation from the editor.
    id: "content-003",
    up: (d) => {
      d.prepare(
        `
        UPDATE places
        SET note_en = CASE WHEN trim(coalesce(note_en, '')) = '' THEN ? ELSE note_en END,
            note_fr = CASE WHEN trim(coalesce(note_fr, '')) = '' THEN ? ELSE note_fr END,
            updated_at = ?
        WHERE id = 'russia' AND iso = 'RU' AND status = 'want'
          AND (trim(coalesce(note_en, '')) = '' OR trim(coalesce(note_fr, '')) = '')
      `,
      ).run(RUSSIA_NOTE.en, RUSSIA_NOTE.fr, new Date().toISOString());
    },
  },
  {
    id: "content-004",
    up: (d) => {
      // Keep the former mainland entry recoverable, without counting Spain twice.
      const spain = d
        .prepare(
          `
        SELECT * FROM places WHERE id = 'spain' AND iso = 'ES'
        AND status = 'been' AND home = 0 AND trip_from IS NULL
        AND EXISTS (SELECT 1 FROM places WHERE id = 'canaries' AND iso = 'ES' AND status = 'been')
      `,
        )
        .get();
      const now = new Date().toISOString();
      if (spain) {
        d.prepare("INSERT INTO kv (key,value,updated_at) VALUES (?,?,?)").run(
          "archive.places.spain",
          JSON.stringify(spain),
          now,
        );
        d.prepare("DELETE FROM places WHERE id = 'spain'").run();
      }
      // Move only the original country-centre markers to the cities visited.
      const move = d.prepare("UPDATE places SET lat=?,lon=?,updated_at=? WHERE id=? AND lat=? AND lon=?");
      move.run(43.65, -79.38, now, "canada", 56.1304, -106.3468);
      move.run(53.35, -6.26, now, "ireland", 53.1424, -7.6921);
      move.run(54.6, -5.93, now, "northern-ireland", 54.7877, -6.4923);
      // Only replace the old seed copy. Keep edits in either language.
      const previous: Record<string, string[]> = {
        canada: ["Big skies and long drives.", "De grands ciels et de longues routes."],
        ireland: [
          "Green everywhere, and weather that changes every hour.",
          "Du vert partout, et une météo qui change toutes les heures.",
        ],
        "northern-ireland": [
          "The Causeway Coast, and a lot of wind.",
          "La Chaussée des Géants, et beaucoup de vent.",
        ],
        canaries: [
          "Volcanic landscapes and sun in winter.",
          "Des paysages volcaniques et du soleil en hiver.",
        ],
      };
      const update = d.prepare(`
        UPDATE places SET note_en = CASE WHEN note_en = ? THEN ? ELSE note_en END,
          note_fr = CASE WHEN note_fr = ? THEN ? ELSE note_fr END, updated_at = ?
        WHERE id = ? AND iso = ? AND (note_en = ? OR note_fr = ?)
      `);
      for (const p of seedPlaces()) {
        const before = previous[p.id];
        if (!before || !p.note) continue;
        const [en, fr] = before;
        update.run(en, p.note.en, fr, p.note.fr, now, p.id, p.iso, en, fr);
      }
    },
  },
  {
    // The dragon game left GitHub and became Incendera: it takes that one's place, the first
    id: "content-005",
    up: (d) => {
      const [was, is] = ["jeu-du-dragon", "incendera"];
      const at = new Date().toISOString();
      const projects = readKv(d, "projects") as Partial<ProjectsContent> | undefined;
      if (projects) {
        const notes = { [is]: seedProjects().notes[is], ...projects.notes };
        delete notes[was];
        const order = (projects.order ?? []).filter((n) => n !== was && n !== is);
        writeKv(d, "projects", { ...projects, notes, order: order.length ? [is, ...order] : [] }, at);
      }
      const live = readKv(d, "live") as Partial<LiveOverrides> | undefined;
      // (Euclide stood in while the game couldn't be listed; Dos Moos came first before the order did)
      if (live && [was, "euclide", "omarchy-dos-moos-theme"].includes(live.featuredRepo?.toLowerCase() ?? "")) writeKv(d, "live", { ...live, featuredRepo: is }, at);
    },
  },
];

/**
 * First boot: the places from src/lib/places.ts (only into an empty table)
 * and each kv document that doesn't exist yet. Safe to run on every open.
 */
export const contentSeed: Seed = (d) => {
  d.transaction(() => {
    const at = new Date().toISOString();
    const { n } = d.prepare(`SELECT COUNT(*) AS n FROM places`).get() as { n: number };
    if (n === 0) for (const p of seedPlaces()) writePlace(d, p, at);
    writeKv(d, "status", seedStatus(), at, true);
    writeKv(d, "now", seedNow(), at, true);
    writeKv(d, "live", seedLive(), at, true);
    writeKv(d, "projects", seedProjects(), at, true);
  })();
};
