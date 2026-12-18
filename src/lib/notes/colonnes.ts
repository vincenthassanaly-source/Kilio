/**
 * Répartit des éléments en `n` colonnes dans l'ordre de lecture ligne par
 * ligne : 1 et 2 sur la première ligne, 3 et 4 sur la deuxième… La grille CSS
 * `columns-2` remplissait au contraire la colonne de gauche avant celle de
 * droite (1, 2, 3 à gauche, puis 4, 5, 6), si bien que la deuxième note se
 * retrouvait loin sous la première. Chaque colonne garde sa hauteur libre
 * (effet maçonnerie conservé).
 */
export function repartirEnColonnes<T>(elements: readonly T[], n = 2): T[][] {
  const colonnes: T[][] = Array.from({ length: Math.max(1, n) }, () => []);
  elements.forEach((element, index) => colonnes[index % colonnes.length].push(element));
  return colonnes;
}

/** En dessous de cette largeur de grille (en rem), deux colonnes de notes deviennent trop étroites. */
export const LARGEUR_MIN_DEUX_COLONNES_REM = 18;

/**
 * Nombre de colonnes de la grille de notes. La largeur est comparée en rem :
 * quand le texte est agrandi (réglage système ou navigateur), la même largeur
 * d'écran vaut moins de rem et la grille passe à une colonne, au lieu de
 * couper les titres au milieu d'un mot dans deux colonnes trop étroites.
 */
export function nombreDeColonnes(largeurPx: number, remPx: number): 1 | 2 {
  if (!(largeurPx > 0) || !(remPx > 0)) return 2;
  return largeurPx / remPx < LARGEUR_MIN_DEUX_COLONNES_REM ? 1 : 2;
}
