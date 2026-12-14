import type { NextRequest } from "next/server";

/**
 * Vrai si la requête vient d'une autre origine (en-tête `Sec-Fetch-Site`
 * posé par le navigateur, non falsifiable depuis une page). Les appels
 * légitimes (app et service worker) sont same-origin ; un appel sans l'en-tête
 * (curl, anciens navigateurs) n'est pas visé ici.
 */
export function requeteInterSites(request: NextRequest): boolean {
  return request.headers.get("sec-fetch-site") === "cross-site";
}
