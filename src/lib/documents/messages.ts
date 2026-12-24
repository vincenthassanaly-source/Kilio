import { MESSAGE_HORS_LIGNE } from "@/lib/actions/runAction";

/** Vrai si l'échec renvoyé par `runAction` vient du réseau, pas du serveur. */
export function estHorsLigne(erreur: string): boolean {
  return erreur === MESSAGE_HORS_LIGNE;
}

/**
 * Message d'échec d'une simple lecture (recherche, description, analyse) :
 * « rien n'a été enregistré » n'y a pas de sens, il n'y avait rien à enregistrer.
 */
export function messageLecture(erreur: string): string {
  return estHorsLigne(erreur) ? "Pas de connexion. Réessaie une fois en ligne." : erreur;
}
