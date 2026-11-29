// Sélection des ~3 000 références jouables et pondération de la demande.
// Avec les volumes réels d'Open Medic : les boîtes les plus délivrées. Sans :
// pondération de repli, une estimation grossière (type de médicament et
// tranche de prix) signalée par `sourcePoids = "estime"`. Fonctions pures.

import type { ProduitCatalogue, TypeGenerique } from "./types";

export const TAILLE_SELECTION_DEFAUT = 3000;

/**
 * Repli seulement : nombre maximal de boîtes d'un même groupe générique. Une
 * officine ne stocke que quelques marques par molécule ; sans ce plafond, les
 * génériques bon marché occuperaient toute la sélection.
 */
export const MAX_PAR_GROUPE_ESTIME = 3;

const POIDS_TYPE: Record<TypeGenerique | "autre", number> = {
  generique: 1,
  generique_substituable: 1,
  complement_posologique: 0.6,
  princeps: 0.8,
  autre: 0.6,
};

/** Pondération de repli : les boîtes peu chères et génériques se vendent plus que les spécialités coûteuses. */
export function poidsEstime(produit: ProduitCatalogue): number {
  const prix = produit.prixMedicamentTtc;
  const tranchePrix = prix < 1000 ? 2 : prix < 5000 ? 1 : prix < 20000 ? 0.5 : 0.2;
  return POIDS_TYPE[produit.typeGenerique ?? "autre"] * tranchePrix;
}

/**
 * Retient les `taille` boîtes les plus pondérées. `boites` (CIP13 → boîtes
 * délivrées, Open Medic) active les poids réels ; les produits absents des
 * volumes sont alors écartés. Le résultat est trié par poids décroissant, à
 * égalité par CIP13, et ses poids somment à 1.
 */
export function selectionner(
  produits: readonly ProduitCatalogue[],
  taille: number = TAILLE_SELECTION_DEFAUT,
  boites?: ReadonlyMap<string, number>,
): ProduitCatalogue[] {
  if (!Number.isInteger(taille) || taille <= 0) throw new RangeError("Taille de sélection invalide");

  const reels = boites !== undefined && boites.size > 0;
  const classes = produits
    .map((p) => ({ p, poids: reels ? (boites.get(p.cip13) ?? 0) : poidsEstime(p) }))
    .filter((x) => x.poids > 0)
    .sort((a, b) => b.poids - a.poids || a.p.cip13.localeCompare(b.p.cip13));

  const ponderes: typeof classes = [];
  const parGroupe = new Map<string, number>();
  for (const x of classes) {
    if (!reels && x.p.groupeGenerique !== null) {
      const dejaRetenus = parGroupe.get(x.p.groupeGenerique) ?? 0;
      if (dejaRetenus >= MAX_PAR_GROUPE_ESTIME) continue;
      parGroupe.set(x.p.groupeGenerique, dejaRetenus + 1);
    }
    ponderes.push(x);
    if (ponderes.length === taille) break;
  }

  const total = ponderes.reduce((somme, x) => somme + x.poids, 0);
  return ponderes.map(({ p, poids }) => ({
    ...p,
    poidsDemande: poids / total,
    sourcePoids: reels ? "open_medic" : "estime",
  }));
}
