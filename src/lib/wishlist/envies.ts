import type { Tables } from "@/lib/supabase/types";

// Wishlist : fonctions pures (nettoyage de la saisie, prix, tri). Aucune lecture
// en base ici : voir src/app/actions/wishlist.ts.

export type Envie = Tables<"wishlist_items">;

/** Ce que saisit Vincent : du texte, vide si non renseigné. */
export type EnvieSaisie = { nom: string; prix: string };

export const ENVIE_VIDE: EnvieSaisie = { nom: "", prix: "" };

export const LONGUEUR_MAX_NOM = 120;
export const PRIX_MAX = 1_000_000;

export type Tri = "recents" | "prix";

type Nettoyage = { ok: true; valeur: { nom: string; prix_estime: number | null } } | { ok: false; erreur: string };

/** « 49,90 », « 49.9 » ou « 1 200 » → nombre ; `null` si vide ; `NaN` si illisible. */
export function lirePrix(texte: string): number | null {
  const propre = texte.replace(/[\s €]/g, "").replace(",", ".");
  if (propre === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(propre)) return Number.NaN;
  return Number(propre);
}

export function nettoyerEnvie(saisie: EnvieSaisie): Nettoyage {
  const nom = saisie.nom.replace(/\s+/g, " ").trim();
  if (!nom) return { ok: false, erreur: "Le nom est requis." };
  if (nom.length > LONGUEUR_MAX_NOM) {
    return { ok: false, erreur: `Le nom est trop long (${LONGUEUR_MAX_NOM} caractères au plus).` };
  }
  const prix = lirePrix(saisie.prix);
  if (prix !== null && (Number.isNaN(prix) || prix > PRIX_MAX)) {
    return { ok: false, erreur: "Le prix n'est pas valide. Écris un montant, par exemple 49,90." };
  }
  return { ok: true, valeur: { nom, prix_estime: prix } };
}

/** Prix d'une fiche → texte du formulaire (« 49,9 »). */
export function versSaisie(envie: Envie): EnvieSaisie {
  return {
    nom: envie.nom,
    prix: envie.prix_estime === null ? "" : String(envie.prix_estime).replace(".", ","),
  };
}

const FORMAT_EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export function formaterPrix(prix: number): string {
  return FORMAT_EUROS.format(prix);
}

/**
 * « recents » : dernier ajouté en premier. « prix » : du moins cher au plus
 * cher, les articles sans prix à la fin (à égalité, le plus récent d'abord).
 */
export function trierEnvies(envies: readonly Envie[], tri: Tri): Envie[] {
  const recentD = (a: Envie, b: Envie) => b.created_at.localeCompare(a.created_at);
  return [...envies].sort((a, b) => {
    if (tri === "recents") return recentD(a, b);
    if (a.prix_estime === null && b.prix_estime === null) return recentD(a, b);
    if (a.prix_estime === null) return 1;
    if (b.prix_estime === null) return -1;
    return a.prix_estime - b.prix_estime || recentD(a, b);
  });
}
