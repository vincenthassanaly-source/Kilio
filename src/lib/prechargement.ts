/**
 * Exécute `tache` quand le navigateur est inactif, sans retarder l'affichage
 * initial (repli sur un délai court pour Safari, qui n'a pas
 * requestIdleCallback). Renvoie la fonction d'annulation, à utiliser comme
 * nettoyage d'effet.
 *
 * Sert à précharger les composants `next/dynamic` : sortis du JS initial, ils
 * sont quand même là (et dans le cache du service worker) au premier appui.
 */
export function quandInactif(tache: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(tache, { timeout: 3000 });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = window.setTimeout(tache, 1500);
  return () => window.clearTimeout(timer);
}

/** Déclenche un `import()` en ignorant l'échec : `next/dynamic` retente à l'ouverture. */
export function precharger(...imports: (() => Promise<unknown>)[]): void {
  for (const charger of imports) void charger().catch(() => {});
}
