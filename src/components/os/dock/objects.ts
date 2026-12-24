/** A model for each app and the Terminal. */
export const objects = {
  home: "house",
  terminal: "console",
  work: "crt",
  writing: "books",
  atlas: "globe",
  now: "tape",
  contact: "letter",
} as const;

export type DeskApp = keyof typeof objects;
