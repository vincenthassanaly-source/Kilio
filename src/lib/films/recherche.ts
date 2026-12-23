// Enchaînement des pages d'une recherche : règle pure, testable sans rendu.

/** Une recherche par titre filtrée peut rendre des pages vides : on enchaîne les pages, mais pas indéfiniment. */
export const PAGES_VIDES_MAX = 5;

export type EtatPages = { enCours: boolean; enErreur: boolean; nbFilms: number; nbPages: number; resteDesPages: boolean };

/** Faut-il charger la page suivante sans attendre un tap ? Jamais après une erreur : sinon la requête en
 * échec repartirait en boucle tant que TMDB ne répond pas. */
export function doitEnchainer({ enCours, enErreur, nbFilms, nbPages, resteDesPages }: EtatPages): boolean {
  return !enCours && !enErreur && nbFilms === 0 && resteDesPages && nbPages > 0 && nbPages < PAGES_VIDES_MAX;
}
