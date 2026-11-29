// Construction du catalogue : jointure des fichiers BDPM, filtrage des boîtes
// remboursables en vente, reconstitution du prix fabricant HT (absent de la
// BDPM) et catégories de remise. Fonction pure.

import type { DateISO } from "../calendrier";
import type { DisponibiliteBdpm, GeneriqueBdpm, PresentationBdpm, SpecialiteBdpm } from "./bdpm";
import { rupturesEnCours } from "./bdpm";
import { pfhtDepuisPrixMedicament } from "../regles/marge";
import type { ProduitCatalogue, TypeGenerique } from "./types";

export type EntreesCatalogue = {
  presentations: readonly PresentationBdpm[];
  specialites: ReadonlyMap<string, SpecialiteBdpm>;
  generiques: ReadonlyMap<string, GeneriqueBdpm>;
  disponibilites: readonly DisponibiliteBdpm[];
};

export type RaisonRejet =
  | "presentation_inactive"
  | "non_commercialisee"
  | "specialite_inconnue"
  | "specialite_non_commercialisee"
  | "non_remboursable"
  | "prix_absent"
  | "prix_incoherent";

export type ResultatCatalogue = {
  produits: ProduitCatalogue[];
  rejets: Partial<Record<RaisonRejet, number>>;
};

const TYPES_GENERIQUES_REMISE: readonly TypeGenerique[] = ["generique", "generique_substituable", "complement_posologique"];

/**
 * Boîtes remboursables actuellement en vente. `date` fixe les règles de prix
 * appliquées à la reconstitution du PFHT. Un prix dont l'écart avec le modèle
 * dépasse 1 centime est rejeté (règle de prix qui ne s'applique pas).
 */
export function construireCatalogue(entrees: EntreesCatalogue, date: DateISO): ResultatCatalogue {
  const { parCis, parCip } = rupturesEnCours(entrees.disponibilites);
  const rejets: Partial<Record<RaisonRejet, number>> = {};
  const rejeter = (raison: RaisonRejet) => {
    rejets[raison] = (rejets[raison] ?? 0) + 1;
  };
  const produits = new Map<string, ProduitCatalogue>();

  for (const p of entrees.presentations) {
    if (p.statutAdmin !== "Présentation active") {
      rejeter("presentation_inactive");
      continue;
    }
    if (!p.etatCommercialisation.startsWith("Déclaration de commercialisation")) {
      rejeter("non_commercialisee");
      continue;
    }
    const specialite = entrees.specialites.get(p.cis);
    if (!specialite) {
      rejeter("specialite_inconnue");
      continue;
    }
    if (specialite.etatCommercialisation !== "Commercialisée") {
      rejeter("specialite_non_commercialisee");
      continue;
    }
    if (p.tauxRemboursement.length === 0) {
      rejeter("non_remboursable");
      continue;
    }
    if (p.prixMedicament === null || p.prixMedicament <= 0) {
      rejeter("prix_absent");
      continue;
    }
    const { pfht, ecart } = pfhtDepuisPrixMedicament(p.prixMedicament, "remboursable", date);
    if (ecart > 1) {
      rejeter("prix_incoherent");
      continue;
    }
    const generique = entrees.generiques.get(p.cis) ?? null;
    const honoraire = p.honoraire ?? 0;
    produits.set(p.cip13, {
      cip13: p.cip13,
      cis: p.cis,
      libelle: p.libelle,
      denomination: specialite.denomination,
      titulaire: specialite.titulaire,
      prixMedicamentTtc: p.prixMedicament,
      honoraireTtc: honoraire,
      prixPublicTtc: p.prixPublic ?? p.prixMedicament + honoraire,
      pfht,
      ecartPrix: ecart,
      tauxRemboursement: Math.max(...p.tauxRemboursement),
      groupeGenerique: generique?.groupe ?? null,
      typeGenerique: generique?.type ?? null,
      categorieRemise: generique && TYPES_GENERIQUES_REMISE.includes(generique.type) ? "generique" : "autre_remboursable",
      categorieTva: "remboursable",
      rupture: parCip.get(p.cip13) ?? parCis.get(p.cis) ?? null,
      poidsDemande: 0,
      sourcePoids: "estime",
    });
  }
  return { produits: [...produits.values()], rejets };
}
