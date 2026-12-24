import { pluriel } from "@/lib/pharmacie/format";

/**
 * Résultat d'une recherche, annoncé aux lecteurs d'écran à chaque frappe : la région
 * reste montée, que la liste soit vide (phrase visible) ou non (nombre, lu seulement).
 */
export function AnnonceResultats({ nombre, vide }: { nombre: number; vide: string }) {
  return (
    <p role="status" className={nombre > 0 ? "sr-only" : "text-body text-ink-2 [overflow-wrap:anywhere]"}>
      {nombre > 0 ? pluriel(nombre, "résultat") : vide}
    </p>
  );
}
