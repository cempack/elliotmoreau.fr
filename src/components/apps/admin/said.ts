/**
 * What the server says about a refused write is plain English
 * (server/content/errors.ts); here it is in French. A message it doesn't
 * know, such as a mail server's own words, stays as it came.
 */
const FRENCH: [RegExp, string][] = (
  [
    ["Expected an object.", "La forme des données n’est pas la bonne."],
    ["Expected a list.", "Il faut une liste."],
    ["Expected text.", "Il faut du texte."],
    ["Expected text for *.", "Il faut du texte pour {1}."],
    ["Expected true or false.", "Il faut oui ou non."],
    ["Expected a number.", "Il faut un nombre."],
    ["Expected a whole number.", "Il faut un nombre entier."],
    ["At most * items.", "{1} éléments au maximum."],
    ["At most * characters.", "{1} caractères au maximum."],
    ["Too long: * characters at most.", "Trop long : {1} caractères au maximum."],
    ["Can't be empty.", "Ça ne peut pas rester vide."],
    ["No line breaks or control characters.", "Pas de retour à la ligne ni de caractère spécial."],
    ["Must be between * and *.", "Il faut une valeur entre {1} et {2}."],
    ["One of: *.", "Au choix : {1}."],
    ["Expected a date like 2026-10-12.", "Il faut une date comme 2026-10-12."],
    ["Not a real date.", "Cette date n’existe pas."],
    ["Unknown time zone (use one like Europe/Paris).", "Fuseau horaire inconnu (par exemple Europe/Paris)."],
    ["Expected a time like 09:00.", "Il faut une heure comme 09:00."],
    ["Expected a link starting with https://.", "Il faut un lien qui commence par https://."],
    ["The end date is before the start date.", "La date de fin est avant celle du début."],
    ["Use lowercase letters, digits and dashes (e.g. new-zealand).", "Seulement des minuscules, des chiffres et des tirets (par exemple new-zealand)."],
    ["Home has to be a place you've been.", "La maison doit être un endroit déjà visité."],
    ["Expected a two-letter country code (e.g. JP).", "Il faut un code pays de deux lettres (par exemple JP)."],
    ["A trip needs both dates.", "Un voyage a besoin de ses deux dates."],
    ["Unknown place.", "Endroit inconnu."],
    ["Unknown place: *", "Endroit inconnu : {1}"],
    ["Pick a place or type a city.", "Choisis un endroit ou écris une ville."],
    ["The day has to end after it starts.", "La journée doit finir après son début."],
    ["Pick at least one day.", "Choisis au moins un jour."],
    ["Each day once.", "Chaque jour une seule fois."],
    ["Each place once.", "Chaque endroit une seule fois."],
    ["Expected a list of place ids.", "Il faut une liste d’endroits."],
    ["Not a repository name.", "Ce n’est pas un nom de dépôt."],
    ["Not a post slug.", "Ce n’est pas l’adresse d’un article."],
    ["At most * projects.", "{1} projets au maximum."],
    ["Unknown shelf.", "Catégorie inconnue."],
    ["Too many edits.", "Trop de modifications."],
    ["This text no longer exists.", "Ce texte n’existe plus."],
    ["Keep exactly these placeholders: *.", "Garde exactement ces repères : {1}."],
    ["This text has no placeholders: remove the {…}.", "Ce texte n’a pas de repères : enlève les {…}."],
    ["This is home. Make another place home instead.", "C’est la maison. Choisis plutôt une autre maison."],
    ["Home can't be deleted. Make another place home first.", "La maison ne peut pas être supprimée. Choisis d’abord une autre maison."],
    ["Expected a post.", "Il faut un article."],
    ["That picture can't be used.", "Cette image ne peut pas être utilisée."],
    ["Another post has that address.", "Un autre article a déjà cette adresse."],
    ["This post was deleted.", "Cet article a été supprimé."],
    ["This post was changed somewhere else.", "Cet article a été modifié ailleurs."],
    ["It needs a title.", "Il lui faut un titre."],
    ["There's nothing in it yet.", "Il n’y a encore rien dedans."],
    ["SMTP isn't configured (SMTP_HOST, SMTP_USER, SMTP_PASS)", "L’envoi de mails n’est pas réglé (SMTP_HOST, SMTP_USER, SMTP_PASS)"],
  ] as const
).map(([en, fr]) => [new RegExp(`^${en.replace(/[.()?{}]/g, "\\$&").replace(/\*/g, "(.+?)")}$`), fr]);

export function saidIn(lang: string, message: string) {
  if (lang !== "fr") return message;
  for (const [en, fr] of FRENCH) {
    const m = en.exec(message);
    if (m) return fr.replace(/\{(\d)\}/g, (_, n: string) => m[Number(n)]);
  }
  return message;
}
