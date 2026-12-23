"use client";

import { useCallback, useEffect, useRef } from "react";

const HEURE_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DELAI_MS = 1200;

export function estHeure(valeur: string): boolean {
  return HEURE_REGEX.test(valeur);
}

/**
 * Enregistrement d'une heure sans attendre la sortie du champ : sur téléphone, le sélecteur d'heure laisse le
 * champ actif, et un retour arrière (ou un changement d'onglet) quittait l'écran sans rien enregistrer.
 * `programmer` à chaque saisie, `annuler` quand la valeur part autrement (sortie du champ, interrupteur).
 * Une heure encore en attente part au démontage de l'écran.
 */
export function useHeureDifferee(valider: (heure: string) => void) {
  const validerRef = useRef(valider);
  const attente = useRef<{ heure: string; minuteur: number } | null>(null);
  useEffect(() => {
    validerRef.current = valider;
  });

  const annuler = useCallback(() => {
    if (attente.current) window.clearTimeout(attente.current.minuteur);
    attente.current = null;
  }, []);

  const programmer = useCallback(
    (heure: string) => {
      annuler();
      if (!estHeure(heure)) return;
      const minuteur = window.setTimeout(() => {
        attente.current = null;
        validerRef.current(heure);
      }, DELAI_MS);
      attente.current = { heure, minuteur };
    },
    [annuler]
  );

  useEffect(
    () => () => {
      const heure = attente.current?.heure;
      annuler();
      if (heure) validerRef.current(heure);
    },
    [annuler]
  );

  return { programmer, annuler };
}
