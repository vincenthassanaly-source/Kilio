"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

// Avec `cacheComponents`, Next garde les trois derniers écrans quittés en vie
// (<Activity>) : rouvrir une page retrouve son ancien état React, `useState` et
// `useRef` compris. Utile pour un brouillon laissé en plan, dangereux une fois
// qu'il est enregistré. Voir docs Next « Preserving UI state ».

/**
 * Appelle `remettreANeuf` quand l'écran est quitté (démonté ou gardé caché). Un
 * effet de disposition : il s'exécute avant que l'écran soit masqué, donc sans
 * que l'ancien état ne réapparaisse au retour.
 */
export function useRemiseANeuf(remettreANeuf: () => void): void {
  const ref = useRef(remettreANeuf);
  useLayoutEffect(() => {
    ref.current = remettreANeuf;
  });
  useLayoutEffect(() => () => ref.current(), []);
}

/**
 * Clé React d'un formulaire de création : elle change en quittant l'écran si la
 * saisie a été enregistrée (`marquerEnregistre`), pour que le suivant reparte de
 * zéro. Une saisie non enregistrée, elle, est retrouvée au retour.
 */
export function useCleDeCreation(): [cle: number, marquerEnregistre: () => void] {
  const [cle, setCle] = useState(0);
  const enregistre = useRef(false);
  useRemiseANeuf(() => {
    if (!enregistre.current) return;
    enregistre.current = false;
    setCle((n) => n + 1);
  });
  const marquer = useCallback(() => {
    enregistre.current = true;
  }, []);
  return [cle, marquer];
}
