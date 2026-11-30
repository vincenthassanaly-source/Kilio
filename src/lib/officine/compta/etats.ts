// États comptables calculés à partir des pièces : balance, grand livre,
// trésorerie, compte de résultat avec soldes intermédiaires de gestion (marge
// brute globale, valeur ajoutée, EBE) et bilan. Fonctions pures, sans état.
// Les soldes sont en centimes, débit positif.

import type { Centimes } from "../argent";
import type { DateISO } from "../calendrier";
import type { Piece } from "./ecritures";
import { LIBELLES_POSTES, ORDRE_ACTIF, ORDRE_PASSIF, compteParNumero, type PosteAffiche } from "./plan";

/** Solde net (débit − crédit) de chaque compte mouvementé. */
export function soldesParCompte(pieces: readonly Piece[]): Map<string, Centimes> {
  const soldes = new Map<string, Centimes>();
  for (const piece of pieces) {
    for (const ligne of piece.lignes) {
      soldes.set(ligne.compte, (soldes.get(ligne.compte) ?? 0) + ligne.debit - ligne.credit);
    }
  }
  return soldes;
}

export type LigneBalance = {
  compte: string;
  libelle: string;
  debit: Centimes;
  credit: Centimes;
  soldeDebiteur: Centimes;
  soldeCrediteur: Centimes;
};

/** Balance générale : mouvements et soldes de chaque compte, triés par numéro. */
export function balance(pieces: readonly Piece[]): LigneBalance[] {
  const mouvements = new Map<string, { debit: Centimes; credit: Centimes }>();
  for (const piece of pieces) {
    for (const ligne of piece.lignes) {
      const m = mouvements.get(ligne.compte) ?? { debit: 0, credit: 0 };
      m.debit += ligne.debit;
      m.credit += ligne.credit;
      mouvements.set(ligne.compte, m);
    }
  }
  return [...mouvements.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([compte, m]) => ({
      compte,
      libelle: compteParNumero(compte)?.libelle ?? compte,
      debit: m.debit,
      credit: m.credit,
      soldeDebiteur: Math.max(0, m.debit - m.credit),
      soldeCrediteur: Math.max(0, m.credit - m.debit),
    }));
}

export type LigneGrandLivre = {
  date: DateISO;
  piece: string;
  libelle: string;
  debit: Centimes;
  credit: Centimes;
  /** Solde cumulé après cette ligne (débit positif). */
  solde: Centimes;
};

/** Mouvements d'un compte par ordre chronologique (à date égale, ordre des pièces), avec solde cumulé. */
export function grandLivre(pieces: readonly Piece[], compte: string): LigneGrandLivre[] {
  const lignes = pieces
    .flatMap((p, rang) => p.lignes.filter((l) => l.compte === compte).map((l) => ({ p, rang, l })))
    .sort((a, b) => a.p.date.localeCompare(b.p.date) || a.rang - b.rang);
  let solde = 0;
  return lignes.map(({ p, l }) => {
    solde += l.debit - l.credit;
    return { date: p.date, piece: p.id, libelle: p.libelle, debit: l.debit, credit: l.credit, solde };
  });
}

/** Solde bancaire (compte 512), négatif en cas de découvert. */
export function tresorerie(pieces: readonly Piece[]): Centimes {
  return soldesParCompte(pieces).get("512") ?? 0;
}

// ── Compte de résultat et soldes intermédiaires de gestion ───────────────────

export type CompteDeResultat = {
  ventes: Centimes;
  honoraires: Centimes;
  autresPrestations: Centimes;
  /** Ventes de marchandises + honoraires + autres prestations. */
  chiffreAffaires: Centimes;
  achats: Centimes;
  remisesObtenues: Centimes;
  variationStock: Centimes;
  /** Achats − remises + variation de stock (coût d'achat des marchandises vendues). */
  coutAchatMarchandisesVendues: Centimes;
  margeCommerciale: Centimes;
  /** Marge commerciale + honoraires + autres prestations (définition CGP). */
  margeBruteGlobale: Centimes;
  chargesExternes: Centimes;
  loyer: Centimes;
  valeurAjoutee: Centimes;
  impotsTaxes: Centimes;
  fraisPersonnel: Centimes;
  cotisationsExploitant: Centimes;
  /** Avant rémunération du titulaire, comme les statistiques CGP. */
  ebe: Centimes;
  remunerationExploitant: Centimes;
  dotationsAmortissements: Centimes;
  resultatExploitation: Centimes;
  resultatFinancier: Centimes;
  resultatAvantImpot: Centimes;
  impotSurLesSocietes: Centimes;
  resultatNet: Centimes;
};

const COMPTES_CHARGES_EXTERNES = ["606", "613", "615", "616", "622", "626"];

export function compteDeResultat(pieces: readonly Piece[]): CompteDeResultat {
  const soldes = soldesParCompte(pieces);
  const net = (prefixes: readonly string[]): Centimes => {
    let total = 0;
    for (const [compte, solde] of soldes) if (prefixes.some((p) => compte.startsWith(p))) total += solde;
    return total;
  };
  const charge = (...prefixes: string[]) => net(prefixes);
  // `0 - x` plutôt que `-x` : évite le zéro négatif (-0) quand le solde est nul.
  const produit = (...prefixes: string[]) => 0 - net(prefixes);

  const ventes = produit("707");
  const honoraires = produit("7061");
  const autresPrestations = produit("7062");
  const achats = charge("607");
  const remisesObtenues = produit("609");
  const variationStock = charge("6037");
  const coutAchatMarchandisesVendues = achats - remisesObtenues + variationStock;
  const margeCommerciale = ventes - coutAchatMarchandisesVendues;
  const margeBruteGlobale = margeCommerciale + honoraires + autresPrestations;
  const chargesExternes = charge(...COMPTES_CHARGES_EXTERNES);
  const valeurAjoutee = margeBruteGlobale - chargesExternes;
  const impotsTaxes = charge("635");
  const fraisPersonnel = charge("641", "645");
  const cotisationsExploitant = charge("646");
  const ebe = valeurAjoutee - impotsTaxes - fraisPersonnel - cotisationsExploitant;
  const remunerationExploitant = charge("644");
  const dotationsAmortissements = charge("681");
  const resultatExploitation = ebe - remunerationExploitant - dotationsAmortissements;
  const resultatFinancier = 0 - charge("661");
  const resultatAvantImpot = resultatExploitation + resultatFinancier;
  const impotSurLesSocietes = charge("695");

  return {
    ventes,
    honoraires,
    autresPrestations,
    chiffreAffaires: ventes + honoraires + autresPrestations,
    achats,
    remisesObtenues,
    variationStock,
    coutAchatMarchandisesVendues,
    margeCommerciale,
    margeBruteGlobale,
    chargesExternes,
    loyer: charge("613"),
    valeurAjoutee,
    impotsTaxes,
    fraisPersonnel,
    cotisationsExploitant,
    ebe,
    remunerationExploitant,
    dotationsAmortissements,
    resultatExploitation,
    resultatFinancier,
    resultatAvantImpot,
    impotSurLesSocietes,
    resultatNet: resultatAvantImpot - impotSurLesSocietes,
  };
}

export type RatiosSurCa = {
  margeBruteGlobale: number;
  chargesExternes: number;
  loyer: number;
  fraisPersonnel: number;
  ebe: number;
  resultatNet: number;
};

/** Principaux soldes en part du chiffre d'affaires, pour la comparaison aux statistiques sectorielles (CGP). */
export function ratiosSurCa(resultat: CompteDeResultat): RatiosSurCa {
  const ca = resultat.chiffreAffaires;
  const part = (montant: Centimes) => (ca === 0 ? 0 : montant / ca);
  return {
    margeBruteGlobale: part(resultat.margeBruteGlobale),
    chargesExternes: part(resultat.chargesExternes),
    loyer: part(resultat.loyer),
    fraisPersonnel: part(resultat.fraisPersonnel),
    ebe: part(resultat.ebe),
    resultatNet: part(resultat.resultatNet),
  };
}

// ── Bilan ────────────────────────────────────────────────────────────────────

type LigneBilan = { poste: PosteAffiche; libelle: string; montant: Centimes };

export type Bilan = {
  actif: LigneBilan[];
  passif: LigneBilan[];
  totalActif: Centimes;
  totalPassif: Centimes;
  equilibre: boolean;
};

/**
 * Bilan à partir des pièces. Le résultat de l'exercice en cours (produits − charges non encore
 * soldés) est ajouté au passif, donc le bilan équilibre avant comme après la clôture. Un solde
 * de sens inverse est reclassé : banque créditrice → concours bancaires, autre compte d'actif
 * créditeur → autres dettes, compte de passif débiteur → autres créances.
 */
export function bilan(pieces: readonly Piece[]): Bilan {
  const actif = new Map<PosteAffiche, Centimes>();
  const passif = new Map<PosteAffiche, Centimes>();
  const ajouter = (poste: Map<PosteAffiche, Centimes>, cle: PosteAffiche, montant: Centimes) => {
    poste.set(cle, (poste.get(cle) ?? 0) + montant);
  };

  let resultatEnCours = 0;
  for (const [numero, solde] of soldesParCompte(pieces)) {
    const compte = compteParNumero(numero);
    if (!compte) continue;
    if (compte.nature === "charge" || compte.nature === "produit") {
      resultatEnCours -= solde;
    } else if (compte.poste) {
      if (compte.nature === "actif") ajouter(actif, compte.poste, solde);
      else ajouter(passif, compte.poste, -solde);
    }
  }
  // Poste à part du compte 120 (résultats des exercices clos) : après la clôture, les deux coexistent et ne doivent pas être additionnés sous un seul libellé.
  ajouter(passif, "resultat_en_cours", resultatEnCours);

  for (const [poste, montant] of [...actif]) {
    if (montant >= 0) continue;
    actif.delete(poste);
    ajouter(passif, poste === "disponibilites" ? "concours_bancaires" : "autres_dettes", -montant);
  }
  for (const [poste, montant] of [...passif]) {
    if (montant >= 0 || poste === "resultat" || poste === "resultat_en_cours") continue;
    passif.delete(poste);
    ajouter(actif, "autres_creances", -montant);
  }

  const lignes = (postes: Map<PosteAffiche, Centimes>, ordre: readonly PosteAffiche[]): LigneBilan[] =>
    ordre
      .filter((poste) => (postes.get(poste) ?? 0) !== 0)
      .map((poste) => ({ poste, libelle: LIBELLES_POSTES[poste], montant: postes.get(poste) ?? 0 }));

  const lignesActif = lignes(actif, ORDRE_ACTIF);
  const lignesPassif = lignes(passif, ORDRE_PASSIF);
  const totalActif = lignesActif.reduce((somme, l) => somme + l.montant, 0);
  const totalPassif = lignesPassif.reduce((somme, l) => somme + l.montant, 0);
  return { actif: lignesActif, passif: lignesPassif, totalActif, totalPassif, equilibre: totalActif === totalPassif };
}
