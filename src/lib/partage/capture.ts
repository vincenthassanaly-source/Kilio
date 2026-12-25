import { LONGUEUR_MAX_CAPTURE } from "@/lib/captures/compute";

// Texte ou lien partagé depuis Android, destiné à « À classer ». Il voyage dans le
// fragment de l'adresse de l'écran de choix (`#texte=…`) : un article partagé
// dépasserait la taille permise pour une adresse, que le fragment n'atteint pas
// puisqu'il n'est jamais envoyé au serveur.

/**
 * Champs du partage réunis, un par ligne, sans répéter ce qu'un autre contient déjà.
 * Un formulaire envoie ses retours à la ligne en CRLF : ramenés à « \n ».
 */
export function texteCaptureDepuisPartage(champs: { title?: string; text?: string; url?: string }): string {
  const parties = [champs.title, champs.text, champs.url].map((p) => p?.replace(/\r\n?/g, "\n").trim() ?? "");
  return parties
    .filter((p, i) => p && !parties.some((q, j) => j !== i && (j < i ? q.includes(p) : q !== p && q.includes(p))))
    .join("\n")
    .slice(0, LONGUEUR_MAX_CAPTURE)
    .trim();
}

export function lienTextePartage(texte: string): string {
  return new URLSearchParams({ texte }).toString();
}

export function lireTextePartage(fragment: string): string {
  return new URLSearchParams(fragment.replace(/^#/, "")).get("texte") ?? "";
}
