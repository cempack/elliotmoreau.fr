import { useI18n } from "@/i18n/client";

export function EmptyResults({
  kind,
  saved = false,
  reset,
}: {
  kind: "articles" | "projects";
  saved?: boolean;
  reset: () => void;
}) {
  const fr = useI18n().lang === "fr";
  const articles = kind === "articles";
  const empty = articles
    ? fr
      ? "Aucun article en favori."
      : "No saved articles yet."
    : fr
      ? "Aucun projet en favori."
      : "No saved projects yet.";
  const noMatch = articles
    ? fr
      ? "Aucun article trouvé."
      : "No articles found."
    : fr
      ? "Aucun projet trouvé."
      : "No projects found.";
  const browse = articles
    ? fr
      ? "Parcourir les livres"
      : "Browse the shelf"
    : fr
      ? "Voir les projets"
      : "Browse projects";

  return (
    <div className="empty-results">
      <p role="status">{saved ? empty : noMatch}</p>
      <button type="button" onClick={reset}>
        {saved ? browse : fr ? "Effacer les filtres" : "Clear filters"}
      </button>
    </div>
  );
}
