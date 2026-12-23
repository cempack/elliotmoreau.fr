import type { Migration } from "../db/types";

/**
 * listen_extracts: where the extract of a song Elliot played is (see
 * ./index), one row per Spotify track. `src` and `page` are empty when there
 * is none; `sure` says whether the catalogue answered; `at` is when, in ms,
 * and `tries` how often in a row nothing came of it.
 */
export const listenMigrations: Migration[] = [
  {
    id: "listen-001",
    up: `
      CREATE TABLE listen_songs (
        song  TEXT PRIMARY KEY,
        picks TEXT NOT NULL,
        sure  INTEGER NOT NULL,
        tries INTEGER NOT NULL,
        at    INTEGER NOT NULL
      ) STRICT, WITHOUT ROWID;
    `,
  },
  {
    // the table before held YouTube's videos, for a player that is gone
    id: "listen-002",
    up: `
      DROP TABLE listen_songs;
      CREATE TABLE listen_extracts (
        song  TEXT PRIMARY KEY,
        src   TEXT NOT NULL,
        page  TEXT NOT NULL,
        sure  INTEGER NOT NULL,
        tries INTEGER NOT NULL,
        at    INTEGER NOT NULL
      ) STRICT, WITHOUT ROWID;
    `,
  },
];
