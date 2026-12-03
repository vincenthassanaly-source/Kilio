// Mise en forme pédagogique des états comptables, sans rien recalculer du moteur :
// compte de résultat en cascade (soldes intermédiaires de gestion, au sens CGP),
// balance regroupée par classe du plan comptable, journal par pièces entières.
// Fonctions pures. Module neutre (ni "use server" ni "use client").

import type { Centimes } from "../argent";
import type { DateISO } from "../calendrier";
import { REFERENCE_CGP } from "../scenarios/cgp";
import type { Piece } from "./ecritures";
import type { CompteDeResultat, LigneBalance } from "./etats";
import { compteParNumero } from "./plan";

// ── Compte de résultat en cascade ────────────────────────────────────────────

/**
 * `detail` : montant signé selon son effet sur le solde suivant (positif ajouté, négatif retranché) ;
 * `sousDetail` : décomposition de la ligne de détail qui précède (« dont ») ;
 * `solde` et `total` : solde intermédiaire, égal à la somme des détails depuis le début de la cascade.
 */
export type NiveauCascade = "detail" | "sousDetail" | "solde" | "total";

export type LigneCascade = {
  cle: string;
  libelle: string;
  montant: Centimes;
  niveau: NiveauCascade;
  /** Part du chiffre d'affaires (valeur absolue du montant / CA). */
  part?: number;
  /** Repère sectoriel en part du CA (moyenne CGP 2024). */
  reference?: number;
  /** Notion du glossaire (onglet Savoir) qui explique la ligne. */
  termeId?: string;
  note?: string;
};

/** `0 - x` plutôt que `-x` : pas de zéro négatif. */
const moins = (x: Centimes): Centimes => 0 - x;

/** `cloture` : l'exercice est clos (l'IS est alors calculé, même s'il est nul). */
export function cascadeResultat(r: CompteDeResultat, { cloture = false }: { cloture?: boolean } = {}): { chiffreAffaires: Centimes; lignes: LigneCascade[] } {
  const ca = r.chiffreAffaires;
  // Détail : sa grandeur (le signe est porté par « + »/« − ») ; solde : signé, une perte se lit en pourcentage négatif.
  const part = (montant: Centimes) => (ca === 0 ? undefined : Math.abs(montant) / ca);
  const partSignee = (montant: Centimes) => (ca === 0 ? undefined : montant / ca);
  const lignes: LigneCascade[] = [
    { cle: "ventes", libelle: "Ventes de marchandises", montant: r.ventes, niveau: "detail", part: part(r.ventes) },
    { cle: "coutAchat", libelle: "Coût d'achat des marchandises vendues", montant: moins(r.coutAchatMarchandisesVendues), niveau: "detail" },
    { cle: "achats", libelle: "Achats de marchandises", montant: moins(r.achats), niveau: "sousDetail" },
    { cle: "remises", libelle: "Remises obtenues", montant: r.remisesObtenues, niveau: "sousDetail" },
    { cle: "variationStock", libelle: "Variation de stock", montant: moins(r.variationStock), niveau: "sousDetail" },
    { cle: "margeCommerciale", libelle: "Marge commerciale", montant: r.margeCommerciale, niveau: "solde", part: partSignee(r.margeCommerciale) },
    {
      cle: "honoraires",
      libelle: "Honoraires de dispensation",
      montant: r.honoraires,
      niveau: "detail",
      part: part(r.honoraires),
      termeId: "honoraires-dispensation",
    },
  ];
  if (r.autresPrestations !== 0) {
    lignes.push({ cle: "autresPrestations", libelle: "Autres prestations", montant: r.autresPrestations, niveau: "detail" });
  }
  lignes.push(
    {
      cle: "margeBruteGlobale",
      libelle: "Marge brute globale",
      montant: r.margeBruteGlobale,
      niveau: "solde",
      part: partSignee(r.margeBruteGlobale),
      reference: REFERENCE_CGP.margeBruteGlobale,
      termeId: "mbg",
    },
    {
      cle: "chargesExternes",
      libelle: "Charges externes",
      montant: moins(r.chargesExternes),
      niveau: "detail",
      part: part(r.chargesExternes),
      reference: REFERENCE_CGP.chargesExternes,
      note: r.chargesExternes === 0 ? "Facturées en fin de mois : aucune encore cet exercice." : undefined,
    },
    { cle: "loyer", libelle: "dont loyer", montant: moins(r.loyer), niveau: "sousDetail" },
    { cle: "valeurAjoutee", libelle: "Valeur ajoutée", montant: r.valeurAjoutee, niveau: "solde", part: partSignee(r.valeurAjoutee) },
    { cle: "impotsTaxes", libelle: "Impôts et taxes", montant: moins(r.impotsTaxes), niveau: "detail" },
    {
      cle: "fraisPersonnel",
      libelle: "Frais de personnel",
      montant: moins(r.fraisPersonnel),
      niveau: "detail",
      part: part(r.fraisPersonnel),
      reference: REFERENCE_CGP.fraisPersonnel,
    },
    { cle: "cotisationsExploitant", libelle: "Cotisations de l'exploitant", montant: moins(r.cotisationsExploitant), niveau: "detail" },
    {
      cle: "ebe",
      libelle: "Excédent brut d'exploitation",
      montant: r.ebe,
      niveau: "solde",
      part: partSignee(r.ebe),
      reference: REFERENCE_CGP.ebe,
      termeId: "ebe",
      note: "Avant la rémunération du titulaire, comme les statistiques CGP.",
    },
    { cle: "remunerationExploitant", libelle: "Rémunération de l'exploitant", montant: moins(r.remunerationExploitant), niveau: "detail" },
    { cle: "dotationsAmortissements", libelle: "Amortissements", montant: moins(r.dotationsAmortissements), niveau: "detail" },
    { cle: "resultatExploitation", libelle: "Résultat d'exploitation", montant: r.resultatExploitation, niveau: "solde" },
    { cle: "resultatFinancier", libelle: "Résultat financier (intérêts d'emprunt)", montant: r.resultatFinancier, niveau: "detail" },
    { cle: "resultatAvantImpot", libelle: "Résultat avant impôt", montant: r.resultatAvantImpot, niveau: "solde" },
    {
      cle: "impotSurLesSocietes",
      libelle: "Impôt sur les sociétés",
      montant: moins(r.impotSurLesSocietes),
      niveau: "detail",
      termeId: "is",
      note:
        r.impotSurLesSocietes !== 0
          ? undefined
          : cloture
            ? "Aucun : pas de bénéfice imposable sur cet exercice."
            : "Calculé à la clôture, le 31 décembre.",
    },
    { cle: "resultatNet", libelle: "Résultat net", montant: r.resultatNet, niveau: "total", part: partSignee(r.resultatNet), termeId: "caf" },
  );
  return { chiffreAffaires: ca, lignes };
}

// ── Balance par classe ───────────────────────────────────────────────────────

const LIBELLES_CLASSES: Record<number, string> = {
  1: "Capitaux",
  2: "Immobilisations",
  3: "Stocks",
  4: "Tiers",
  5: "Financier",
  6: "Charges",
  7: "Produits",
};

export type ClasseBalance = {
  classe: number;
  libelle: string;
  lignes: LigneBalance[];
  soldeDebiteur: Centimes;
  soldeCrediteur: Centimes;
};

export type BalanceParClasse = {
  classes: ClasseBalance[];
  totalDebiteur: Centimes;
  totalCrediteur: Centimes;
  equilibree: boolean;
};

/** Balance regroupée par classe (1 à 7) : sous-total net de chaque classe, et totaux des soldes débiteurs et créditeurs. */
export function balanceParClasse(lignes: readonly LigneBalance[]): BalanceParClasse {
  const parClasse = new Map<number, LigneBalance[]>();
  for (const l of lignes) {
    const classe = Number(l.compte.charAt(0));
    parClasse.set(classe, [...(parClasse.get(classe) ?? []), l]);
  }
  const classes = [...parClasse]
    .sort(([a], [b]) => a - b)
    .map(([classe, ls]) => {
      const net = ls.reduce((s, l) => s + l.soldeDebiteur - l.soldeCrediteur, 0);
      return {
        classe,
        libelle: LIBELLES_CLASSES[classe] ?? `Classe ${classe}`,
        lignes: ls,
        soldeDebiteur: Math.max(0, net),
        soldeCrediteur: Math.max(0, moins(net)),
      };
    });
  const totalDebiteur = lignes.reduce((s, l) => s + l.soldeDebiteur, 0);
  const totalCrediteur = lignes.reduce((s, l) => s + l.soldeCrediteur, 0);
  return { classes, totalDebiteur, totalCrediteur, equilibree: totalDebiteur === totalCrediteur };
}

// ── Journal par pièce ────────────────────────────────────────────────────────

/** Pièces du journal lues par défaut, puis par tranches de cette taille (« Afficher plus »). */
export const PIECES_JOURNAL = 20;

export type LignePieceJournal = { compte: string; libelleCompte: string; debit: Centimes; credit: Centimes };

export type PieceJournal = {
  piece: string;
  date: DateISO;
  libelle: string;
  /** Débits puis crédits, dans l'ordre de saisie à sens égal. */
  lignes: LignePieceJournal[];
  /** Total des débits, égal au total des crédits. */
  total: Centimes;
};

/** Les `nombre` dernières pièces, entières, de la plus récente à la plus ancienne, et le nombre total de pièces. */
export function dernieresPieces(pieces: readonly Piece[], nombre: number): { pieces: PieceJournal[]; total: number } {
  // Ordre chronologique par date, puis par rang de saisie : le moteur saisit les pièces de fin de mois (loyer, paie)
  // après celles de la semaine, qui peuvent être datées plus tard. Tri stable avant de garder les dernières.
  const chronologiques = pieces
    .map((piece, rang) => ({ piece, rang }))
    .sort((a, b) => a.piece.date.localeCompare(b.piece.date) || a.rang - b.rang)
    .map((x) => x.piece);
  const retenues = chronologiques.slice(Math.max(0, chronologiques.length - nombre)).reverse();
  return {
    total: pieces.length,
    pieces: retenues.map((p) => {
      const lignes = [...p.lignes.filter((l) => l.debit > 0), ...p.lignes.filter((l) => !(l.debit > 0))].map((l) => ({
        compte: l.compte,
        libelleCompte: compteParNumero(l.compte)?.libelle ?? l.compte,
        debit: l.debit,
        credit: l.credit,
      }));
      return { piece: p.id, date: p.date, libelle: p.libelle, lignes, total: lignes.reduce((s, l) => s + l.debit, 0) };
    }),
  };
}
