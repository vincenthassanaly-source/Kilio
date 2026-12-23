import { getEnvies } from "@/app/actions/wishlist";
import { lireResultat } from "@/lib/films/lire";
import { isNetworkError } from "@/lib/network";
import type { Envie } from "@/lib/wishlist/envies";

export const MESSAGE_SANS_RESEAU = "Pas de connexion : la wishlist se chargera au retour du réseau.";
const MESSAGE_ECHEC = "Impossible de charger la wishlist. Réessaie.";

/**
 * Lecture de la liste pour TanStack Query. Un appel qui n'atteint pas le serveur
 * lève une erreur technique, en anglais (« Failed to fetch ») : elle est
 * remplacée par un message lisible, le détail reste dans la console.
 */
export async function chargerEnvies(): Promise<Envie[]> {
  let reponse;
  try {
    reponse = await getEnvies();
  } catch (e) {
    console.error("chargerEnvies:", e);
    throw new Error(isNetworkError(e) ? MESSAGE_SANS_RESEAU : MESSAGE_ECHEC);
  }
  return lireResultat(Promise.resolve(reponse));
}
