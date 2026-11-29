// Cotisations sociales annuelles d'un pharmacien titulaire en nom propre
// (barème CAVP/Urssaf 2026 du dossier de recherche). Simplifications
// signalées dans la règle : revenu de référence et assiette de CSG/CRDS
// assimilés à l'assiette sociale.

import { arrondir, type Centimes } from "../argent";
import type { DateISO } from "../calendrier";
import { COTISATIONS_TITULAIRE, type ParametresCotisations } from "./donnees";
import { valeurA } from "./resoudre";

export type CotisationsTitulaire = {
  maladie: Centimes;
  indemnitesJournalieres: Centimes;
  allocationsFamiliales: Centimes;
  retraiteBase: Centimes;
  retraiteComplementaire: Centimes;
  invaliditeDeces: Centimes;
  csgCrds: Centimes;
  formationProfessionnelle: Centimes;
  total: Centimes;
};

/** Taux interpolé linéairement entre les paliers (assiette exprimée en multiples du PASS). */
function tauxInterpole(ratio: number, paliers: ParametresCotisations["maladie"]["paliers"]): number {
  if (ratio <= paliers[0].ratioPass) return paliers[0].taux;
  for (let i = 1; i < paliers.length; i++) {
    const a = paliers[i - 1];
    const b = paliers[i];
    if (ratio <= b.ratioPass) return a.taux + ((b.taux - a.taux) * (ratio - a.ratioPass)) / (b.ratioPass - a.ratioPass);
  }
  return paliers[paliers.length - 1].taux;
}

function maladie(assiette: Centimes, p: ParametresCotisations): Centimes {
  const plafond = p.maladie.plafondRatioPass * p.pass;
  if (assiette >= plafond) {
    const tauxPlein = p.maladie.paliers[p.maladie.paliers.length - 1].taux;
    return arrondir(tauxPlein * plafond + p.maladie.tauxAuDessus * (assiette - plafond));
  }
  // Taux progressif appliqué à l'ensemble de l'assiette.
  return arrondir(tauxInterpole(assiette / p.pass, p.maladie.paliers) * assiette);
}

function allocationsFamiliales(assiette: Centimes, p: ParametresCotisations): Centimes {
  const { debutRatioPass, finRatioPass, taux } = p.allocationsFamiliales;
  const ratio = assiette / p.pass;
  if (ratio <= debutRatioPass) return 0;
  const tauxApplique = ratio >= finRatioPass ? taux : (taux * (ratio - debutRatioPass)) / (finRatioPass - debutRatioPass);
  return arrondir(tauxApplique * assiette);
}

/** Cotisations de l'année pour une assiette sociale (revenu professionnel) en centimes. */
export function cotisationsTitulaire(assiette: Centimes, date: DateISO): CotisationsTitulaire {
  if (!Number.isFinite(assiette)) throw new RangeError("Assiette invalide");
  const p = valeurA(COTISATIONS_TITULAIRE, date);
  const a = Math.max(0, assiette);

  const ij = p.indemnitesJournalieres;
  const assietteIj = Math.min(Math.max(a, ij.assietteMinRatioPass * p.pass), ij.plafondRatioPass * p.pass);

  const rb = p.retraiteBase;
  const assietteRb = Math.max(a, rb.assietteMin);

  const classe = p.retraiteComplementaire.find((c) => c.revenuMax !== null && a <= c.revenuMax);
  const retraiteComplementaire = (classe ?? p.retraiteComplementaire[p.retraiteComplementaire.length - 1]).montant;

  const parties = {
    maladie: maladie(a, p),
    indemnitesJournalieres: arrondir(assietteIj * ij.taux),
    allocationsFamiliales: allocationsFamiliales(a, p),
    retraiteBase:
      arrondir(Math.min(assietteRb, p.pass) * rb.tranche1) +
      arrondir(Math.min(assietteRb, rb.plafondTranche2RatioPass * p.pass) * rb.tranche2),
    retraiteComplementaire,
    invaliditeDeces: p.invaliditeDeces,
    csgCrds: arrondir(a * p.csgCrds),
    formationProfessionnelle: p.formationProfessionnelle,
  };
  return { ...parties, total: Object.values(parties).reduce((s, v) => s + v, 0) };
}
