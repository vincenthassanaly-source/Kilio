"use client";

import { useRef } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import type { ActionResult } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/runAction";

/**
 * Écriture optimiste d'une valeur (lu, favori, priorité d'un thème) dans le
 * cache d'une requête. La valeur s'affiche tout de suite ; si plus aucune
 * écriture de la même `cible` n'est en route et que la dernière a échoué, on
 * revient à la dernière valeur confirmée par le serveur, sans attendre une
 * relecture (hors ligne, elle ne viendrait qu'au retour du réseau et l'écran
 * montrerait entre-temps un choix qui n'est pas enregistré).
 */
export function useEcritureOptimiste(queryKey: QueryKey) {
  const queryClient = useQueryClient();
  const enRoute = useRef(new Map<string, { nombre: number; confirmee: unknown }>());
  const aRelire = useRef(false);

  return async function ecrire<V>({
    cible,
    avant,
    valeur,
    appliquer,
    action,
  }: {
    cible: string;
    avant: V;
    valeur: V;
    appliquer: (valeur: V) => void;
    action: () => Promise<ActionResult>;
  }): Promise<boolean> {
    const suivi = enRoute.current.get(cible) ?? { nombre: 0, confirmee: avant };
    suivi.nombre += 1;
    enRoute.current.set(cible, suivi);

    // Une lecture déjà partie ramènerait l'état d'avant : on l'arrête, et on relira après.
    if (queryClient.isFetching({ queryKey, exact: true }) > 0) {
      aRelire.current = true;
      await queryClient.cancelQueries({ queryKey, exact: true });
    }
    appliquer(valeur);

    const resultat = await runAction(action);
    if (resultat.ok) suivi.confirmee = valeur;
    else aRelire.current = true;
    suivi.nombre -= 1;
    if (suivi.nombre === 0) {
      enRoute.current.delete(cible);
      if (!resultat.ok) appliquer(suivi.confirmee as V);
    }
    if (enRoute.current.size === 0 && aRelire.current) {
      aRelire.current = false;
      void queryClient.invalidateQueries({ queryKey, exact: true });
    }
    return resultat.ok;
  };
}
