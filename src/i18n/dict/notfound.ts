// Strings for the 404 and the site's SEO surfaces
// (share-image alt text, structured data). Owned by the notfound-seo
// builder: add keys to `en` and the type forces the same keys in `fr`.
// French typography: U+202F (narrow no-break space) inside « » and
// before : ; ? !, so no line ever starts with a lone mark.
const en = {
  /** for screen readers. `{path}` is the address that failed */
  title: "There’s nothing at {path}",
  body: "Nothing here but clouds. Poupie knows the way home.",
  /** what is written in the sky */
  lost: "Lost?",
  fly: "Fly home",
  /** when the address looks like a typo of something real: the note's key says what */
  meant: "Maybe you meant this:",
  seo: {
    /** share-image alt text */
    homeAlt: "“Elliot Moreau” in pixel letters: {tagline}",
    appAlt: "{app}, by Elliot Moreau: the app’s pixel icon. {description}",
  },
};

const fr: typeof en = {
  title: "Il n’y a rien à {path}",
  body: "Rien ici, à part des nuages. Poupie connaît le chemin du retour.",
  lost: "Perdus ?",
  fly: "Rentrer",
  meant: "Vous cherchiez peut-être :",
  seo: {
    homeAlt: "« Elliot Moreau » en lettres de pixels sur un ciel de nuit étoilé : {tagline}",
    appAlt: "{app}, par Elliot Moreau : l’icône de l’app en pixels. {description}",
  },
};

const notfound = { en, fr };
export default notfound;
