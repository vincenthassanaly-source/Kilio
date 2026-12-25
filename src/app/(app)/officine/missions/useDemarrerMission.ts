"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { demarrerMission } from "@/app/actions/officine";
import { runAction } from "@/lib/actions/runAction";
import { queryKeys } from "@/lib/query/keys";

/**
 * Ouvre une mission et y mène. `recommencer` repart du début ; `remplacer` prend la place de la page courante dans
 * l'historique (la tentative qu'on quitte est supprimée : « retour » ne doit pas y ramener). Un second tap est ignoré.
 */
export function useDemarrerMission() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const verrou = useRef(false);
  const [occupe, setOccupe] = useState(false);

  async function ouvrir(missionId: string, { recommencer = false, remplacer = false } = {}): Promise<boolean> {
    if (verrou.current) return false;
    verrou.current = true;
    setOccupe(true);
    const resultat = await runAction(() => demarrerMission(missionId, recommencer));
    // Échec : l'écran pouvait être en retard (mission verrouillée ou commencée ailleurs), l'accueil se relit tout de suite.
    // Réussite : il se relira à son retour. Les actions serveur partent une par une, sa relecture ferait attendre la mission.
    void queryClient.invalidateQueries({ queryKey: queryKeys.officineAccueil, refetchType: resultat.ok ? "none" : "active" });
    if (resultat.ok) router[remplacer ? "replace" : "push"](`/officine/${resultat.data.id}`);
    verrou.current = false;
    setOccupe(false);
    return resultat.ok;
  }
  return { ouvrir, occupe };
}
