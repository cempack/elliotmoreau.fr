/** The post the blog starts with; after that it's edited in the admin like any other. */
const paragraphs = [
  "Du coup mon site c’est une chambre maintenant.",
  "Au début je voulais faire une ville en 3D, mais c’était trop, donc j’ai tout viré et j’ai gardé une pièce. Dehors c’est Toulouse, avec la Garonne.",
  "Quasi tout se clique. Si tu veux m’écrire, tu tapes sur la machine à écrire et ta lettre part en avion en papier (je la reçois vraiment). Les projets passent au projecteur, et la musique est sur la platine.",
  "Le chien c’est Poupie, c’est ma chienne. J’avais essayé une version réaliste, c’était affreux, donc elle est en cubes.",
  "C’est pas fini, je change encore des trucs tous les jours. Si t’as une idée ou si un truc bug, écris-moi.",
];

export const firstPost = {
  id: "first",
  slug: "j-ai-refait-mon-site",
  at: "2026-12-24T17:00:00.000Z",
  doc: { title: "J’ai refait mon site", html: paragraphs.map((p) => `<p>${p}</p>`).join(""), excerpt: "", cover: "", tag: "" },
};
