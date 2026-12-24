/** Réponse des deux écritures de `preferences-navigation.ts`. */
export type ResultatOrdre =
  | { statut: "enregistre" }
  /** La base ne contenait plus l'ordre affiché : rien n'est écrit, `actuel` est l'ordre à afficher. */
  | { statut: "perime"; actuel: string[] };

export function memeOrdre(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((href, i) => href === b[i]);
}
