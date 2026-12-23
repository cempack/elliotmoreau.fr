import type { Migration } from "../db/types";

/**
 * listen_songs: which videos are a song Elliot played (see ./index), one row
 * per Spotify track. `picks` is JSON, best first, and empty when none was
 * found; `sure` says whether everyone who could know was asked; `at` is when,
 * in ms, and `tries` how often in a row nothing came of it.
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
];
