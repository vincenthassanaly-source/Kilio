import { estPannePassagere } from "@/lib/network";
import { estErreurDeNavigation } from "@/lib/taches/compute";

type Etat = { error: string | null };

/**
 * Enveloppe l'action serveur d'un formulaire de liste ou de tag : une coupure
 * réseau ou une panne du serveur devient un message sous le formulaire, saisie
 * conservée, au lieu de remonter jusqu'à la page d'erreur.
 */
export function sansPageErreur(action: (etat: Etat, formData: FormData) => Promise<Etat>) {
  return async (etat: Etat, formData: FormData): Promise<Etat> => {
    try {
      return await action(etat, formData);
    } catch (err) {
      if (estErreurDeNavigation(err)) throw err;
      if (estPannePassagere(err)) {
        return { error: "Connexion impossible : rien n'a été enregistré. Vérifie ta connexion et réessaie." };
      }
      console.error("Listes et tags : échec inattendu de l'action serveur", err);
      return { error: "Le serveur a rencontré une erreur. Ta saisie est conservée, réessaie." };
    }
  };
}
