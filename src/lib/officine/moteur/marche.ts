// Marché d'une officine : décomposition annuelle des ventes en segments, avec
// leurs volumes (boîtes) et leur prix fabricant moyen, calibrée pour que la
// marge commerciale du profil CGP soit exactement reproduite.
//
// Ancrages sourcés : le nombre de boîtes vient des honoraires de dispensation
// CGP (166,2 K€ à 1,00 € la boîte) ; 42,13 % de l'activité remboursable porte
// sur des spécialités à plus de 150 € de PFHT (CGP) ; les génériques pèsent
// environ 16 % du remboursable (déduit des 55 000 € de remises moyennes, IGAS-IGF,
// confiance C). Hypothèses N : 65 % des ventes sont remboursables (vente libre
// d'environ 35 % du marché, IQVIA), 8 % du CA en parapharmacie (confiance C),
// 2,4 boîtes par ordonnance. La marge de la médication familiale et de la
// parapharmacie est le SOLDE qui boucle la marge commerciale.

import { arrondir, type Centimes } from "../argent";
import { honoraireHt } from "../regles/marge";
import type { OfficineReprise } from "../scenarios/reprise";
import { CONDITIONS_DEFAUT, margeBoite, pfhtDepuisPrixVenteHt, prixVenteHt, type SegmentRemboursable } from "./prix";

const PART_REMBOURSABLE_DES_VENTES = 0.65;
const PART_CHERS_DU_REMBOURSABLE = 0.4213;
const PART_GENERIQUES_DU_REMBOURSABLE = 0.16;
const PART_PARAPHARMACIE_DU_CA = 0.08;
const PART_HONORAIRES_PAR_BOITE = 166.2 / (166.2 + 62.2);
export const BOITES_PAR_ORDONNANCE = 2.4;
const PFHT_REFERENCE = { chers: 25000, generiques: 280 };

export type SegmentMarche = {
  ventesAnnuelles: Centimes;
  boitesAnnuelles: number;
  /** Prix fabricant HT moyen d'une boîte du segment. */
  pfht: Centimes;
};

export type Marche = {
  remboursables: Record<SegmentRemboursable, SegmentMarche>;
  /** Médication familiale non remboursable. */
  otcAnnuel: Centimes;
  /** Parapharmacie, dispositifs et autres produits à prix libre. */
  paraAnnuel: Centimes;
  /** Taux de marge (marge / vente HT) de la médication familiale et de la parapharmacie, au prix de référence. */
  tauxMargeNonRemboursable: number;
  ordonnancesAnnuelles: number;
  honoraireOrdonnanceMoyen: Centimes;
  prestationsAnnuelles: Centimes;
};

export function construireMarche(officine: OfficineReprise): Marche {
  const date = officine.dateOuverture;
  const profil = officine.profil;

  const ventesRemboursables = arrondir(profil.ventes * PART_REMBOURSABLE_DES_VENTES);
  const ventesChers = arrondir(ventesRemboursables * PART_CHERS_DU_REMBOURSABLE);
  const ventesGeneriques = arrondir(ventesRemboursables * PART_GENERIQUES_DU_REMBOURSABLE);
  const ventesStandard = ventesRemboursables - ventesChers - ventesGeneriques;

  const honorairesBoite = honoraireHt("HB", date);
  const boitesTotal = (profil.honorairesDispensation * PART_HONORAIRES_PAR_BOITE) / honorairesBoite;
  const boitesChers = ventesChers / prixVenteHt(PFHT_REFERENCE.chers, date);
  const boitesGeneriques = ventesGeneriques / prixVenteHt(PFHT_REFERENCE.generiques, date);
  const boitesStandard = boitesTotal - boitesChers - boitesGeneriques;
  if (boitesStandard <= 0) throw new RangeError("Marché incohérent : plus de boîtes spécialisées que de boîtes dispensées");

  const pfhtStandard = pfhtDepuisPrixVenteHt(ventesStandard / boitesStandard, date);
  if (pfhtStandard < 100 || pfhtStandard > 30000) throw new RangeError("Marché incohérent : prix moyen des remboursables hors bornes");

  const remboursables: Marche["remboursables"] = {
    generiques: { ventesAnnuelles: ventesGeneriques, boitesAnnuelles: boitesGeneriques, pfht: PFHT_REFERENCE.generiques },
    standard: { ventesAnnuelles: ventesStandard, boitesAnnuelles: boitesStandard, pfht: arrondir(pfhtStandard) },
    chers: { ventesAnnuelles: ventesChers, boitesAnnuelles: boitesChers, pfht: PFHT_REFERENCE.chers },
  };

  const margeRemboursable = (Object.keys(remboursables) as SegmentRemboursable[]).reduce(
    (somme, segment) => somme + remboursables[segment].boitesAnnuelles * margeBoite(segment, remboursables[segment].pfht, date, CONDITIONS_DEFAUT),
    0,
  );

  const paraAnnuel = arrondir(profil.chiffreAffaires * PART_PARAPHARMACIE_DU_CA);
  const otcAnnuel = profil.ventes - ventesRemboursables - paraAnnuel;
  if (otcAnnuel <= 0) throw new RangeError("Marché incohérent : pas de place pour la médication familiale");

  const tauxMargeNonRemboursable = (profil.margeCommerciale - margeRemboursable) / (otcAnnuel + paraAnnuel);
  if (tauxMargeNonRemboursable < 0.15 || tauxMargeNonRemboursable > 0.65) {
    throw new RangeError(`Marché incohérent : taux de marge de la vente libre hors bornes (${tauxMargeNonRemboursable.toFixed(3)})`);
  }

  const ordonnancesAnnuelles = boitesTotal / BOITES_PAR_ORDONNANCE;
  const honorairesOrdonnance = profil.honorairesDispensation - boitesTotal * honorairesBoite;

  return {
    remboursables,
    otcAnnuel,
    paraAnnuel,
    tauxMargeNonRemboursable,
    ordonnancesAnnuelles,
    honoraireOrdonnanceMoyen: arrondir(honorairesOrdonnance / ordonnancesAnnuelles),
    prestationsAnnuelles: profil.autresPrestations,
  };
}
