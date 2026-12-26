/**
 * Écrans plein focus où la barre de navigation du bas est masquée : elle
 * entrerait en collision avec les contrôles fixes de l'écran (ex. la barre de
 * repos de la séance en direct) et gaspillerait de la hauteur utile pendant
 * l'effort. L'écran fournit lui-même sa sortie (« Quitter », retour système).
 */
const ECRANS_IMMERSIFS: readonly string[] = ["/musculation/seance", "/journal"];
// « Journal » : la feuille du jour et celle d'un autre jour (le calendrier garde la barre).
const FEUILLE_D_UN_JOUR = /^\/journal\/\d{4}-\d{2}-\d{2}$/;
// Une partie d'officine : sa barre de jeu (semaines à jouer) prend la place de la navigation ; la liste des parties la garde.
const PARTIE_D_OFFICINE = /^\/officine\/[^/]+$/;

// Une fiche mémo : plein écran, la dose et ses boutons prennent toute la hauteur.
const FICHE_MEMO = /^\/memo\/[0-9a-f]{8}-[0-9a-f-]{27}$/i;

const sansSlash = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);

/** Séance en direct et feuille du soir : rien d'autre ne flotte par-dessus, pas même le rappel de la séance. */
export function seanceFlottanteMasquee(pathname: string): boolean {
  const chemin = sansSlash(pathname);
  return ECRANS_IMMERSIFS.includes(chemin) || FEUILLE_D_UN_JOUR.test(chemin);
}

export function barreBasseMasquee(pathname: string): boolean {
  const chemin = sansSlash(pathname);
  return seanceFlottanteMasquee(chemin) || PARTIE_D_OFFICINE.test(chemin) || FICHE_MEMO.test(chemin);
}
