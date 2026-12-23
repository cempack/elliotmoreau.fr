// Strings for the Terminal (/terminal). What the things in the room are
// called is in src/components/apps/terminal/things.ts.
const en = {
  label: "The room, written in its own code",
  ask: "Type the name of something in the room",
  go: "Go",
  names: "Show the names",
  /** typed by itself now and then, to show how it goes */
  hello: "hello",
};
const fr: typeof en = {
  label: "La chambre, écrite dans son propre code",
  ask: "Tapez le nom d’une chose de la chambre",
  go: "Valider",
  names: "Afficher les noms",
  hello: "bonjour",
};
const terminal = { en, fr };
export default terminal;
