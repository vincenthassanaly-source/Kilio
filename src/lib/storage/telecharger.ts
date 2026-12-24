import { hoteStockageApp } from "@/lib/collection/image";
import { estUrlStockageApp } from "@/lib/url-sure";

/**
 * Télécharge un fichier dont l'adresse est lue en base. Elle doit viser le
 * stockage de l'app et ne pas rediriger : une ligne modifiée ne doit pas pouvoir
 * faire appeler une autre adresse par le serveur. Lève sinon, comme `fetch`.
 */
export async function telechargerDepuisStockage(url: string, timeoutMs: number): Promise<Response> {
  if (!estUrlStockageApp(url, hoteStockageApp())) throw new Error("Adresse de fichier hors du stockage de l'app.");
  return fetch(url, { redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
}
