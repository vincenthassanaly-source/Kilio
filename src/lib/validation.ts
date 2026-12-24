// Bornes communes aux Server Actions : elles sont appelables directement (sans
// passer par nos écrans), donc un texte ou une plage de dates sans limite ne doit
// pas pouvoir encombrer la base ni faire tourner le serveur pour rien.
// Les plafonds sont larges : aucune saisie normale ne les atteint.

export const TEXTE_COURT_MAX = 500;
export const TEXTE_LONG_MAX = 50_000;

/** Message d'erreur si `texte` dépasse `max`, sinon `null`. `sujet` : « Le titre ». */
export function erreurLongueur(texte: string, sujet: string, max: number = TEXTE_COURT_MAX): string | null {
  return texte.length > max ? `${sujet} : texte trop long (${max} caractères au plus).` : null;
}

/** Première erreur d'une liste de contrôles, ou `null`. */
export function premiereErreur(...erreurs: (string | null)[]): string | null {
  return erreurs.find((e) => e !== null) ?? null;
}

const COULEUR_HEX = /^#[0-9a-f]{3,8}$/i;

/** Couleur choisie dans une palette : hexadécimale, ou vide (aucune). */
export function estCouleurHexOuVide(couleur: string): boolean {
  return couleur === "" || COULEUR_HEX.test(couleur);
}

const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
const JOUR_MS = 86_400_000;
/** Deux ans : l'écran le plus gourmand (vue Mois de l'Agenda) demande moins de deux mois. */
export const PLAGE_MAX_JOURS = 732;

/** Vrai si `debut` et `fin` sont deux dates ISO et que la plage ne dépasse pas `maxJours`. */
export function plageDatesValide(debut: unknown, fin: unknown, maxJours: number = PLAGE_MAX_JOURS): boolean {
  if (typeof debut !== "string" || typeof fin !== "string" || !DATE_ISO.test(debut) || !DATE_ISO.test(fin)) return false;
  const ecart = Date.parse(fin) - Date.parse(debut);
  return Number.isFinite(ecart) && ecart <= maxJours * JOUR_MS;
}
