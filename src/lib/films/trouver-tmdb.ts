import { rechercherEnCache } from "./tmdb";
import { classerResultats, lireRequeteFilm } from "./trouver";
import type { FilmChoisi, Media } from "./types";

/**
 * Meilleur résultat TMDB pour un titre cité (serveur uniquement), dans l'autre
 * catalogue si le type deviné n'a rien donné. `null` : rien trouvé, ou TMDB ne
 * répond pas ; le titre se choisit alors dans « Changer ».
 */
export async function trouverFilm(media: Media, texte: string): Promise<FilmChoisi | null> {
  const { requete, annee } = lireRequeteFilm(texte);
  if (!requete) return null;
  try {
    for (const type of [media, media === "film" ? "serie" : "film"] as const) {
      const { films } = await rechercherEnCache(type, requete.slice(0, 100), 1);
      const [film] = classerResultats(films, requete, annee);
      if (film) return { id: film.id, media: type, titre: film.titre, annee: film.annee, affiche: film.affiche };
    }
  } catch (err) {
    console.error("trouverFilm:", err instanceof Error ? err.message : err);
  }
  return null;
}
