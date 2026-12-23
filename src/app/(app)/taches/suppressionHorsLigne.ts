import { deleteTache, supprimerTaches } from "@/app/actions/taches";
import { showToast } from "@/components/toast/toast-store";
import type { ActionResult } from "@/lib/actions/result";
import { enqueueAction, isNetworkError } from "@/lib/offline/queue";

/**
 * Supprime une ou plusieurs tâches. Hors ligne, l'écriture part en file (une
 * entrée par tâche, rejouable sans risque) et sera envoyée au retour du réseau,
 * comme la coche ; `enfile` le signale à l'appelant, qui garde les cartes
 * masquées sans actualiser depuis un serveur encore en retard.
 */
export async function supprimerTachesOuEnFile(
  ids: readonly string[]
): Promise<{ enfile: boolean } | Extract<ActionResult, { ok: false }>> {
  try {
    if (ids.length === 1) await deleteTache(ids[0]);
    else {
      const resultat = await supprimerTaches([...ids]);
      if (!resultat.ok) return resultat;
    }
    return { enfile: false };
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    for (const id of ids) await enqueueAction("taches", "deleteTache", [id]);
    showToast("Enregistré, sera synchronisé à la reconnexion");
    return { enfile: true };
  }
}
