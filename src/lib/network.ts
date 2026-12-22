// Une erreur réseau (offline réel, ou fetch qui échoue avant même d'atteindre
// le serveur) se distingue d'une erreur métier renvoyée par le serveur (ex.
// validation) : la première déclenche une mise en file/un message hors ligne,
// la seconde doit continuer à s'afficher normalement. Utilisé à la fois par
// la file offline (`lib/offline/queue.ts`) et par le wrapper de Server Action
// (`lib/actions/runAction.ts`) — une seule définition pour éviter la dérive.
export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  if (error instanceof Error) {
    // Les trois derniers libellés sont ceux de Safari/iOS (coupure en cours de
    // requête, mode avion, délai dépassé) : sans eux, une coche faite dans une
    // zone sans réseau était annulée au lieu de partir en file.
    return /failed to fetch|fetch failed|networkerror|load failed|network connection was lost|internet connection appears to be offline|request timed out/i.test(
      error.message
    );
  }
  return false;
}

/**
 * Panne passagère qui n'est pas la faute de l'action : l'hébergeur a répondu
 * autre chose qu'un résultat d'action (portail captif, 502/504 pendant un
 * déploiement), la réponse a été coupée, ou la page ouverte date d'avant un
 * déploiement et son identifiant d'action n'existe plus sur le serveur (Next
 * lève alors `UnrecognizedActionError`, un rechargement suffit). La file hors
 * ligne ne doit pas compter ces échecs : l'action finirait abandonnée.
 * À la différence d'`isNetworkError`, le serveur a pu appliquer l'écriture.
 */
export function estPannePassagere(error: unknown): boolean {
  if (isNetworkError(error)) return true;
  if (!(error instanceof Error)) return false;
  return (
    error.name === "UnrecognizedActionError" ||
    /unexpected response was received|connection closed|was not found on the server/i.test(error.message)
  );
}
