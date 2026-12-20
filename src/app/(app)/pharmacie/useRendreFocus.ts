"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Un bouton désactivé pendant l'envoi (« Enregistrement… ») perd le focus
 * clavier, qui tombe sur la page. Quand l'attente se termine sans fermer
 * l'écran (erreur affichée), le focus revient sur ce bouton.
 */
export function useRendreFocus(enCours: boolean, cible: RefObject<HTMLElement | null>) {
  const avant = useRef(enCours);
  useEffect(() => {
    const finAttente = avant.current && !enCours;
    avant.current = enCours;
    if (!finAttente) return;
    const actif = document.activeElement;
    if (!actif || actif === document.body) cible.current?.focus();
  }, [enCours, cible]);
}
