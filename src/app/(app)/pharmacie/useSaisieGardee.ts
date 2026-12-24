"use client";

import { useRef, useState } from "react";
import { showErrorToast, showToast } from "@/components/toast/toast-store";

// Une fiche refermée sans enregistrer (tap à côté, Échap, Retour du téléphone)
// perdait tout ce qui était tapé, sans un mot. La saisie est gardée en mémoire,
// jusqu'au rechargement de l'app, et reprise à la réouverture de la même fiche.
const gardees = new Map<string, { depart: string; valeurs: unknown }>();

/** `depart` : ce que la fiche contenait. S'il a changé depuis, l'ancienne saisie l'écraserait : elle est écartée. */
function lire<T>(cle: string, depart: T): T | null {
  const gardee = gardees.get(cle);
  if (!gardee) return null;
  if (gardee.depart === JSON.stringify(depart)) return gardee.valeurs as T;
  gardees.delete(cle);
  return null;
}

/** `true` si une nouvelle saisie vient d'être gardée. */
function garder<T>(cle: string, depart: T, valeurs: T): boolean {
  const texteDepart = JSON.stringify(depart);
  const texte = JSON.stringify(valeurs);
  if (texte === texteDepart) {
    gardees.delete(cle);
    return false;
  }
  if (JSON.stringify(gardees.get(cle)?.valeurs) === texte) return false;
  gardees.set(cle, { depart: texteDepart, valeurs });
  return true;
}

export function useSaisieGardee<T>(cle: string, fiche: T) {
  const [depart] = useState(fiche);
  const [initiale] = useState(() => lire(cle, fiche));
  const [reprise, setReprise] = useState(initiale !== null);
  const fermee = useRef(false);
  const terminee = useRef(false);

  return {
    /** Valeurs de la fiche à l'ouverture. */
    depart,
    /** Valeurs à afficher à l'ouverture : la saisie gardée, sinon la fiche. */
    initiale: initiale ?? depart,
    reprise,
    /** Fermeture sans enregistrement. `envoi` : un enregistrement est en route, il dira lui-même son résultat. */
    quitter(valeurs: T, envoi: boolean) {
      fermee.current = true;
      // Fermée pendant la relecture qui suit un enregistrement réussi : rien à garder.
      if (terminee.current) return;
      if (garder(cle, depart, valeurs) && !envoi) showToast("Saisie gardée : rouvre la fiche pour la reprendre.");
    },
    /** Enregistrée ou supprimée : plus rien à reprendre. */
    oublier() {
      terminee.current = true;
      gardees.delete(cle);
    },
    /** Saisie reprise écartée : le formulaire repart de `depart`. */
    repartir() {
      gardees.delete(cle);
      setReprise(false);
    },
    /** Refus reçu alors que la fiche est déjà refermée : sans cela, l'échec passait inaperçu. */
    signalerEchec(erreur: string) {
      if (fermee.current) showErrorToast(`${erreur} Rouvre la fiche pour reprendre ta saisie.`);
    },
    estFermee: () => fermee.current,
  };
}
