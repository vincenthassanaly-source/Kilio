"use client";

import { useCallback, useEffect, useRef } from "react";

const DELAI_MS = 500;

/**
 * Ignore les appels rapprochés de `action` (double tap, Échap répété). Fermer un
 * calque passe souvent par `history.back()` : un second appel avant la
 * fermeture effective quittait la page elle-même. Le délai rend la main si
 * l'action n'a finalement rien fermé.
 */
export function useUneFois(action: () => void): () => void {
  const dernierRef = useRef<number | null>(null);
  const actionRef = useRef(action);
  useEffect(() => {
    actionRef.current = action;
  });
  return useCallback(() => {
    const maintenant = performance.now();
    if (dernierRef.current !== null && maintenant - dernierRef.current < DELAI_MS) return;
    dernierRef.current = maintenant;
    actionRef.current();
  }, []);
}
