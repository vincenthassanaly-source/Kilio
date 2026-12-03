import { describe, expect, it } from "vitest";
import { creerEtatInitial } from "../moteur/etat";
import { simulerSemaines } from "../moteur/semaine";
import { genererOfficine, pieceOuvertureReprise } from "../scenarios/reprise";
import type { Piece } from "./ecritures";
import { balance, compteDeResultat } from "./etats";
import { balanceParClasse, cascadeResultat, dernieresPieces } from "./presentation";

const officine = genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" });
const jouees = simulerSemaines(creerEtatInitial(officine), 10);
const pieces = [pieceOuvertureReprise(officine), ...jouees.pieces];

describe("cascadeResultat", () => {
  const r = compteDeResultat(jouees.pieces);
  const { chiffreAffaires, lignes } = cascadeResultat(r);

  it("montre ce qui fait passer de la marge commerciale à la marge brute globale : les honoraires", () => {
    const cles = lignes.map((l) => l.cle);
    for (const cle of ["ventes", "coutAchat", "achats", "remises", "variationStock", "margeCommerciale", "honoraires", "margeBruteGlobale", "valeurAjoutee", "ebe", "resultatNet"]) {
      expect(cles).toContain(cle);
    }
    expect(cles.indexOf("honoraires")).toBeGreaterThan(cles.indexOf("margeCommerciale"));
    expect(cles.indexOf("honoraires")).toBeLessThan(cles.indexOf("margeBruteGlobale"));
    expect(chiffreAffaires).toBe(r.chiffreAffaires);
  });

  it("chaque solde est la somme exacte des lignes qui le précèdent (cascade sans trou)", () => {
    let courant = 0;
    for (const l of lignes) {
      if (l.niveau === "detail") courant += l.montant;
      else if (l.niveau === "solde" || l.niveau === "total") expect(l.montant, l.cle).toBe(courant);
    }
    expect(courant).toBe(r.resultatNet);
  });

  it("le détail du coût d'achat (achats, remises, variation de stock) se somme au coût d'achat", () => {
    const parCle = new Map(lignes.map((l) => [l.cle, l.montant]));
    expect(parCle.get("achats")! + parCle.get("remises")! + parCle.get("variationStock")!).toBe(parCle.get("coutAchat"));
    expect(parCle.get("coutAchat")).toBe(0 - r.coutAchatMarchandisesVendues);
  });

  it("relie EBE, MBG, IS et résultat net au glossaire et donne le repère CGP sur les ratios", () => {
    const parCle = new Map(lignes.map((l) => [l.cle, l]));
    expect(parCle.get("ebe")?.termeId).toBe("ebe");
    expect(parCle.get("margeBruteGlobale")?.termeId).toBe("mbg");
    expect(parCle.get("impotSurLesSocietes")?.termeId).toBe("is");
    expect(parCle.get("resultatNet")?.termeId).toBeDefined();
    expect(parCle.get("ebe")?.reference).toBeCloseTo(0.1013);
    expect(parCle.get("margeBruteGlobale")?.reference).toBeCloseTo(0.283);
  });
});

describe("cascadeResultat : signes et notes", () => {
  const r = compteDeResultat(jouees.pieces);
  it("un EBE ou un résultat net négatif garde un pourcentage négatif ; un détail retranché reste en valeur absolue", () => {
    const perte = { ...r, ebe: -50_000_00, resultatNet: -80_000_00 };
    const parCle = new Map(cascadeResultat(perte).lignes.map((l) => [l.cle, l]));
    expect(parCle.get("ebe")!.part!).toBeLessThan(0);
    expect(parCle.get("resultatNet")!.part!).toBeLessThan(0);
    expect(parCle.get("chargesExternes")!.part!).toBeGreaterThan(0);
  });

  it("l'IS nul d'un exercice clos n'annonce pas un calcul à venir", () => {
    const sansIs = { ...r, impotSurLesSocietes: 0 };
    const note = (cloture: boolean) => cascadeResultat(sansIs, { cloture }).lignes.find((l) => l.cle === "impotSurLesSocietes")!.note;
    expect(note(false)).toMatch(/clôture/);
    expect(note(true)).not.toMatch(/Calculé à la clôture/);
    expect(note(true)).toMatch(/bénéfice/);
  });
});

describe("balanceParClasse", () => {
  const b = balanceParClasse(balance(pieces));

  it("range les comptes par classe du plan comptable, dans l'ordre", () => {
    expect(b.classes.map((c) => c.classe)).toEqual([...b.classes.map((c) => c.classe)].sort());
    for (const c of b.classes) for (const l of c.lignes) expect(l.compte.startsWith(String(c.classe))).toBe(true);
    expect(b.classes.find((c) => c.classe === 7)?.libelle).toMatch(/produits/i);
  });

  it("total des soldes débiteurs = total des soldes créditeurs", () => {
    expect(b.totalDebiteur).toBeGreaterThan(0);
    expect(b.totalDebiteur).toBe(b.totalCrediteur);
    expect(b.equilibree).toBe(true);
    const sommeClasses = b.classes.reduce((s, c) => s + c.soldeDebiteur - c.soldeCrediteur, 0);
    expect(sommeClasses).toBe(0);
  });
});

describe("dernieresPieces", () => {
  // 62 semaines : clôture du 31 décembre et pièces de fin de mois saisies après celles de la semaine.
  const longues = [pieceOuvertureReprise(officine), ...simulerSemaines(creerEtatInitial(officine), 62).pieces];

  it("affiche les pièces de la plus récente à la plus ancienne par DATE, jamais une date plus récente sous une plus ancienne", () => {
    const { pieces: affichees, total } = dernieresPieces(longues, longues.length);
    expect(total).toBe(longues.length);
    for (let i = 1; i < affichees.length; i++) {
      expect(affichees[i].date <= affichees[i - 1].date, `${affichees[i - 1].date} ${affichees[i - 1].libelle} puis ${affichees[i].date} ${affichees[i].libelle}`).toBe(true);
    }
    // Les N dernières pièces sont les N plus récentes par date.
    const cinq = dernieresPieces(longues, 30).pieces;
    const plusAncienneAffichee = cinq[cinq.length - 1].date;
    const ids = new Set(cinq.map((p) => p.piece));
    expect(longues.filter((p) => !ids.has(p.id)).every((p) => p.date <= plusAncienneAffichee)).toBe(true);
  });

  it("garde des pièces entières, débits puis crédits dans chaque pièce", () => {
    const { pieces: affichees } = dernieresPieces(longues, 40);
    expect(affichees).toHaveLength(40);
    for (const p of affichees) {
      const source = longues.find((x) => x.id === p.piece)!;
      expect(p.lignes).toHaveLength(source.lignes.length); // jamais coupée
      const premierCredit = p.lignes.findIndex((l) => l.credit > 0);
      expect(p.lignes.slice(premierCredit).every((l) => l.debit === 0)).toBe(true);
      expect(p.lignes.reduce((s, l) => s + l.debit, 0)).toBe(p.total);
      expect(p.lignes.reduce((s, l) => s + l.credit, 0)).toBe(p.total);
      expect(p.lignes.every((l) => l.libelleCompte.length > 0)).toBe(true);
    }
  });

  it("met d'abord les débits même quand la pièce a été saisie crédit en premier", () => {
    const piece: Piece = {
      id: "X",
      date: "2027-02-01",
      journal: "AC",
      libelle: "Facture",
      lignes: [
        { compte: "401", debit: 0, credit: 120 },
        { compte: "6071", debit: 100, credit: 0 },
        { compte: "44566", debit: 20, credit: 0 },
      ],
    };
    expect(dernieresPieces([piece], 10).pieces[0].lignes.map((l) => l.compte)).toEqual(["6071", "44566", "401"]);
    expect(dernieresPieces([piece], 10).pieces[0].lignes[0].libelleCompte).toBe("Achats de médicaments remboursables");
  });
});
