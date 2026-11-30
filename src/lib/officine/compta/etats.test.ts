import { describe, expect, it } from "vitest";
import { ecritureAchats, ecritureCharge, ecritureOuverture, ecritureReglement, ecritureVentes } from "./ecritures";
import { balance, bilan, compteDeResultat, grandLivre, ratiosSurCa, soldesParCompte, tresorerie } from "./etats";

const ouverture = ecritureOuverture({ id: "AN-1", date: "2027-01-04", soldes: { "512": 10000, "101": -10000 } });
const loyer = ecritureCharge({ id: "LOY", date: "2027-01-05", compte: "613", ht: 3000, categorieTva: null, reglement: "banque" });
const ventes = ecritureVentes({
  id: "VE-1",
  date: "2027-01-10",
  lignes: [{ compte: "7071", ht: 100000, categorieTva: "remboursable" }],
  tiersPayantAmo: 80000,
  tiersPayantAmc: 0,
});
const achats = ecritureAchats({
  id: "AC-1",
  date: "2027-01-12",
  lignes: [{ compte: "6071", htBrut: 60000, remiseHt: 0, categorieTva: "remboursable" }],
});
// Volontairement hors ordre chronologique : le loyer (5 janvier) vient après les ventes (10 janvier).
const pieces = [ouverture, ventes, achats, loyer];

describe("balance", () => {
  it("cumule mouvements et soldes par compte, triés par numéro", () => {
    const lignes = balance(pieces);
    expect(lignes[0].compte).toBe("101");
    expect(lignes.map((l) => l.compte)).toEqual([...lignes.map((l) => l.compte)].sort());
    expect(lignes.find((l) => l.compte === "512")).toMatchObject({ debit: 32100, credit: 3000, soldeDebiteur: 29100, soldeCrediteur: 0 });
    expect(lignes.find((l) => l.compte === "401")).toMatchObject({ soldeCrediteur: 61260, soldeDebiteur: 0, libelle: "Fournisseurs" });
  });
});

describe("grandLivre", () => {
  it("ordonne par date puis cumule le solde", () => {
    const lignes = grandLivre(pieces, "512");
    expect(lignes.map((l) => l.piece)).toEqual(["AN-1", "LOY", "VE-1"]);
    expect(lignes.map((l) => l.solde)).toEqual([10000, 7000, 29100]);
  });

  it("renvoie une liste vide pour un compte sans mouvement", () => {
    expect(grandLivre(pieces, "44567")).toEqual([]);
  });
});

describe("soldes et trésorerie", () => {
  it("donne le solde net débit − crédit", () => {
    const soldes = soldesParCompte(pieces);
    expect(soldes.get("4111")).toBe(80000);
    expect(soldes.get("44571")).toBe(-2100);
    expect(tresorerie(pieces)).toBe(29100);
    expect(tresorerie([])).toBe(0);
  });
});

describe("compteDeResultat", () => {
  it("calcule les soldes intermédiaires de gestion", () => {
    expect(compteDeResultat(pieces)).toMatchObject({
      ventes: 100000,
      chiffreAffaires: 100000,
      achats: 60000,
      coutAchatMarchandisesVendues: 60000,
      margeCommerciale: 40000,
      margeBruteGlobale: 40000,
      chargesExternes: 3000,
      loyer: 3000,
      valeurAjoutee: 37000,
      ebe: 37000,
      resultatNet: 37000,
    });
  });

  it("exprime les soldes en part du chiffre d'affaires", () => {
    const ratios = ratiosSurCa(compteDeResultat(pieces));
    expect(ratios.margeBruteGlobale).toBeCloseTo(0.4, 10);
    expect(ratios.loyer).toBeCloseTo(0.03, 10);
    expect(ratios.ebe).toBeCloseTo(0.37, 10);
  });

  it("renvoie zéro partout sans chiffre d'affaires", () => {
    const vide = compteDeResultat([]);
    expect(Object.values(vide).every((v) => v === 0)).toBe(true);
    expect(Object.values(ratiosSurCa(vide)).every((v) => v === 0)).toBe(true);
  });
});

describe("bilan", () => {
  it("équilibre l'actif et le passif, résultat en cours compris", () => {
    const b = bilan(pieces);
    expect(b.actif.map((l) => [l.poste, l.montant])).toEqual([
      ["creances_tiers_payant", 80000],
      ["creances_fiscales", 1260],
      ["disponibilites", 29100],
    ]);
    expect(b.passif.map((l) => [l.poste, l.montant])).toEqual([
      ["capital", 10000],
      ["resultat_en_cours", 37000],
      ["fournisseurs", 61260],
      ["dettes_fiscales_sociales", 2100],
    ]);
    expect(b.totalActif).toBe(110360);
    expect(b.totalPassif).toBe(110360);
    expect(b.equilibre).toBe(true);
  });

  it("reclasse une banque créditrice en concours bancaires", () => {
    const decouvert = ecritureOuverture({ id: "AN-2", date: "2027-01-04", soldes: { "207": 20000, "512": -5000, "101": -15000 } });
    const b = bilan([decouvert]);
    expect(b.passif.map((l) => [l.poste, l.montant])).toContainEqual(["concours_bancaires", 5000]);
    expect(b.actif.map((l) => l.poste)).not.toContain("disponibilites");
    expect(b.equilibre).toBe(true);
  });

  it("garde une perte en résultat négatif au passif", () => {
    const b = bilan([ouverture, loyer]);
    expect(b.passif.map((l) => [l.poste, l.montant])).toContainEqual(["resultat_en_cours", -3000]);
    expect(b.totalActif).toBe(7000);
    expect(b.equilibre).toBe(true);
  });

  it("reclasse un compte de passif débiteur en autres créances", () => {
    const avance = ecritureReglement({ id: "R-1", date: "2027-01-04", compte: "401", montant: 5000, sens: "decaissement" });
    const b = bilan([avance]);
    expect(b.actif.map((l) => [l.poste, l.montant])).toEqual([["autres_creances", 5000]]);
    expect(b.passif.map((l) => [l.poste, l.montant])).toEqual([["concours_bancaires", 5000]]);
    expect(b.equilibre).toBe(true);
  });

  it("est vide sans écritures", () => {
    expect(bilan([])).toMatchObject({ actif: [], passif: [], totalActif: 0, totalPassif: 0, equilibre: true });
  });
});
