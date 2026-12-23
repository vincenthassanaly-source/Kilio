/**
 * Brouillons texte du Journal, gardés EN MÉMOIRE seulement (variables de module).
 *
 * Ils survivent au démontage de l'écran : bascule Stylo/Clavier, changement d'écran, ou
 * reverrouillage du Journal (qui démonte tout le contenu sous le verrou), tant que l'onglet n'est
 * pas rechargé. Ils ne sont jamais écrits dans localStorage / sessionStorage / IndexedDB : le
 * Journal est un carnet intime protégé par passkey, un texte lisible dans le stockage du navigateur
 * contournerait ce verrou.
 *
 * Un brouillon par jour (`AAAA-MM-JJ`) : une note commencée avant minuit n'est ni mélangée ni
 * écrasée par celle du lendemain.
 */
const brouillons = new Map<string, string>();

export function lireBrouillon(jour: string): string {
  return brouillons.get(jour) ?? "";
}

export function ecrireBrouillon(jour: string, texte: string): void {
  if (texte === "") brouillons.delete(jour);
  else brouillons.set(jour, texte);
}

/** Jour le plus récent, autre que `jour`, où une note tapée attend encore d'être ajoutée. */
export function autreJourAvecBrouillon(jour: string): string | null {
  const jours = [...brouillons].filter(([j, texte]) => j !== jour && texte.trim() !== "").map(([j]) => j);
  return jours.sort().at(-1) ?? null;
}

/**
 * Texte en cours de relecture dans la fenêtre (transcription à valider, ou texte du jour corrigé).
 * `base` : ce que le texte corrige (traits de la feuille en JSON, ou texte du jour enregistré). Si
 * la base a changé depuis, le brouillon n'est pas repris : le valider viderait une autre feuille.
 */
export type BrouillonFenetre = { mode: "proposition" | "texte"; valeur: string; base: string };
const fenetres = new Map<string, BrouillonFenetre>();

export function lireBrouillonFenetre(jour: string): BrouillonFenetre | null {
  return fenetres.get(jour) ?? null;
}

export function ecrireBrouillonFenetre(jour: string, brouillon: BrouillonFenetre | null): void {
  if (brouillon) fenetres.set(jour, brouillon);
  else fenetres.delete(jour);
}

/** Pour les tests : repart d'un état vide. */
export function oublierBrouillons(): void {
  brouillons.clear();
  fenetres.clear();
}
