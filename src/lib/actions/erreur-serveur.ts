import { fail } from "./result";

// Échec technique d'une requête (Postgres/Supabase) : le détail brut reste
// dans les journaux serveur, le client ne reçoit qu'un message français
// générique. `contexte` identifie l'action (jamais de donnée personnelle).
export function failServeur(contexte: string, error: { message: string; code?: string }, messageUtilisateur: string) {
  console.error(`[${contexte}] ${error.code ? `${error.code} : ` : ""}${error.message}`);
  return fail(messageUtilisateur);
}
