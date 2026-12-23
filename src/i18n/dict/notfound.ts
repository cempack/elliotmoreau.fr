// Strings for the 404 and the site's SEO surfaces
// (share-image alt text, structured data). Owned by the notfound-seo
// builder: add keys to `en` and the type forces the same keys in `fr`.
// French typography: U+202F (narrow no-break space) inside « » and
// before : ; ? !, so no line ever starts with a lone mark.
const en = {
  /** h1. `{path}` is the address that failed, set in its own colour */
  title: "There’s nothing at {path}",
  body: "And now the lights have gone too.",
  /** when the address looks like a typo of something real: the note's key says what */
  meant: "Maybe you meant this:",
  search: "Search",
  /** on the switch, which leads home */
  light: "Turn the light on",
  home: "and go home",
  seo: {
    /** share-image alt text */
    homeAlt: "“Elliot Moreau” in pixel letters: {tagline}",
    appAlt: "{app}, by Elliot Moreau: the app’s pixel icon. {description}",
  },
};

const fr: typeof en = {
  title: "Il n’y a rien à {path}",
  body: "Et voilà que la lumière a sauté.",
  meant: "Vous cherchiez peut-être :",
  search: "Rechercher",
  light: "Rallumer la lumière",
  home: "et rentrer",
  seo: {
    homeAlt: "« Elliot Moreau » en lettres de pixels sur un ciel de nuit étoilé : {tagline}",
    appAlt: "{app}, par Elliot Moreau : l’icône de l’app en pixels. {description}",
  },
};

const notfound = { en, fr };
export default notfound;
