import type { ActionResult } from "@/lib/actions/result";
import { isNetworkError } from "@/lib/network";
import { lireResultat } from "./lire";

const MESSAGE_RESEAU = "Pas de connexion. Réessaie une fois en ligne.";
const MESSAGE_GENERIQUE = "Le chargement a échoué. Réessaie dans un instant.";

/** `lireResultat` pour les écrans qui affichent le message de l'erreur (Films, Séries). Un appel qui n'aboutit
 * pas lève un message technique du navigateur (« Failed to fetch ») : il est remplacé ici.
 * `lireResultat` reste intact : Officine reconnaît une erreur réseau à ce message brut. */
export async function lireAffichable<T>(resultat: Promise<ActionResult<T>>): Promise<T> {
  const recu = await resultat.catch((err: unknown) => {
    throw new Error(isNetworkError(err) ? MESSAGE_RESEAU : MESSAGE_GENERIQUE, { cause: err });
  });
  return lireResultat(Promise.resolve(recu));
}
