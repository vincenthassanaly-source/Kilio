import { fail } from "./result";

/**
 * Échec d'une requête Supabase : le détail Postgres (nom de table, colonne,
 * contrainte) reste dans les journaux du serveur, l'écran n'en reçoit qu'un
 * message générique en français.
 */
export function echecBase(contexte: string, error: { message: string }, message = "L'enregistrement a échoué. Réessaie.") {
  console.error(`${contexte}:`, error.message);
  return fail(message);
}
