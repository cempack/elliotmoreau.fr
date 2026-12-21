/** A model for each app and both desktop utilities. */
export const objects = {
  home: "house",
  terminal: "console",
  overview: "windows",
  work: "crt",
  writing: "books",
  atlas: "globe",
  now: "tape",
  contact: "letter",
} as const;

export type DeskApp = keyof typeof objects;
