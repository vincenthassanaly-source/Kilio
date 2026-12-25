// Codes d'erreur lus par plusieurs actions.

/** Clé primaire ou unique déjà prise (Postgres). */
export const CODE_DOUBLON = "23505";

/** Table absente, migration pas encore appliquée (42P01 : Postgres, PGRST205 : PostgREST). */
export const CODES_TABLE_ABSENTE: readonly string[] = ["42P01", "PGRST205"];
