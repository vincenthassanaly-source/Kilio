import { metaText } from "@/lib/ui";

/** Longueur maximale d'un nom de partie (la même que le serveur, `actions/officine.ts`). */
export const LONGUEUR_MAX_NOM = 60;
/** Le compteur n'apparaît qu'à l'approche de la limite : un nom court n'a pas à être compté. */
const SEUIL_COMPTEUR = 50;

/**
 * « 52/60 » sous le champ du nom à partir de 50 caractères : sans lui, la saisie s'arrêtait en silence au 60ᵉ, au
 * milieu d'un mot. Relier le champ par `aria-describedby={id}` quand `compteurVisible(longueur)`.
 */
export function CompteurNom({ id, longueur }: { id: string; longueur: number }) {
  if (!compteurVisible(longueur)) return null;
  return (
    <p id={id} className={`${metaText} self-end ${longueur >= LONGUEUR_MAX_NOM ? "font-medium text-ink" : ""}`}>
      {longueur}/{LONGUEUR_MAX_NOM}
    </p>
  );
}

export const compteurVisible = (longueur: number) => longueur >= SEUIL_COMPTEUR;
