// Générateurs d'écritures : chaque opération du moteur (vente, achat, règlement,
// paie, clôture…) produit une pièce équilibrée, vérifiée à la construction. Le
// moteur ne saisit jamais de ligne à la main, il appelle ces fonctions.
// Les montants sont des centimes entiers ; les taux de TVA viennent des règles
// datées. Module neutre (ni "use server" ni "use client").

import { appliquerTaux, type Centimes } from "../argent";
import type { DateISO } from "../calendrier";
import type { CategorieTva } from "../regles/donnees";
import { tauxTva } from "../regles/marge";
import { verifierPiece } from "./invariants";
import type { CompteAchat, CompteVente } from "./plan";

/** AC achats, VE ventes, BQ banque, PAIE paie, OD opérations diverses, AN à-nouveaux. */
export type Journal = "AC" | "VE" | "BQ" | "PAIE" | "OD" | "AN";

type Ligne = { compte: string; debit: Centimes; credit: Centimes };

export type Piece = {
  id: string;
  date: DateISO;
  journal: Journal;
  libelle: string;
  lignes: Ligne[];
};

type Base = { id: string; date: DateISO };

const debiter = (compte: string, montant: Centimes): Ligne => ({ compte, debit: montant, credit: 0 });
const crediter = (compte: string, montant: Centimes): Ligne => ({ compte, debit: 0, credit: montant });

function construire(base: Base, journal: Journal, libelle: string, lignes: readonly Ligne[]): Piece {
  const piece: Piece = {
    id: base.id,
    date: base.date,
    journal,
    libelle,
    lignes: lignes.filter((l) => l.debit !== 0 || l.credit !== 0),
  };
  const problemes = verifierPiece(piece);
  if (problemes.length > 0) throw new Error(`Pièce ${base.id} invalide : ${problemes.join(" ; ")}`);
  return piece;
}

function calculerTva(ht: Centimes, categorie: CategorieTva | null, date: DateISO): Centimes {
  return categorie === null ? 0 : appliquerTaux(ht, tauxTva(categorie, date));
}

// ── Ventes et achats ─────────────────────────────────────────────────────────

export type LigneVente = { compte: CompteVente; ht: Centimes; categorieTva: CategorieTva | null };

/**
 * Ventes d'une période : le TTC est encaissé au comptoir (banque) pour la part du
 * patient, et dû par l'assurance maladie et les complémentaires pour le reste.
 */
export function ecritureVentes(
  entree: Base & { lignes: readonly LigneVente[]; tiersPayantAmo: Centimes; tiersPayantAmc: Centimes },
): Piece {
  const { date, lignes, tiersPayantAmo, tiersPayantAmc } = entree;
  const totalHt = lignes.reduce((somme, l) => somme + l.ht, 0);
  const totalTva = lignes.reduce((somme, l) => somme + calculerTva(l.ht, l.categorieTva, date), 0);
  const patient = totalHt + totalTva - tiersPayantAmo - tiersPayantAmc;
  if (patient < 0) throw new RangeError("Les parts du tiers payant dépassent le montant TTC des ventes");
  return construire(entree, "VE", "Ventes de la période", [
    debiter("512", patient),
    debiter("4111", tiersPayantAmo),
    debiter("4112", tiersPayantAmc),
    ...lignes.map((l) => crediter(l.compte, l.ht)),
    crediter("44571", totalTva),
  ]);
}

export type LigneAchat = { compte: CompteAchat; htBrut: Centimes; remiseHt: Centimes; categorieTva: CategorieTva };

/**
 * Achats facturés par un fournisseur : achat brut, remises obtenues (compte 609)
 * et TVA déductible calculée sur le net, dette fournisseur TTC.
 */
export function ecritureAchats(entree: Base & { lignes: readonly LigneAchat[] }): Piece {
  const { date, lignes } = entree;
  let remises = 0;
  let tvaDeductible = 0;
  let dette = 0;
  for (const l of lignes) {
    if (l.remiseHt < 0 || l.remiseHt > l.htBrut) throw new RangeError("La remise doit être comprise entre 0 et le montant brut");
    const net = l.htBrut - l.remiseHt;
    const tva = calculerTva(net, l.categorieTva, date);
    remises += l.remiseHt;
    tvaDeductible += tva;
    dette += net + tva;
  }
  return construire(entree, "AC", "Achats de marchandises", [
    ...lignes.map((l) => debiter(l.compte, l.htBrut)),
    crediter("609", remises),
    debiter("44566", tvaDeductible),
    crediter("401", dette),
  ]);
}

/**
 * Régularisation de remise refacturée par un laboratoire (engagement de volume non tenu) : la remise obtenue
 * est reprise (débit du compte 609), avec sa TVA déductible, et due au fournisseur.
 */
export function ecritureRegularisationRemise(entree: Base & { libelle: string; montantHt: Centimes; categorieTva: CategorieTva }): Piece {
  if (entree.montantHt <= 0) throw new RangeError("La régularisation doit être positive");
  const tva = calculerTva(entree.montantHt, entree.categorieTva, entree.date);
  return construire(entree, "AC", entree.libelle, [debiter("609", entree.montantHt), debiter("44566", tva), crediter("401", entree.montantHt + tva)]);
}

/**
 * Charge ou immobilisation payée à un fournisseur ou directement en banque.
 * `categorieTva` nulle : opération sans TVA. Une immobilisation (compte de classe 2) porte la TVA sur immobilisations.
 */
export function ecritureCharge(
  entree: Base & {
    compte: string;
    libelle?: string;
    ht: Centimes;
    categorieTva: CategorieTva | null;
    reglement: "fournisseur" | "banque";
  },
): Piece {
  const tva = calculerTva(entree.ht, entree.categorieTva, entree.date);
  const compteTva = entree.compte.startsWith("2") ? "44562" : "44566";
  return construire(entree, entree.reglement === "banque" ? "BQ" : "AC", entree.libelle ?? `Charge ${entree.compte}`, [
    debiter(entree.compte, entree.ht),
    debiter(compteTva, tva),
    crediter(entree.reglement === "banque" ? "512" : "401", entree.ht + tva),
  ]);
}

// ── Règlements ───────────────────────────────────────────────────────────────

/**
 * Règlement par la banque d'un compte de tiers. Encaissement : la banque est débitée
 * (paiement du tiers payant) ; décaissement : le compte est débité (fournisseur, salaires,
 * cotisations, TVA, impôt).
 */
export function ecritureReglement(
  entree: Base & { compte: string; montant: Centimes; sens: "encaissement" | "decaissement"; libelle?: string },
): Piece {
  const { compte, montant, sens } = entree;
  return construire(entree, "BQ", entree.libelle ?? (sens === "encaissement" ? `Encaissement ${compte}` : `Règlement ${compte}`), [
    sens === "encaissement" ? debiter("512", montant) : debiter(compte, montant),
    sens === "encaissement" ? crediter(compte, montant) : crediter("512", montant),
  ]);
}

// ── Personnel ────────────────────────────────────────────────────────────────

/** Paie d'un mois : salaire brut, cotisations salariales retenues, charges patronales. Net à payer = brut − salariales. */
export function ecriturePaie(
  entree: Base & { brut: Centimes; chargesSalariales: Centimes; chargesPatronales: Centimes },
): Piece {
  const { brut, chargesSalariales, chargesPatronales } = entree;
  if (chargesSalariales > brut) throw new RangeError("Les cotisations salariales dépassent le salaire brut");
  return construire(entree, "PAIE", "Paie du personnel", [
    debiter("641", brut),
    debiter("645", chargesPatronales),
    crediter("421", brut - chargesSalariales),
    crediter("431", chargesSalariales + chargesPatronales),
  ]);
}

/** Rémunération du titulaire (non salarié) et cotisations sociales personnelles. */
export function ecritureRemunerationExploitant(entree: Base & { remuneration: Centimes; cotisations: Centimes }): Piece {
  return construire(entree, "PAIE", "Rémunération et cotisations de l'exploitant", [
    debiter("644", entree.remuneration),
    debiter("646", entree.cotisations),
    crediter("421", entree.remuneration),
    crediter("431", entree.cotisations),
  ]);
}

// ── Opérations de clôture ────────────────────────────────────────────────────

/** Ajuste le stock à sa valeur de fin de période (variation de stock) ; `null` si le stock n'a pas changé. */
export function ecritureVariationStock(entree: Base & { stockInitial: Centimes; stockFinal: Centimes }): Piece | null {
  const ecart = entree.stockFinal - entree.stockInitial;
  if (ecart === 0) return null;
  return construire(entree, "OD", "Variation de stock de marchandises", [
    ecart > 0 ? debiter("37", ecart) : debiter("6037", -ecart),
    ecart > 0 ? crediter("6037", ecart) : crediter("37", -ecart),
  ]);
}

export function ecritureAmortissement(
  entree: Base & { dotation: Centimes; compteAmortissement: "2815" | "2818" },
): Piece {
  return construire(entree, "OD", "Dotation aux amortissements", [
    debiter("681", entree.dotation),
    crediter(entree.compteAmortissement, entree.dotation),
  ]);
}

/** Échéance d'emprunt : capital remboursé et intérêts, prélevés en banque. */
export function ecritureEcheanceEmprunt(entree: Base & { capital: Centimes; interets: Centimes }): Piece {
  return construire(entree, "BQ", "Échéance d'emprunt", [
    debiter("164", entree.capital),
    debiter("661", entree.interets),
    crediter("512", entree.capital + entree.interets),
  ]);
}

/**
 * Liquidation de la TVA du mois : solde la TVA collectée et la TVA déductible (y compris
 * un crédit antérieur). Le net est à décaisser (44551) ou à reporter (44567).
 */
export function ecritureLiquidationTva(
  entree: Base & { collectee: Centimes; deductibleBiensServices: Centimes; deductibleImmobilisations: Centimes; creditAnterieur: Centimes },
): Piece {
  const { collectee, deductibleBiensServices, deductibleImmobilisations, creditAnterieur } = entree;
  const net = collectee - (deductibleBiensServices + deductibleImmobilisations + creditAnterieur);
  return construire(entree, "OD", "Liquidation de la TVA", [
    debiter("44571", collectee),
    crediter("44566", deductibleBiensServices),
    crediter("44562", deductibleImmobilisations),
    crediter("44567", creditAnterieur),
    net > 0 ? crediter("44551", net) : debiter("44567", -net),
  ]);
}

export function ecritureImpotSocietes(entree: Base & { impot: Centimes }): Piece {
  return construire(entree, "OD", "Impôt sur les sociétés", [debiter("695", entree.impot), crediter("444", entree.impot)]);
}

/**
 * Détermination du résultat : solde tous les comptes de charges et de produits
 * (soldes en centimes, débit positif) et vire la différence au compte 120.
 * `null` s'il n'y a rien à solder.
 */
export function ecritureCloture(entree: Base & { soldes: ReadonlyMap<string, Centimes> }): Piece | null {
  const lignes: Ligne[] = [];
  for (const [compte, net] of entree.soldes) {
    if (net === 0 || !/^[67]/.test(compte)) continue;
    lignes.push(net > 0 ? crediter(compte, net) : debiter(compte, -net));
  }
  if (lignes.length === 0) return null;
  const debit = lignes.reduce((somme, l) => somme + l.debit, 0);
  const credit = lignes.reduce((somme, l) => somme + l.credit, 0);
  lignes.push(debit > credit ? crediter("120", debit - credit) : debiter("120", credit - debit));
  return construire(entree, "OD", "Clôture de l'exercice : détermination du résultat", lignes);
}

/** Bilan d'ouverture : soldes initiaux par compte, débit positif et crédit négatif ; la somme doit être nulle. */
export function ecritureOuverture(entree: Base & { soldes: Readonly<Record<string, Centimes>> }): Piece {
  // Tri explicite par numéro de compte : l'ordre des clés d'un objet dépend de leur forme (entiers d'abord).
  const lignes = Object.entries(entree.soldes)
    .filter(([, net]) => net !== 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([compte, net]) => (net > 0 ? debiter(compte, net) : crediter(compte, -net)));
  return construire(entree, "AN", "Bilan d'ouverture", lignes);
}

// ── Export à plat ────────────────────────────────────────────────────────────

/** Une ligne de journal telle qu'elle sera stockée (table `officine_ecritures`). */
export type EcritureComptable = {
  date: DateISO;
  journal: Journal;
  piece: string;
  libelle: string;
  compte: string;
  debit: Centimes;
  credit: Centimes;
};

export function aplatirEcritures(pieces: readonly Piece[]): EcritureComptable[] {
  return pieces.flatMap((p) =>
    p.lignes.map((l) => ({
      date: p.date,
      journal: p.journal,
      piece: p.id,
      libelle: p.libelle,
      compte: l.compte,
      debit: l.debit,
      credit: l.credit,
    })),
  );
}
